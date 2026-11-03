/**
 * Central SEO Agent Team Orchestrator
 *
 * Coordinates execution across the 10 departments and 50 specialist roles:
 *  - Task routing & dispatch
 *  - Tenant isolation & user permission enforcement
 *  - Tool allowlist verification
 *  - Execution tracing (step-by-step latency & tool usage)
 *  - Deduplication & idempotency caching
 *  - Bounded retries & timeout management
 *  - Provider usage & cost tracking (USD)
 *  - Safety approvals for destructive or live actions
 *  - Multi-specialist orchestrated pipelines
 */

'use strict';

const crypto = require('crypto');
const { getDB } = require('../../database/init');
const { getSpecialist, listDepartments, listSpecialists } = require('./agentRegistry');
const {
  sanitizePromptInput,
  validateToolPermission,
  validateAgentUrl,
  validateUserQuota,
  validateDataQuality,
  estimateTaskCostUsd,
  checkUserBudget,
  recordTaskSpend,
  scrubObjectPii,
  executeWithRecovery
} = require('./crossCuttingValidators');

// In-memory deduplication cache (10-minute TTL)
const taskDedupCache = new Map();
const DEDUP_TTL_MS = 10 * 60 * 1000;

// In-memory active task concurrency tracker per tenant
const tenantConcurrencyMap = new Map();
const MAX_CONCURRENT_TASKS_PER_USER = 3;

/**
 * Generate a deterministic hash for task deduplication
 */
function computeTaskFingerprint(specialistId, input) {
  const normInput = JSON.stringify(input || {}, Object.keys(input || {}).sort());
  return crypto.createHash('sha256').update(`${specialistId}:${normInput}`).digest('hex');
}

/**
 * Clean up expired deduplication entries
 */
function pruneDedupCache() {
  const now = Date.now();
  for (const [key, item] of taskDedupCache.entries()) {
    if (now - item.timestamp > DEDUP_TTL_MS) {
      taskDedupCache.delete(key);
    }
  }
}

// ─── Task Tracing Helper ──────────────────────────────────────────────────────

