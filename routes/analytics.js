const express = require('express');
const router = express.Router();
const { getDB } = require('../database/init');
const { requireAuth } = require('../services/authService');
const analyticsService = require('../services/analyticsService');

// Helper: Verify audit ownership (admins can access all; users can only access their own)
function checkAuditAccess(auditId, user) {
  if (!user) return { allowed: false, status: 401, error: 'Authentication required. Please sign in.' };
  if (user.role === 'admin') return { allowed: true };
  const db = getDB();
  const audit = db.prepare('SELECT user_id FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { allowed: false, status: 404, error: 'Audit not found' };
  if (audit.user_id && audit.user_id !== user.id) {
    return { allowed: false, status: 403, error: 'Access denied: You do not have permission to access this audit.' };
  }
  return { allowed: true };
}

// ─── 1. Connections Management ───────────────────────────────────────────────

// GET /api/analytics/connections/:auditId
router.get('/connections/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const connections = analyticsService.getConnections(req.params.auditId, req.user.id);
    res.json({ success: true, connections });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/analytics/connections
router.post('/connections', requireAuth, (req, res) => {
  try {
    const { auditId, websiteDomain, provider, propertyId, propertyName, credentials } = req.body;
    if (!auditId || !provider || !propertyId) {
      return res.status(400).json({ error: 'auditId, provider, and propertyId are required' });
    }

    const access = checkAuditAccess(auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = analyticsService.saveConnection({
      auditId,
      userId: req.user.id,
      websiteDomain,
      provider,
      propertyId,
      propertyName,
      credentials
    });

    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/analytics/connections/:id
router.delete('/connections/:id', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const conn = db.prepare('SELECT * FROM analytics_connections WHERE id = ?').get(req.params.id);
    if (!conn) return res.status(404).json({ error: 'Connection not found' });

    if (req.user.role !== 'admin' && conn.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied to this connection' });
    }

    const result = analyticsService.deleteConnection(req.params.id, req.user.id);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/analytics/sync/:auditId
router.post('/sync/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await analyticsService.syncAnalyticsData(req.params.auditId, req.user.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── 2. Query Endpoints ───────────────────────────────────────────────────────

// GET /api/analytics/overview/:auditId
router.get('/overview/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const dateRange = req.query.date_range || 'last_30_days';
    const overview = analyticsService.getOverview(req.params.auditId, dateRange);
    res.json({ success: true, ...overview });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analytics/trends/:auditId
router.get('/trends/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const dateRange = req.query.date_range || 'last_30_days';
    const metric = req.query.metric || 'sessions';
    const trends = analyticsService.getTrends(req.params.auditId, dateRange, metric);
    res.json({ success: true, ...trends });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analytics/sources/:auditId
router.get('/sources/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const dateRange = req.query.date_range || 'last_30_days';
    const sources = analyticsService.getSources(req.params.auditId, dateRange);
    res.json({ success: true, ...sources });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analytics/pages/:auditId
router.get('/pages/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const dateRange = req.query.date_range || 'last_30_days';
    const pages = analyticsService.getTopPages(req.params.auditId, dateRange);
    res.json({ success: true, ...pages });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analytics/correlation/:auditId
router.get('/correlation/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const correlation = analyticsService.getSeoTrafficCorrelation(req.params.auditId);
    res.json({ success: true, ...correlation });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analytics/search-performance/:auditId
router.get('/search-performance/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const dateRange = req.query.date_range || 'last_30_days';
    const search = analyticsService.getSearchPerformance(req.params.auditId, dateRange);
    res.json({ success: true, ...search });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analytics/visitor-behavior/:auditId
router.get('/visitor-behavior/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const behavior = analyticsService.getVisitorBehavior(req.params.auditId);
    res.json({ success: true, ...behavior });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analytics/conversions/:auditId
router.get('/conversions/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const dateRange = req.query.date_range || 'last_30_days';
    const conversions = analyticsService.getConversionIntelligence(req.params.auditId, dateRange);
    res.json({ success: true, ...conversions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/analytics/ai-insights/:auditId
router.get('/ai-insights/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const insights = analyticsService.getAiTrafficInsights(req.params.auditId);
    res.json({ success: true, ...insights });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
