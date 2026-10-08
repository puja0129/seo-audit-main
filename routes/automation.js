/**
 * Automation REST API Routes
 *
 * Exposes endpoints for managing and executing n8n-style SEO automation workflows:
 *   - GET    /api/automation/workflows           (list workflows)
 *   - GET    /api/automation/workflows/:id       (get workflow details)
 *   - POST   /api/automation/workflows           (create new workflow)
 *   - PUT    /api/automation/workflows/:id       (update workflow)
 *   - DELETE /api/automation/workflows/:id       (delete workflow)
 *   - POST   /api/automation/workflows/:id/run   (execute workflow immediately)
 *   - GET    /api/automation/executions          (list execution history)
 *   - GET    /api/automation/executions/:id      (get execution details & logs)
 */

'use strict';

const express = require('express');
const router = express.Router();
const { requireAuth } = require('../services/authService');
const automationEngine = require('../services/automationEngine');
const n8nService = require('../services/n8nService');

// ─── n8n Public & Webhook Endpoints ──────────────────────────────────────────

// GET /api/automation/n8n/status - Health status of n8n connection & discovered workflows
router.get('/n8n/status', async (req, res) => {
  try {
    const status = await n8nService.getStatus();
    res.json({ success: true, ...status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/automation/n8n/webhook - Inbound webhook handler from n8n into Vortex Aziel
// Authenticated via X-Vortex-Secret or Authorization: Bearer <secret>
router.post('/n8n/webhook', async (req, res) => {
  try {
    const result = await n8nService.handleInboundWebhook(req);
    res.json(result);
  } catch (err) {
    const statusCode = err.status || 500;
    res.status(statusCode).json({ success: false, error: err.message });
  }
});

// All standard automation CRUD endpoints require user session authentication
router.use(requireAuth);

// POST /api/automation/n8n/dispatch - Outbound manual trigger to n8n (Authenticated)
router.post('/n8n/dispatch', async (req, res) => {
  try {
    const { eventType, data } = req.body;
    if (!eventType) return res.status(400).json({ error: 'eventType is required' });

    const result = await n8nService.dispatchToN8n(eventType, {
      ...data,
      userId: req.user.id
    }, {
      userId: req.user.id
    });

    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/automation/workflows - List workflows
router.get('/workflows', (req, res) => {
  try {
    const workflows = automationEngine.listWorkflows(req.user.role === 'admin' ? null : req.user.id);
    res.json({ success: true, workflows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/automation/workflows/:id - Get workflow details
router.get('/workflows/:id', (req, res) => {
  try {
    const workflow = automationEngine.getWorkflow(req.params.id);
    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found' });
    }
    if (workflow.user_id && req.user.role !== 'admin' && workflow.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to access this workflow.' });
    }
    res.json({ success: true, workflow });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/automation/workflows - Create new workflow
router.post('/workflows', (req, res) => {
  try {
    const { name, description, trigger_type, trigger_config, nodes, status } = req.body;
    if (!name) return res.status(400).json({ error: 'Workflow name is required' });

    const workflow = automationEngine.createWorkflow({
      name,
      description,
      trigger_type,
      trigger_config,
      nodes,
      status
    }, req.user.id);

    res.status(201).json({ success: true, workflow });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/automation/workflows/:id - Update workflow
router.put('/workflows/:id', (req, res) => {
  try {
    const workflow = automationEngine.getWorkflow(req.params.id);
    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found' });
    }
    if (workflow.user_id && req.user.role !== 'admin' && workflow.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to modify this workflow.' });
    }
    const updated = automationEngine.updateWorkflow(req.params.id, req.body);
    res.json({ success: true, workflow: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/automation/workflows/:id - Delete workflow
router.delete('/workflows/:id', (req, res) => {
  try {
    const workflow = automationEngine.getWorkflow(req.params.id);
    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found or could not be deleted' });
    }
    if (workflow.user_id && req.user.role !== 'admin' && workflow.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to delete this workflow.' });
    }
    const deleted = automationEngine.deleteWorkflow(req.params.id);
    res.json({ success: true, message: 'Workflow deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/automation/workflows/:id/run - Trigger workflow execution
router.post('/workflows/:id/run', async (req, res) => {
  try {
    const workflow = automationEngine.getWorkflow(req.params.id);
    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found' });
    }
    if (workflow.user_id && req.user.role !== 'admin' && workflow.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: You do not have permission to execute this workflow.' });
    }
    const triggerPayload = req.body || {};
    const execution = await automationEngine.executeWorkflow(req.params.id, triggerPayload, req.user);
    res.json({ success: true, execution });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/automation/executions - List execution history
router.get('/executions', (req, res) => {
  try {
    const workflowId = req.query.workflow_id || null;
    const limit = parseInt(req.query.limit, 10) || 20;
    const executions = automationEngine.listExecutions(workflowId, limit);
    res.json({ success: true, executions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/automation/executions/:id - Get execution details and step logs
router.get('/executions/:id', (req, res) => {
  try {
    const execution = automationEngine.getExecution(req.params.id);
    if (!execution) {
      return res.status(404).json({ error: 'Execution not found' });
    }
    res.json({ success: true, execution });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
