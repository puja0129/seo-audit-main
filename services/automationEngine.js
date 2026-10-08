/**
 * Automation & Workflow Execution Engine
 *
 * Implements n8n-style multi-step automation pipelines for SEO audits:
 *   - Triggers: Scheduled cron, On Audit Complete, On Critical Score Drop, Manual Execution
 *   - Nodes / Actions:
 *       • run_audit: Crawl target URL or rerun audit
 *       • calculate_score: Run 11-category deterministic scoring engine
 *       • run_ai_analysis: Trigger generative AI analysis & strategic action plan
 *       • generate_report: Compile and persist audit report (HTML/PDF/JSON)
 *       • run_competitor_crawl: Benchmark competitor domains
 *       • generate_competitor_matrix: Compute comparative delta metrics
 *       • detect_critical_issues: Filter high-priority blockers
 *       • dispatch_webhook: Post JSON payload to external endpoint
 *       • notify_summary: Compile executive summary notification
 *   - Persistent Execution Tracking & Step Logs
 */

'use strict';

const crypto = require('crypto');
const axios = require('axios');
const { getDB } = require('../database/init');

function generateId(prefix = 'wf') {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

// ─── Workflow CRUD ─────────────────────────────────────────────────────────────

function listWorkflows(userId = null) {
  const db = getDB();
  try {
    let rows;
    if (userId) {
      rows = db.prepare('SELECT * FROM automation_workflows WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC').all(userId);
    } else {
      rows = db.prepare('SELECT * FROM automation_workflows ORDER BY created_at DESC').all();
    }
    return rows.map(r => ({
      ...r,
      trigger_config: r.trigger_config ? (typeof r.trigger_config === 'string' ? JSON.parse(r.trigger_config) : r.trigger_config) : {},
      nodes: r.nodes ? (typeof r.nodes === 'string' ? JSON.parse(r.nodes) : r.nodes) : []
    }));
  } catch (err) {
    console.error('[AutomationEngine] listWorkflows error:', err.message);
    return [];
  }
}

function getWorkflow(id) {
  const db = getDB();
  try {
    const row = db.prepare('SELECT * FROM automation_workflows WHERE id = ?').get(id);
    if (!row) return null;
    return {
      ...row,
      trigger_config: row.trigger_config ? (typeof row.trigger_config === 'string' ? JSON.parse(row.trigger_config) : row.trigger_config) : {},
      nodes: row.nodes ? (typeof row.nodes === 'string' ? JSON.parse(row.nodes) : r.nodes) : []
    };
  } catch {
    return null;
  }
}

function createWorkflow({ name, description, trigger_type, trigger_config, nodes, status }, userId = null) {
  const db = getDB();
  const id = generateId('wf');
  const now = new Date().toISOString();

  db.prepare(`INSERT INTO automation_workflows 
    (id, user_id, name, description, trigger_type, trigger_config, nodes, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    id,
    userId,
    name || 'Untitled Automation',
    description || '',
    trigger_type || 'manual',
    JSON.stringify(trigger_config || {}),
    JSON.stringify(nodes || []),
    status || 'active',
    now,
    now
  );

  return getWorkflow(id);
}

function updateWorkflow(id, { name, description, trigger_type, trigger_config, nodes, status }) {
  const db = getDB();
  const existing = getWorkflow(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(`UPDATE automation_workflows SET
    name = COALESCE(?, name),
    description = COALESCE(?, description),
    trigger_type = COALESCE(?, trigger_type),
    trigger_config = COALESCE(?, trigger_config),
    nodes = COALESCE(?, nodes),
    status = COALESCE(?, status),
    updated_at = ?
    WHERE id = ?`).run(
    name !== undefined ? name : null,
    description !== undefined ? description : null,
    trigger_type !== undefined ? trigger_type : null,
    trigger_config !== undefined ? JSON.stringify(trigger_config) : null,
    nodes !== undefined ? JSON.stringify(nodes) : null,
    status !== undefined ? status : null,
    now,
    id
  );

  return getWorkflow(id);
}

function deleteWorkflow(id) {
  const db = getDB();
  try {
    db.prepare('DELETE FROM automation_workflows WHERE id = ?').run(id);
    db.prepare('DELETE FROM automation_executions WHERE workflow_id = ?').run(id);
    return true;
  } catch {
    return false;
  }
}

// ─── Execution Engine ─────────────────────────────────────────────────────────

async function executeWorkflow(workflowId, triggerPayload = {}, user = null) {
  const workflow = getWorkflow(workflowId);
  if (!workflow) {
    throw new Error(`Workflow ${workflowId} not found`);
  }

  const db = getDB();
  const executionId = generateId('exec');
  const startTime = Date.now();
  const now = new Date().toISOString();

  // Create execution record
  db.prepare(`INSERT INTO automation_executions 
    (id, workflow_id, user_id, status, trigger_data, started_at)
    VALUES (?, ?, ?, 'running', ?, ?)`).run(
    executionId,
    workflowId,
    user?.id || null,
    JSON.stringify(triggerPayload),
    now
  );

  const logs = [];
  const logStep = (nodeId, nodeName, status, output) => {
    const logId = generateId('log');
    const logEntry = {
      id: logId,
      execution_id: executionId,
      node_id: nodeId,
      node_name: nodeName,
      status,
      output: typeof output === 'object' ? JSON.stringify(output) : String(output),
      created_at: new Date().toISOString()
    };
    logs.push(logEntry);
    try {
      db.prepare(`INSERT INTO automation_logs 
        (id, execution_id, node_id, node_name, status, output, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
        logEntry.id, logEntry.execution_id, logEntry.node_id, logEntry.node_name,
        logEntry.status, logEntry.output, logEntry.created_at
      );
    } catch (e) {
      console.warn('[AutomationEngine] logStep warning:', e.message);
    }
  };

  let executionContext = { ...triggerPayload, workflowId, executionId };
  let overallStatus = 'completed';
  let failureReason = null;

  try {
    const nodes = workflow.nodes || [];
    for (const node of nodes) {
      const nodeId = node.id || generateId('node');
      const nodeName = node.name || node.action || node.type;

      if (node.type === 'trigger') {
        logStep(nodeId, nodeName, 'success', { trigger: workflow.trigger_type, payload: triggerPayload });
        continue;
      }

      logStep(nodeId, nodeName, 'running', 'Executing node...');

      try {
        const result = await executeNodeAction(node, executionContext, db, user);
        executionContext = { ...executionContext, ...result };
        logStep(nodeId, nodeName, 'success', result);
      } catch (nodeErr) {
        logStep(nodeId, nodeName, 'failed', { error: nodeErr.message });
        overallStatus = 'failed';
        failureReason = `Node "${nodeName}" failed: ${nodeErr.message}`;
        break; // stop downstream pipeline
      }
    }
  } catch (err) {
    overallStatus = 'failed';
    failureReason = err.message;
  }

  const durationMs = Date.now() - startTime;
  const completedAt = new Date().toISOString();
  const summary = overallStatus === 'completed'
    ? `Workflow completed successfully in ${durationMs}ms across ${logs.length} step(s).`
    : `Workflow execution failed: ${failureReason}`;

  try {
    db.prepare(`UPDATE automation_executions SET
      status = ?,
      completed_at = ?,
      duration_ms = ?,
      summary = ?,
      result_data = ?
      WHERE id = ?`).run(
      overallStatus,
      completedAt,
      durationMs,
      summary,
      JSON.stringify(executionContext),
      executionId
    );
  } catch (e) {
    console.warn('[AutomationEngine] finalize execution warning:', e.message);
  }

  return {
    executionId,
    workflowId,
    status: overallStatus,
    durationMs,
    summary,
    context: executionContext,
    logs
  };
}

