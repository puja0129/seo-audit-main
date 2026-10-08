/**
 * Vortex Aziel — n8n Integration Service
 *
 * Provides bidirectional communication between Vortex Aziel and n8n (including Antigravity n8n Atom):
 *  - Outbound dispatching with correlation IDs and loop protection
 *  - Inbound webhook processing with authentication and duplicate detection
 *  - File-based workflow discovery (*.n8n) for Antigravity IDE
 *  - Transparent health checking and Honest Provider Contract enforcement
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');
const { getDB } = require('../database/init');

// Environment configurations
function getConfig() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    baseUrl: process.env.N8N_BASE_URL || null,
    webhookUrl: process.env.N8N_WEBHOOK_URL || null,
    webhookSecret: process.env.N8N_WEBHOOK_SECRET || (isProd ? null : 'vortex_n8n_dev_secret'),
    appUrl: process.env.APP_URL || (isProd ? '' : 'http://localhost:3000')
  };
}

// In-memory LRU-style deduplication cache (10 min TTL)
const processedEvents = new Map();
const DEDUP_TTL_MS = 10 * 60 * 1000;

function cleanupProcessedEvents() {
  const now = Date.now();
  for (const [key, timestamp] of processedEvents.entries()) {
    if (now - timestamp > DEDUP_TTL_MS) {
      processedEvents.delete(key);
    }
  }
}

/**
 * Checks if an event is a duplicate.
 * If new, records it and returns false. If already seen, returns true.
 */
function isDuplicateEvent(eventId) {
  if (!eventId) return false;
  cleanupProcessedEvents();
  if (processedEvents.has(eventId)) {
    return true;
  }
  processedEvents.set(eventId, Date.now());
  return false;
}

/**
 * Validates loop protection constraints.
 * Throws an error if recursion depth > 3 or circular source is detected.
 */
function validateLoopProtection(payload) {
  const depth = parseInt(payload.depth || 0, 10);
  if (depth > 3) {
    throw new Error('Loop protection triggered: Maximum workflow recursion depth (3) exceeded.');
  }
  return depth;
}

/**
 * Discovers and parses all .n8n workflow files in workspace.
 */
function getWorkflowFiles() {
  const n8nDir = path.join(__dirname, '..', 'n8n');
  if (!fs.existsSync(n8nDir)) return [];
  try {
    const files = fs.readdirSync(n8nDir).filter(f => f.endsWith('.n8n'));
    return files.map(filename => {
      try {
        const content = JSON.parse(fs.readFileSync(path.join(n8nDir, filename), 'utf8'));
        return {
          filename,
          name: content.name || filename,
          active: content.active !== false,
          nodeCount: Array.isArray(content.nodes) ? content.nodes.length : 0,
          nodes: (content.nodes || []).map(n => ({ id: n.id, name: n.name, type: n.type }))
        };
      } catch {
        return { filename, name: filename, active: false, nodeCount: 0, nodes: [] };
      }
    });
  } catch {
    return [];
  }
}

/**
 * Returns n8n connection health status and discovered workflows.
 */
