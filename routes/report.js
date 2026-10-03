const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { getDB } = require('../database/init');
const { generatePDFReport, generateExcelReport } = require('../services/reportService');
const { buildNormalizedAudit } = require('../services/auditModel');
const { requireAuth } = require('../services/authService');

// Helper: Check audit ownership
function checkAuditAccess(auditId, user) {
  if (!user) return { allowed: false, status: 401, error: 'Authentication required' };
  if (user.role === 'admin') return { allowed: true };
  const db = getDB();
  const audit = db.prepare('SELECT user_id FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { allowed: false, status: 404, error: 'Audit not found' };
  if (audit.user_id && audit.user_id !== user.id) {
    return { allowed: false, status: 403, error: 'Access denied: You do not have permission to access this report.' };
  }
  return { allowed: true };
}

// GET /api/reports/json/:auditId - Export full normalized audit JSON (Requires authentication)
router.get('/json/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const normalized = buildNormalizedAudit(req.params.auditId);
    const domain = (normalized.domain || normalized.crawl?.targetDomain || 'target').replace(/[^a-zA-Z0-9.-]/g, '_');
    const filename = `seo_audit_${domain}_${new Date().toISOString().split('T')[0]}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(normalized, null, 2));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/reports/pdf/:auditId - Generate PDF (Requires authentication)
router.post('/pdf/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const report = await generatePDFReport(req.params.auditId);
    // Ensure download url routes through protected download endpoint
    if (report && report.filename) {
      report.url = `/api/reports/download/${report.filename}`;
    }
    res.json({ success: true, report });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/reports/excel/:auditId - Generate Excel (Requires authentication)
router.post('/excel/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const report = await generateExcelReport(req.params.auditId);
    if (report && report.filename) {
      report.url = `/api/reports/download/${report.filename}`;
    }
    res.json({ success: true, report });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/reports/generate - Unified report generation (pdf or excel)
router.post('/generate', requireAuth, async (req, res) => {
  try {
    const { auditId, format } = req.body;
    if (!auditId) return res.status(400).json({ error: 'auditId is required' });

    const access = checkAuditAccess(auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    let report;
    if (format === 'excel' || format === 'xlsx') {
      report = await generateExcelReport(auditId);
    } else {
      report = await generatePDFReport(auditId);
    }

    if (report && report.filename) {
      report.url = `/api/reports/download/${report.filename}`;
    }
    res.json({ success: true, report, url: report?.url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/reports/download/:filename - Secure report download (Requires authentication & ownership)
router.get('/download/:filename', requireAuth, (req, res) => {
  try {
    const filename = path.basename(req.params.filename);
    const localPath = path.join(__dirname, '..', 'storage', 'reports', filename);
    const tmpPath = path.join('/tmp', 'storage', 'reports', filename);
    const filePath = fs.existsSync(tmpPath) ? tmpPath : localPath;

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Report file not found' });
    }

    // Verify report ownership
    if (req.user.role !== 'admin') {
      const db = getDB();
      const report = db.prepare('SELECT audit_id FROM audit_reports WHERE file_path LIKE ?').get(`%${filename}`);
      if (report && report.audit_id) {
        const audit = db.prepare('SELECT user_id FROM audits WHERE id = ?').get(report.audit_id);
        if (audit && audit.user_id && audit.user_id !== req.user.id) {
          return res.status(403).json({ error: 'Access denied: You do not have permission to download this report.' });
        }
      }
    }

    res.download(filePath, filename);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/reports/:auditId - List generated reports for audit (Requires authentication)
router.get('/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const db = getDB();
    const reports = db.prepare('SELECT * FROM audit_reports WHERE audit_id = ? ORDER BY generated_at DESC').all(req.params.auditId);
    // Sanitize URLs to use protected download route
    const sanitized = reports.map(r => ({
      ...r,
      url: r.file_path ? `/api/reports/download/${path.basename(r.file_path)}` : null
    }));
    res.json({ success: true, reports: sanitized });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/reports/tasks/export/:auditId - Export developer tasks as CSV or JSON (Requires authentication)
router.get('/tasks/export/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const db = getDB();
    const format = req.query.format || 'json';
    const insight = db.prepare(`SELECT detail FROM ai_insights WHERE audit_id = ? AND insight_type = 'developer_tasks'`).get(req.params.auditId);

    let tasks = [];
    if (insight && insight.detail) {
      try { tasks = JSON.parse(insight.detail); } catch { }
    }

    if (!tasks || tasks.length === 0) {
      const issues = db.prepare(`SELECT i.id as task_id, i.title, i.severity as priority, i.category, p.url as file_area, i.recommendation as action, i.impact as acceptance_criteria 
        FROM seo_issues i 
        LEFT JOIN audit_pages p ON i.page_id = p.id 
        WHERE i.audit_id = ? 
        ORDER BY CASE i.severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END`).all(req.params.auditId);
      tasks = issues.map(i => ({
        task_id: `ISSUE-${i.task_id}`,
        title: i.title,
        priority: i.priority,
        category: i.category,
        file_area: i.file_area || 'Global / Domain Root',
        action: i.action,
        acceptance_criteria: `Resolve: ${i.acceptance_criteria || 'Fix verified in next crawl'}`
      }));
    }

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=developer_tasks_${req.params.auditId}.csv`);
      let csv = 'Task ID,Title,Priority,Category,File/Area,Action,Acceptance Criteria\n';
      const escapeCsv = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
      tasks.forEach(t => {
        csv += `${escapeCsv(t.task_id)},${escapeCsv(t.title)},${escapeCsv(t.priority)},${escapeCsv(t.category)},${escapeCsv(t.file_area)},${escapeCsv(t.action)},${escapeCsv(t.acceptance_criteria)}\n`;
      });
      return res.send(csv);
    }

    res.json({ success: true, tasks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