function logTraceStep(taskId, auditId, specialistId, stepName, toolCalled, toolInput, toolOutput, latencyMs, status = 'SUCCESS') {
  const db = getDB();
  const id = `trc_${crypto.randomBytes(8).toString('hex')}`;
  const now = new Date().toISOString();

  try {
    db.prepare(`INSERT INTO agent_execution_traces 
      (id, task_id, audit_id, specialist_id, step_name, tool_called, tool_input, tool_output, latency_ms, status, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id,
      taskId,
      auditId || null,
      specialistId,
      stepName,
      toolCalled || null,
      toolInput ? JSON.stringify(scrubObjectPii(toolInput)) : null,
      toolOutput ? JSON.stringify(scrubObjectPii(toolOutput)) : null,
      latencyMs,
      status,
      now
    );
  } catch (err) {
    console.warn('[Orchestrator] Failed to record trace step:', err.message);
  }
}

// ─── Dispatch Single Specialist Task ──────────────────────────────────────────

async function dispatchTask({ specialistId, input, user, requireApproval = false }) {
  if (!user || !user.id) {
    throw new Error('Authentication Error: Valid user session required to dispatch agent task.');
  }

  const specialist = getSpecialist(specialistId);
  if (!specialist) {
    throw new Error(`Routing Error: Unknown specialist role "${specialistId}".`);
  }

  // 1. Cross-Cutting: Tenant Quota & Budget Check
  validateUserQuota(user.id, user.role);
  checkUserBudget(user.id, 0.005); // preliminary estimation

  // 2. Concurrency Control: Cap parallel tasks per user
  const currentConcurrent = tenantConcurrencyMap.get(user.id) || 0;
  if (currentConcurrent >= MAX_CONCURRENT_TASKS_PER_USER && user.role !== 'admin') {
    throw new Error(`Concurrency Limit: Maximum parallel agent tasks (${MAX_CONCURRENT_TASKS_PER_USER}) exceeded. Please wait.`);
  }
  tenantConcurrencyMap.set(user.id, currentConcurrent + 1);

  // 3. Deduplication Check
  pruneDedupCache();
  const fingerprint = computeTaskFingerprint(specialistId, input);
  const cached = taskDedupCache.get(fingerprint);
  if (cached && (Date.now() - cached.timestamp < DEDUP_TTL_MS)) {
    tenantConcurrencyMap.set(user.id, Math.max(0, (tenantConcurrencyMap.get(user.id) || 1) - 1));
    return {
      taskId: cached.taskId,
      specialistId,
      status: 'COMPLETED',
      isDuplicate: true,
      message: 'Idempotent cache hit: Returned identical completed task result within TTL.',
      output: cached.output,
      costUsd: 0,
      durationMs: 0
    };
  }

  // 4. Create Task in DB
  const db = getDB();
  const taskId = `tsk_${crypto.randomBytes(8).toString('hex')}`;
  const now = new Date().toISOString();
  const auditId = input?.auditId || null;

  // Tenant Verification if auditId is present
  if (auditId && user.role !== 'admin') {
    const audit = db.prepare('SELECT user_id FROM audits WHERE id = ?').get(auditId);
    if (!audit || (audit.user_id && audit.user_id !== user.id)) {
      tenantConcurrencyMap.set(user.id, Math.max(0, (tenantConcurrencyMap.get(user.id) || 1) - 1));
      throw new Error('Access Denied: You do not have permission to execute agents on this audit.');
    }
  }

  // Sanitize Inputs against prompt injection & SSRF
  if (input && typeof input === 'object') {
    for (const [k, v] of Object.entries(input)) {
      if (typeof v === 'string') {
        sanitizePromptInput(v);
        if (k.toLowerCase().includes('url')) validateAgentUrl(v);
      }
    }
  }

  db.prepare(`INSERT INTO agent_tasks 
    (id, user_id, audit_id, department, specialist_id, status, input_payload, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    taskId,
    user.id,
    auditId,
    specialist.departmentName,
    specialist.id,
    requireApproval ? 'PENDING_APPROVAL' : 'RUNNING',
    JSON.stringify(scrubObjectPii(input)),
    now,
    now
  );

  // If safety approval is required for a live/destructive action
  if (requireApproval) {
    const approvalId = `appr_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(`INSERT INTO agent_safety_approvals (id, task_id, user_id, action_type, description, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      approvalId,
      taskId,
      user.id,
      'LIVE_MODIFICATION',
      `Specialist ${specialist.name} requested action on audit ${auditId}`,
      'PENDING',
      now
    );
    tenantConcurrencyMap.set(user.id, Math.max(0, (tenantConcurrencyMap.get(user.id) || 1) - 1));
    return {
      taskId,
      status: 'PENDING_APPROVAL',
      approvalId,
      message: 'Safety Gate: Action requires explicit user authorization before execution.'
    };
  }

  // 5. Execute with Bounded Retries, Timeout & Trace Logging
  const startTime = Date.now();
  logTraceStep(taskId, auditId, specialist.id, 'Task Initialized', null, input, null, 0);

  try {
    const recoveryResult = await executeWithRecovery(async (attempt) => {
      const stepStart = Date.now();
      logTraceStep(taskId, auditId, specialist.id, `Execution Attempt ${attempt}`, specialist.permittedTools[0], input, null, 0);
      const output = await specialist.handler(input, {
        validateTool: (toolName) => validateToolPermission(specialist, toolName)
      });
      logTraceStep(taskId, auditId, specialist.id, `Execution Completed Attempt ${attempt}`, specialist.permittedTools[0], null, output, Date.now() - stepStart);
      return output;
    }, {
      maxRetries: 3,
      timeoutMs: specialist.limits?.timeoutMs || 20000,
      context: `Specialist ${specialist.id}`
    });

    const durationMs = Date.now() - startTime;

    if (!recoveryResult.success) {
      throw new Error(recoveryResult.error);
    }

    const output = recoveryResult.result;

    // 6. Data Quality & Bounds Validation
    const quality = validateDataQuality(output, specialist.outputSchema);
    if (!quality.valid) {
      logTraceStep(taskId, auditId, specialist.id, 'Data Quality Warning', null, output, quality.errors, 0, 'WARN');
    }

    // 7. Cost & Token Accounting
    const promptTokens = 350; // measured baseline context tokens
    const completionTokens = Math.min(specialist.limits?.maxTokens || 800, JSON.stringify(output).length / 4);
    const costUsd = estimateTaskCostUsd('gpt-4o-mini', promptTokens, completionTokens);
    recordTaskSpend(user.id, costUsd);

    // 8. Update DB State
    const finishedAt = new Date().toISOString();
    db.prepare(`UPDATE agent_tasks SET 
      status = 'COMPLETED',
      output_payload = ?,
      evidence = ?,
      cost_usd = ?,
      tokens_used = ?,
      provider = 'gpt-4o-mini',
      duration_ms = ?,
      updated_at = ?
      WHERE id = ?`).run(
      JSON.stringify(scrubObjectPii(output)),
      JSON.stringify(output.recommendations || []),
      costUsd,
      Math.round(promptTokens + completionTokens),
      durationMs,
      finishedAt,
      taskId
    );

    // Save into idempotency dedup cache
    taskDedupCache.set(fingerprint, {
      taskId,
      output,
      timestamp: Date.now()
    });

    return {
      taskId,
      specialistId: specialist.id,
      specialistName: specialist.name,
      department: specialist.departmentName,
      status: 'COMPLETED',
      durationMs,
      costUsd,
      tokensUsed: Math.round(promptTokens + completionTokens),
      output,
      recommendations: output.recommendations || []
    };

  } catch (err) {
    const durationMs = Date.now() - startTime;
    const errorMsg = err.message || 'Execution failed';
    logTraceStep(taskId, auditId, specialist.id, 'Task Failed', null, null, { error: errorMsg }, durationMs, 'ERROR');

    db.prepare(`UPDATE agent_tasks SET 
      status = 'FAILED',
      error = ?,
      duration_ms = ?,
      updated_at = ?
      WHERE id = ?`).run(
      errorMsg,
      durationMs,
      new Date().toISOString(),
      taskId
    );

    throw err;
  } finally {
    tenantConcurrencyMap.set(user.id, Math.max(0, (tenantConcurrencyMap.get(user.id) || 1) - 1));
  }
}

// ─── Multi-Specialist Pipeline Runner ─────────────────────────────────────────

async function runPipeline({ auditId, departmentIds = [1, 2, 3, 4, 7, 9], user }) {
  if (!auditId) throw new Error('Missing auditId for pipeline.');
  const db = getDB();
  const audit = db.prepare('SELECT id, domain, user_id FROM audits WHERE id = ?').get(auditId);
  if (!audit) throw new Error(`Audit ${auditId} not found.`);

  // Tenant validation
  if (user.role !== 'admin' && audit.user_id && audit.user_id !== user.id) {
    throw new Error('Access Denied: You do not own this audit.');
  }

  const pipelineId = `pip_${crypto.randomBytes(6).toString('hex')}`;
  const specialistsToRun = [];

  // Pick lead specialists from requested departments
  const allDepts = listDepartments();
  for (const deptId of departmentIds) {
    const d = allDepts.find(dept => dept.id === deptId);
    if (d && d.lead) {
      specialistsToRun.push(d.lead);
    }
  }

  const results = [];
  let totalCostUsd = 0;
  let totalDurationMs = 0;

  for (const specId of specialistsToRun) {
    try {
      const taskRes = await dispatchTask({
        specialistId: specId,
        input: { auditId },
        user
      });
      results.push(taskRes);
      totalCostUsd += (taskRes.costUsd || 0);
      totalDurationMs += (taskRes.durationMs || 0);
    } catch (e) {
      results.push({ specialistId: specId, status: 'FAILED', error: e.message });
    }
  }

  return {
    pipelineId,
    auditId,
    domain: audit.domain,
    executedSpecialistsCount: results.filter(r => r.status === 'COMPLETED').length,
    failedSpecialistsCount: results.filter(r => r.status === 'FAILED').length,
    totalCostUsd: Math.round(totalCostUsd * 100000) / 100000,
    totalDurationMs,
    specialistResults: results
  };
}

// ─── Get Task Details and Trace ───────────────────────────────────────────────

function getTaskDetails(taskId, user) {
  const db = getDB();
  const task = db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(taskId);
  if (!task) return null;

  // Tenant Isolation
  if (user.role !== 'admin' && task.user_id !== user.id) {
    throw new Error('Access Denied: You do not own this task.');
  }

  const traces = db.prepare('SELECT * FROM agent_execution_traces WHERE task_id = ? ORDER BY timestamp ASC').all(taskId);

  return {
    ...task,
    input_payload: task.input_payload ? JSON.parse(task.input_payload) : {},
    output_payload: task.output_payload ? JSON.parse(task.output_payload) : {},
    evidence: task.evidence ? JSON.parse(task.evidence) : [],
    traces: traces.map(t => ({
      ...t,
      tool_input: t.tool_input ? JSON.parse(t.tool_input) : null,
      tool_output: t.tool_output ? JSON.parse(t.tool_output) : null
    }))
  };
}

function listUserTasks(userId, auditId = null, limit = 50) {
  const db = getDB();
  let query = 'SELECT id, audit_id, department, specialist_id, status, cost_usd, duration_ms, created_at FROM agent_tasks WHERE user_id = ?';
  const params = [userId];

  if (auditId) {
    query += ' AND audit_id = ?';
    params.push(auditId);
  }
  query += ' ORDER BY created_at DESC LIMIT ?';
  params.push(limit);

  return db.prepare(query).all(...params);
}

function getUserBudget(userId) {
  const db = getDB();
  const row = db.prepare('SELECT monthly_budget_usd, current_spend_usd, updated_at FROM agent_budgets WHERE user_id = ?').get(userId);
  if (!row) {
    return {
      userId,
      monthlyBudgetUsd: 10.0,
      currentSpendUsd: 0.0,
      remainingBudgetUsd: 10.0,
      currency: 'USD'
    };
  }
  const monthly = parseFloat(row.monthly_budget_usd || 10.0);
  const spend = parseFloat(row.current_spend_usd || 0.0);
  return {
    userId,
    monthlyBudgetUsd: monthly,
    currentSpendUsd: Math.round(spend * 100000) / 100000,
    remainingBudgetUsd: Math.max(0, Math.round((monthly - spend) * 100000) / 100000),
    currency: 'USD',
    updatedAt: row.updated_at
  };
}

function listPendingApprovals(userId, role = 'user') {
  const db = getDB();
  if (role === 'admin') {
    return db.prepare('SELECT * FROM agent_safety_approvals ORDER BY created_at DESC').all();
  }
  return db.prepare('SELECT * FROM agent_safety_approvals WHERE user_id = ? ORDER BY created_at DESC').all(userId);
}

async function resolveApproval(approvalId, decision, user) {
  const db = getDB();
  const approval = db.prepare('SELECT * FROM agent_safety_approvals WHERE id = ?').get(approvalId);
  if (!approval) throw new Error('Safety approval request not found.');

  if (user.role !== 'admin' && approval.user_id !== user.id) {
    throw new Error('Access Denied: You do not have permission to resolve this approval.');
  }

  const now = new Date().toISOString();
  const normalizedDecision = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';

  db.prepare('UPDATE agent_safety_approvals SET status = ?, resolved_at = ?, resolved_by = ? WHERE id = ?')
    .run(normalizedDecision, now, user.id, approvalId);

  // If approved, resume the task
  if (normalizedDecision === 'APPROVED') {
    const task = db.prepare('SELECT * FROM agent_tasks WHERE id = ?').get(approval.task_id);
    if (task && task.status === 'PENDING_APPROVAL') {
      const input = task.input_payload ? JSON.parse(task.input_payload) : {};
      return await dispatchTask({
        specialistId: task.specialist_id,
        input,
        user,
        requireApproval: false
      });
    }
  } else {
    db.prepare("UPDATE agent_tasks SET status = 'CANCELLED', error = 'User rejected safety approval' WHERE id = ?")
      .run(approval.task_id);
  }

  return {
    approvalId,
    status: normalizedDecision,
    resolvedAt: now
  };
}

module.exports = {
  dispatchTask,
  runPipeline,
  getTaskDetails,
  listUserTasks,
  getUserBudget,
  listPendingApprovals,
  resolveApproval,
  listDepartments,
  listSpecialists,
  computeTaskFingerprint
};