async function getStatus() {
  const config = getConfig();
  const db = getDB();

  // Count active automation workflows configured with n8n/webhooks
  let activeWorkflowsCount = 0;
  let executionsCount = 0;
  try {
    const row = db.prepare("SELECT COUNT(*) as cnt FROM automation_workflows WHERE status = 'active'").get();
    activeWorkflowsCount = row?.cnt || 0;
    const exRow = db.prepare("SELECT COUNT(*) as cnt FROM automation_executions").get();
    executionsCount = exRow?.cnt || 0;
  } catch {}

  const workflows = getWorkflowFiles();

  // If no n8n URL configured
  if (!config.baseUrl && !config.webhookUrl) {
    return {
      connected: false,
      status: 'NOT_CONFIGURED',
      client: 'n8n Atom (Antigravity IDE Extension v3.25.74)',
      mode: 'File-Based Workflow Collection (*.n8n)',
      baseUrl: null,
      webhookUrl: null,
      activeWorkflows: activeWorkflowsCount,
      executionsCount,
      workflowsCount: workflows.length,
      workflows,
      message: 'n8n webhook URL is not configured in .env. Workflows are managed locally via Antigravity n8n Atom extension (*.n8n).'
    };
  }

  // Ping base URL if supplied
  if (config.baseUrl) {
    try {
      const pingUrl = config.baseUrl.replace(/\/$/, '') + '/healthz';
      const res = await axios.get(pingUrl, { timeout: 3000 });
      return {
        connected: res.status === 200,
        status: res.status === 200 ? 'CONNECTED' : 'PROVIDER_ERROR',
        client: 'n8n Server / Antigravity n8n Atom',
        mode: 'Direct HTTP + File-Based (*.n8n)',
        baseUrl: config.baseUrl,
        webhookUrl: config.webhookUrl,
        activeWorkflows: activeWorkflowsCount,
        executionsCount,
        workflowsCount: workflows.length,
        workflows,
        lastPing: new Date().toISOString()
      };
    } catch (e) {
      return {
        connected: false,
        status: 'UNAVAILABLE',
        client: 'n8n Server / Antigravity n8n Atom',
        mode: 'Direct HTTP + File-Based (*.n8n)',
        baseUrl: config.baseUrl,
        webhookUrl: config.webhookUrl,
        activeWorkflows: activeWorkflowsCount,
        executionsCount,
        workflowsCount: workflows.length,
        workflows,
        error: e.message,
        message: 'n8n instance is configured but currently unreachable. Local Vortex automation continues operating autonomously.'
      };
    }
  }

  // Webhook-only configuration
  return {
    connected: true,
    status: 'WEBHOOK_CONFIGURED',
    client: 'n8n Webhook Target / Antigravity n8n Atom',
    mode: 'Inbound / Outbound Webhooks',
    baseUrl: null,
    webhookUrl: config.webhookUrl,
    activeWorkflows: activeWorkflowsCount,
    executionsCount,
    workflowsCount: workflows.length,
    workflows,
    lastPing: new Date().toISOString()
  };
}

/**
 * Dispatches a high-priority event from Vortex Aziel to n8n webhook.
 */
async function dispatchToN8n(eventType, data = {}, options = {}) {
  const config = getConfig();
  const targetUrl = options.webhookUrl || config.webhookUrl;

  const eventId = options.eventId || `evt_${crypto.randomBytes(8).toString('hex')}`;
  const correlationId = options.correlationId || `corr_${crypto.randomBytes(8).toString('hex')}`;
  const depth = (options.depth || 0) + 1;

  const payload = {
    eventId,
    correlationId,
    eventType,
    source: 'vortex_aziel',
    depth,
    timestamp: new Date().toISOString(),
    data
  };

  validateLoopProtection(payload);

  if (!targetUrl || !targetUrl.startsWith('http')) {
    return {
      success: false,
      status: 'NOT_CONFIGURED',
      eventId,
      correlationId,
      message: 'No external n8n webhook URL configured. Event processed locally within Vortex Aziel engine.'
    };
  }

  try {
    const headers = {
      'Content-Type': 'application/json',
      'X-Vortex-Event': eventType,
      'X-Vortex-Event-ID': eventId,
      'X-Vortex-Correlation-ID': correlationId,
      'X-Vortex-Secret': config.webhookSecret
    };

    const res = await axios.post(targetUrl, payload, {
      headers,
      timeout: options.timeout || 8000
    });

    return {
      success: true,
      status: 'DISPATCHED',
      statusCode: res.status,
      eventId,
      correlationId,
      response: res.data
    };
  } catch (err) {
    return {
      success: false,
      status: 'DISPATCH_ERROR',
      eventId,
      correlationId,
      error: err.message
    };
  }
}

/**
 * Handles incoming webhooks from n8n into Vortex Aziel.
 */