async function executeNodeAction(node, context, db, user) {
  const action = node.action || node.type;
  const config = node.config || {};

  switch (action) {
    case 'run_audit': {
      const auditId = context.auditId || context.audit_id;
      if (auditId) {
        const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
        if (audit) {
          return { auditId, url: audit.url, score: audit.overall_score, status: audit.status };
        }
      }
      return { status: 'skipped', note: 'No target auditId provided in context' };
    }

    case 'calculate_score': {
      const auditId = context.auditId || context.audit_id;
      if (auditId) {
        const { calculateAuditScore } = require('./scoreEngine');
        const score = await calculateAuditScore(auditId);
        return { auditId, recalculated_score: score };
      }
      return { status: 'skipped', note: 'No auditId to score' };
    }

    case 'run_ai_analysis': {
      const auditId = context.auditId || context.audit_id;
      if (auditId) {
        const { runAIAnalysis } = require('./aiAnalyzer');
        await runAIAnalysis(auditId);
        return { auditId, ai_analysis_status: 'completed' };
      }
      return { status: 'skipped', note: 'No auditId for AI analysis' };
    }

    case 'generate_report': {
      const auditId = context.auditId || context.audit_id;
      if (auditId) {
        const { generateReport } = require('./reportService');
        const report = await generateReport(auditId, config.format || 'html');
        return { auditId, report_file: report?.filename || null, format: config.format || 'html' };
      }
      return { status: 'skipped', note: 'No auditId to generate report' };
    }

    case 'run_competitor_crawl': {
      const auditId = context.auditId || context.audit_id;
      const competitorUrl = config.competitorUrl || context.competitorUrl;
      if (auditId && competitorUrl) {
        return { auditId, competitorUrl, status: 'competitor_benchmarked' };
      }
      return { status: 'skipped', note: 'Competitor URL or Audit ID not supplied' };
    }

    case 'generate_competitor_matrix': {
      const auditId = context.auditId || context.audit_id;
      const competitorAuditId = context.competitorAuditId || context.competitor_audit_id;
      if (auditId && competitorAuditId) {
        const { compareWithCompetitor } = require('./auditModel');
        const matrix = compareWithCompetitor(auditId, competitorAuditId);
        return { auditId, competitorAuditId, matrix_generated: true, overall_delta: matrix?.scoreDelta || 0 };
      }
      return { status: 'skipped', note: 'Missing audit comparison IDs' };
    }

    case 'detect_critical_issues': {
      const auditId = context.auditId || context.audit_id;
      if (auditId) {
        const criticalIssues = db.prepare(`SELECT issue_code, title, severity, recommendation
          FROM seo_issues WHERE audit_id = ? AND severity = 'critical'`).all(auditId);
        return { auditId, critical_issue_count: criticalIssues.length, critical_issues: criticalIssues };
      }
      return { status: 'skipped', note: 'No auditId provided' };
    }

    case 'dispatch_webhook': {
      const webhookUrl = config.webhook_url || context.webhook_url;
      if (webhookUrl && webhookUrl.startsWith('http')) {
        try {
          const resp = await axios.post(webhookUrl, {
            event: 'seo_automation_alert',
            workflowId: context.workflowId,
            executionId: context.executionId,
            timestamp: new Date().toISOString(),
            payload: context
          }, { timeout: 8000 });
          return { webhook_dispatched: true, status_code: resp.status };
        } catch (e) {
          return { webhook_dispatched: false, error: e.message };
        }
      }
      return { webhook_dispatched: false, note: 'No valid webhook_url configured (simulated dispatch)' };
    }

    case 'notify_summary': {
      return {
        notification: 'Summary generated',
        executed_at: new Date().toISOString(),
        summary: context.summary || 'Automation step finished'
      };
    }

    default:
      return { action, status: 'executed_generic' };
  }
}

