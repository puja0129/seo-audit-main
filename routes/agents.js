/**
 * SEO Agent Team REST API Routes
 *
 * Exposes endpoints to discover departments/specialists, dispatch single agent tasks,
 * execute orchestrated multi-specialist pipelines, inspect execution traces,
 * manage safety approvals, and track token spend/budget.
 */

'use strict';

const express = require('express');
const router = express.Router();
const { requireAuth } = require('../services/authService');
const {
  dispatchTask,
  runPipeline,
  getTaskDetails,
  listUserTasks,
  getUserBudget,
  listPendingApprovals,
  resolveApproval,
  listDepartments,
  listSpecialists
} = require('../services/agents/agentOrchestrator');
const { getSpecialist } = require('../services/agents/agentRegistry');

// ─── 1. Metadata Discovery (Public / Authenticated) ──────────────────────────

/**
 * GET /api/agents/departments
 * List all 10 SEO departments with lead specialists and metadata.
 */
router.get('/departments', (req, res) => {
  try {
    const departments = listDepartments();
    res.json({ success: true, count: departments.length, departments });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/agents/specialists
 * List all 50 specialist roles, optionally filtered by ?department=<id>
 */
router.get('/specialists', (req, res) => {
  try {
    const departmentId = req.query.department ? parseInt(req.query.department, 10) : null;
    const specialists = listSpecialists(departmentId);
    res.json({ success: true, count: specialists.length, specialists });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/agents/specialists/:id
 * Retrieve schema, permitted tools, limits, and evidence rules for a specific specialist.
 */
router.get('/specialists/:id', (req, res) => {
  try {
    const specialist = getSpecialist(req.params.id);
    if (!specialist) {
      return res.status(404).json({ success: false, error: `Specialist "${req.params.id}" not found.` });
    }
    // Return descriptor without exposing internal handler reference
    const { handler, ...descriptor } = specialist;
    res.json({ success: true, specialist: descriptor });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── 2. Task Dispatch & Execution (Authenticated) ────────────────────────────

/**
 * POST /api/agents/tasks
 * Dispatch a specialist task with quota check, security validation, and bounded recovery.
 */
router.post('/tasks', requireAuth, async (req, res) => {
  try {
    const { specialistId, input = {}, requireApproval = false } = req.body;
    if (!specialistId) {
      return res.status(400).json({ success: false, error: 'Missing required field: specialistId' });
    }

    const result = await dispatchTask({
      specialistId,
      input,
      user: req.user,
      requireApproval: Boolean(requireApproval)
    });

    const statusCode = result.status === 'PENDING_APPROVAL' ? 202 : 200;
    res.status(statusCode).json({ success: true, task: result });
  } catch (err) {
    const msg = err.message || 'Execution error';
    if (msg.includes('Security Error')) {
      return res.status(403).json({ success: false, error: msg });
    }
    if (msg.includes('Access Denied')) {
      return res.status(403).json({ success: false, error: msg });
    }
    if (msg.includes('Concurrency Limit') || msg.includes('Budget Exceeded') || msg.includes('Quota Exceeded')) {
      return res.status(429).json({ success: false, error: msg });
    }
    if (msg.includes('Routing Error') || msg.includes('Validation Error')) {
      return res.status(400).json({ success: false, error: msg });
    }
    res.status(500).json({ success: false, error: msg });
  }
});

/**
 * GET /api/agents/tasks
 * List current user's dispatched tasks, optionally filtered by ?auditId=
 */
router.get('/tasks', requireAuth, (req, res) => {
  try {
    const auditId = req.query.auditId || null;
    const limit = Math.min(parseInt(req.query.limit || '50', 10), 100);
    const tasks = listUserTasks(req.user.id, auditId, limit);
    res.json({ success: true, count: tasks.length, tasks });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/agents/tasks/:id
 * Retrieve detailed task outcome, evidence, and step-by-step execution traces.
 */
router.get('/tasks/:id', requireAuth, (req, res) => {
  try {
    const task = getTaskDetails(req.params.id, req.user);
    if (!task) {
      return res.status(404).json({ success: false, error: 'Task not found.' });
    }
    res.json({ success: true, task });
  } catch (err) {
    if (err.message.includes('Access Denied')) {
      return res.status(403).json({ success: false, error: err.message });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── 3. Multi-Specialist Pipeline (Authenticated) ────────────────────────────

/**
 * POST /api/agents/pipeline
 * Execute coordinated multi-department SEO workflow across selected leads.
 */
router.post('/pipeline', requireAuth, async (req, res) => {
  try {
    const { auditId, departmentIds } = req.body;
    if (!auditId) {
      return res.status(400).json({ success: false, error: 'Missing required field: auditId' });
    }

    const pipelineResult = await runPipeline({
      auditId,
      departmentIds: Array.isArray(departmentIds) ? departmentIds : [1, 2, 3, 4, 7, 9],
      user: req.user
    });

    res.json({ success: true, pipeline: pipelineResult });
  } catch (err) {
    const msg = err.message || 'Pipeline execution failed';
    if (msg.includes('Access Denied')) {
      return res.status(403).json({ success: false, error: msg });
    }
    if (msg.includes('not found')) {
      return res.status(404).json({ success: false, error: msg });
    }
    res.status(500).json({ success: false, error: msg });
  }
});

// ─── 4. Budget & Spend Tracking ──────────────────────────────────────────────

/**
 * GET /api/agents/budget
 * Check current agent monthly budget, spend, and remaining USD.
 */
router.get('/budget', requireAuth, (req, res) => {
  try {
    const budget = getUserBudget(req.user.id);
    res.json({ success: true, budget });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── 5. Safety Approvals ─────────────────────────────────────────────────────

/**
 * GET /api/agents/approvals
 * List pending action approvals (admins see all, normal users see their own).
 */
router.get('/approvals', requireAuth, (req, res) => {
  try {
    const approvals = listPendingApprovals(req.user.id, req.user.role);
    res.json({ success: true, count: approvals.length, approvals });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/agents/approvals/:id
 * Approve or reject a sensitive or live action.
 */
router.post('/approvals/:id', requireAuth, async (req, res) => {
  try {
    const { action } = req.body; // 'APPROVE' or 'REJECT'
    if (!action || !['APPROVE', 'REJECT'].includes(action)) {
      return res.status(400).json({ success: false, error: 'Action must be "APPROVE" or "REJECT"' });
    }

    const result = await resolveApproval(req.params.id, action, req.user);
    res.json({ success: true, result });
  } catch (err) {
    const msg = err.message || 'Approval resolution failed';
    if (msg.includes('Access Denied')) {
      return res.status(403).json({ success: false, error: msg });
    }
    if (msg.includes('not found')) {
      return res.status(404).json({ success: false, error: msg });
    }
    res.status(500).json({ success: false, error: msg });
  }
});

module.exports = router;