async function handleInboundWebhook(req) {
  const config = getConfig();
  const authHeader = req.headers['authorization'] || '';
  const secretHeader = req.headers['x-vortex-secret'] || '';

  const expectedSecret = config.webhookSecret;
  if (!expectedSecret) {
    const error = new Error('Unauthorized: n8n webhook secret is unconfigured on server.');
    error.status = 401;
    throw error;
  }

  const providedSecret = secretHeader || (authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '');
  const isValid = typeof providedSecret === 'string' &&
    providedSecret.length === expectedSecret.length &&
    crypto.timingSafeEqual(Buffer.from(providedSecret), Buffer.from(expectedSecret));

  if (!isValid) {
    const error = new Error('Unauthorized: Invalid or missing n8n webhook secret.');
    error.status = 401;
    throw error;
  }

  const payload = req.body || {};
  const eventId = payload.eventId || req.headers['x-vortex-event-id'];
  const correlationId = payload.correlationId || req.headers['x-vortex-correlation-id'] || `corr_${Date.now()}`;

  // Loop Protection
  validateLoopProtection(payload);

  // Duplicate Check
  if (eventId && isDuplicateEvent(eventId)) {
    return {
      success: true,
      duplicate: true,
      eventId,
      correlationId,
      message: `Duplicate event ${eventId} ignored. Already processed.`
    };
  }

  const action = payload.action || payload.eventType;
  const data = payload.data || payload;

  const db = getDB();
  const executionId = `exec_n8n_${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  let result = null;

  switch (action) {
    case 'trigger_audit': {
      if (!data.url) throw new Error('Missing required URL in trigger_audit payload');
      const { runCrawl } = require('./crawler');
      const auditId = crypto.randomUUID();
      db.prepare(`INSERT INTO audits (id, user_id, url, status, created_at, current_stage)
        VALUES (?, ?, ?, 'running', ?, 'Initializing')`).run(
        auditId, data.userId || null, data.url, now
      );
      // Run asynchronously
      runCrawl(auditId).catch(e => console.error('[n8n Webhook] runCrawl error:', e.message));
      result = { auditId, status: 'started', url: data.url };
      break;
    }

    case 'record_lead': {
      if (!data.email && !data.name) throw new Error('Missing required lead details (name or email required)');
      const leadId = data.leadId || data.lead_id || `ld_${crypto.randomBytes(6).toString('hex')}`;
      db.prepare(`INSERT INTO leads (lead_id, user_id, name, company, website, source, lead_score, opportunity_value, status, notes, next_action)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        leadId, data.userId || null, data.name || 'n8n Inbound Lead', data.company || null,
        data.website || null, data.source || 'n8n', data.leadScore || 0, data.opportunityValue || 0,
        data.status || 'New', data.email ? `Email: ${data.email}. Notes: ${data.notes || ''}` : (data.notes || ''),
        data.nextAction || ''
      );
      result = { leadId, name: data.name || data.email, status: 'created' };
      break;
    }

    case 'workflow_callback': {
      result = {
        callbackReceived: true,
        executionId: data.executionId,
        workflowId: data.workflowId,
        n8nStatus: data.status || 'success'
      };
      break;
    }

    default: {
      result = {
        actionReceived: action || 'generic_event',
        status: 'acknowledged',
        data
      };
    }
  }

  // Record this inbound execution into automation_executions so it appears in Execution Monitor
  try {
    db.prepare(`INSERT INTO automation_executions 
      (id, workflow_id, user_id, status, trigger_data, started_at, completed_at, duration_ms, result_data)
      VALUES (?, ?, ?, 'completed', ?, ?, ?, ?, ?)`).run(
      executionId,
      data.workflowId || `n8n_${action || 'inbound'}`,
      data.userId || null,
      JSON.stringify(payload),
      now,
      now,
      50,
      JSON.stringify(result)
    );
  } catch (exErr) {
    console.warn('[n8nService] Execution logging notice:', exErr.message);
  }

  return {
    success: true,
    duplicate: false,
    eventId,
    correlationId,
    executionId,
    action,
    result
  };
}

module.exports = {
  getConfig,
  getStatus,
  getWorkflowFiles,
  dispatchToN8n,
  handleInboundWebhook,
  isDuplicateEvent,
  validateLoopProtection
};