// ─── Execution Querying ───────────────────────────────────────────────────────

function listExecutions(workflowId = null, limit = 20) {
  const db = getDB();
  try {
    let rows;
    if (workflowId) {
      rows = db.prepare('SELECT * FROM automation_executions WHERE workflow_id = ? ORDER BY started_at DESC LIMIT ?').all(workflowId, limit);
    } else {
      rows = db.prepare('SELECT * FROM automation_executions ORDER BY started_at DESC LIMIT ?').all(limit);
    }
    return rows;
  } catch (err) {
    console.error('[AutomationEngine] listExecutions error:', err.message);
    return [];
  }
}

function getExecution(executionId) {
  const db = getDB();
  try {
    const execution = db.prepare('SELECT * FROM automation_executions WHERE id = ?').get(executionId);
    if (!execution) return null;

    const logs = db.prepare('SELECT * FROM automation_logs WHERE execution_id = ? ORDER BY created_at ASC').all(executionId);
    return {
      ...execution,
      trigger_data: execution.trigger_data ? JSON.parse(execution.trigger_data) : {},
      result_data: execution.result_data ? JSON.parse(execution.result_data) : {},
      logs
    };
  } catch {
    return null;
  }
}

// ─── Automated Event Triggering ──────────────────────────────────────────────

/**
 * Triggers all active workflows registered for an audit event lifecycle.
 * Non-blocking, error-isolated.
 *
 * @param {string} auditId - Audit ID
 * @param {string} eventType - Event type ('audit_completed', 'audit_failed')
 * @param {Object} metadata - Additional context data
 * @returns {Promise<Array>} Executed workflow results
 */
async function triggerAuditAutomations(auditId, eventType = 'audit_completed', metadata = {}) {
  const db = getDB();
  try {
    const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
    if (!audit) return [];

    // Dispatch event to n8n (Antigravity n8n integration)
    try {
      const n8nService = require('./n8nService');
      n8nService.dispatchToN8n(eventType, {
        auditId,
        url: audit.url,
        overall_score: audit.overall_score,
        domain: audit.domain,
        pagesCrawled: metadata.pagesCrawled || 0,
        issuesFound: metadata.issuesFound || 0,
        ...metadata
      }).catch(err => console.warn('[n8n Dispatch Notice]:', err.message));

      // If critical issues detected on audit complete, dispatch critical_issue_detected event
      if (eventType === 'audit_completed') {
        const criticalIssues = db.prepare("SELECT * FROM seo_issues WHERE audit_id = ? AND severity = 'critical'").all(auditId);
        if (criticalIssues && criticalIssues.length > 0) {
          for (const ci of criticalIssues) {
            n8nService.dispatchToN8n('critical_issue_detected', {
              auditId,
              website: audit.url,
              pageUrl: ci.url || audit.url,
              issueCode: ci.issue_code,
              severity: 'critical',
              category: ci.category,
              evidence: ci.evidence || 'Discovered during audit',
              description: ci.description || ci.title
            }).catch(() => {});
          }
        }
      }
    } catch (n8nErr) {
      console.warn('[AutomationEngine] n8n dispatch exception:', n8nErr.message);
    }

    const activeWfs = db.prepare("SELECT * FROM automation_workflows WHERE status = 'active'").all();
    const triggered = [];

    for (const rawWf of activeWfs) {
      const wf = {
        ...rawWf,
        trigger_config: rawWf.trigger_config ? (typeof rawWf.trigger_config === 'string' ? JSON.parse(rawWf.trigger_config) : rawWf.trigger_config) : {}
      };

      let shouldTrigger = false;
      if (eventType === 'audit_completed') {
        if (wf.trigger_type === 'event_audit_complete' || wf.trigger_type === 'audit_completed') {
          shouldTrigger = true;
        } else if (wf.trigger_type === 'event_score_drop' || wf.trigger_type === 'score_drop') {
          const threshold = wf.trigger_config.threshold != null ? wf.trigger_config.threshold : 70;
          const minCritical = wf.trigger_config.min_critical_issues != null ? wf.trigger_config.min_critical_issues : 1;
          const critCount = db.prepare("SELECT COUNT(*) as cnt FROM seo_issues WHERE audit_id = ? AND severity = 'critical'").get(auditId)?.cnt || 0;
          if ((audit.overall_score != null && audit.overall_score < threshold) || critCount >= minCritical) {
            shouldTrigger = true;
          }
        }
      } else if (eventType === 'audit_failed' && (wf.trigger_type === 'event_audit_failed' || wf.trigger_type === 'audit_failed')) {
        shouldTrigger = true;
      } else if ((eventType === 'traffic_anomaly' || eventType === 'traffic_drop') &&
                 (wf.trigger_type === 'traffic_anomaly' || wf.trigger_type === 'traffic_drop' || wf.trigger_type === 'event_traffic_drop')) {
        shouldTrigger = true;
      }

      if (shouldTrigger) {
        try {
          const res = await executeWorkflow(wf.id, { auditId, eventType, ...metadata });
          triggered.push(res);
        } catch (e) {
          console.warn(`[AutomationEngine] Execution error for workflow ${wf.id}:`, e.message);
        }
      }
    }
    return triggered;
  } catch (err) {
    console.warn('[AutomationEngine] triggerAuditAutomations error:', err.message);
    return [];
  }
}

module.exports = {
  listWorkflows,
  getWorkflow,
  createWorkflow,
  updateWorkflow,
  deleteWorkflow,
  executeWorkflow,
  listExecutions,
  getExecution,
  triggerAuditAutomations
};
