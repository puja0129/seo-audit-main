/**
 * Admin Management Routes
 * All routes require administrator privileges.
 * 
 * GET  /api/admin/users             - List all users
 * GET  /api/admin/users/:id         - Single user detail
 * PUT  /api/admin/users/:id/lock    - Lock account
 * PUT  /api/admin/users/:id/unlock  - Unlock account
 * PUT  /api/admin/users/:id/reset-audit  - Reset audit usage
 * PUT  /api/admin/users/:id/reset-device - Reset device binding
 */

const express = require('express');
const router = express.Router();
const { requireAdmin, toSafeUser, resetUserAudit, resetUserDevice } = require('../services/authService');
const { getDB } = require('../database/init');
const { getSecurityLogs } = require('../services/securityLogger');

// All admin routes require admin role
router.use(requireAdmin);

// ─── GET /api/admin/users ────────────────────────────────────────────────────

router.get('/users', (req, res) => {
  try {
    const db = getDB();
    const users = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();

    const enriched = users.map(u => {
      // Get device info
      const device = db.prepare(
        'SELECT device_status, registered_at, last_seen_at, ip_address FROM user_devices WHERE user_id = ? AND device_status = ?'
      ).get(u.id, 'active');

      // Get audit count from audits table
      const auditCount = db.prepare('SELECT COUNT(*) as cnt FROM audits WHERE user_id = ?').get(u.id);

      return {
        ...toSafeUser(u),
        auditCompletedAt: u.audit_completed_at || null,
        lastLoginAt: u.last_login_at || null,
        device: device ? {
          status: device.device_status,
          registeredAt: device.registered_at,
          lastSeenAt: device.last_seen_at,
          ipAddress: device.ip_address
        } : null,
        totalAuditsRun: auditCount?.cnt || 0
      };
    });

    res.json({ success: true, users: enriched, total: enriched.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── GET /api/admin/users/:id ────────────────────────────────────────────────

router.get('/users/:id', (req, res) => {
  try {
    const db = getDB();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    const device = db.prepare(
      'SELECT * FROM user_devices WHERE user_id = ? AND device_status = ?'
    ).get(user.id, 'active');

    const audits = db.prepare(
      'SELECT id, url, status, overall_score, created_at FROM audits WHERE user_id = ? ORDER BY created_at DESC LIMIT 10'
    ).all(user.id);

    res.json({
      success: true,
      user: toSafeUser(user),
      auditCompletedAt: user.audit_completed_at || null,
      lastLoginAt: user.last_login_at || null,
      device: device ? {
        status: device.device_status,
        registeredAt: device.registered_at,
        lastSeenAt: device.last_seen_at,
        ipAddress: device.ip_address,
        userAgent: device.user_agent
      } : null,
      recentAudits: audits || []
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── PUT /api/admin/users/:id/lock ──────────────────────────────────────────

router.put('/users/:id/lock', (req, res) => {
  try {
    const db = getDB();
    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    db.prepare('UPDATE users SET account_status = ? WHERE id = ?').run('disabled', req.params.id);
    // Also invalidate all sessions
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.params.id);

    res.json({ success: true, message: 'Account locked and sessions invalidated' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── PUT /api/admin/users/:id/unlock ────────────────────────────────────────

router.put('/users/:id/unlock', (req, res) => {
  try {
    const db = getDB();
    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    db.prepare('UPDATE users SET account_status = ? WHERE id = ?').run('active', req.params.id);
    res.json({ success: true, message: 'Account unlocked successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── PUT /api/admin/users/:id/reset-audit ───────────────────────────────────

router.put('/users/:id/reset-audit', (req, res) => {
  try {
    const db = getDB();
    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    resetUserAudit(req.params.id);
    res.json({ success: true, message: 'Audit usage reset. User can now run 1 new audit.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── PUT /api/admin/users/:id/reset-device ──────────────────────────────────

router.put('/users/:id/reset-device', (req, res) => {
  try {
    const db = getDB();
    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    resetUserDevice(req.params.id);
    res.json({ success: true, message: 'Device binding cleared. User can re-register from any device.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── GET /api/admin/stats & /api/admin/overview ──────────────────────────────

router.get('/stats', (req, res) => {
  try {
    const db = getDB();
    const totalUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get()?.cnt || 0;
    const activeUsers = db.prepare('SELECT COUNT(*) as cnt FROM users WHERE account_status = ?').get('active')?.cnt || 0;
    const lockedAudits = db.prepare('SELECT COUNT(*) as cnt FROM users WHERE audit_status = ?').get('locked')?.cnt || 0;
    const availableAudits = db.prepare('SELECT COUNT(*) as cnt FROM users WHERE audit_status = ?').get('available')?.cnt || 0;
    const totalAudits = db.prepare('SELECT COUNT(*) as cnt FROM audits').get()?.cnt || 0;
    const devicesRegistered = db.prepare('SELECT COUNT(*) as cnt FROM user_devices WHERE device_status = ?').get('active')?.cnt || 0;

    res.json({
      success: true,
      stats: {
        totalUsers,
        activeUsers,
        disabledUsers: totalUsers - activeUsers,
        lockedAudits,
        availableAudits,
        totalAudits,
        devicesRegistered
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/overview', (req, res) => {
  try {
    const db = getDB();
    const totalUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get()?.cnt || 0;
    const activeUsers = db.prepare('SELECT COUNT(*) as cnt FROM users WHERE account_status = ?').get('active')?.cnt || 0;
    const totalAudits = db.prepare('SELECT COUNT(*) as cnt FROM audits').get()?.cnt || 0;
    const completedAudits = db.prepare("SELECT COUNT(*) as cnt FROM audits WHERE status = 'completed'").get()?.cnt || 0;
    const failedAudits = db.prepare("SELECT COUNT(*) as cnt FROM audits WHERE status = 'failed'").get()?.cnt || 0;
    const totalWebsites = db.prepare("SELECT COUNT(DISTINCT domain) as cnt FROM audits WHERE domain IS NOT NULL").get()?.cnt || 0;
    const totalReports = db.prepare('SELECT COUNT(*) as cnt FROM audit_reports').get()?.cnt || 0;

    const recentAudits = db.prepare(`
      SELECT a.id, a.url, a.domain, a.status, a.overall_score, a.created_at,
             u.username as user_username, u.email as user_email
      FROM audits a
      LEFT JOIN users u ON a.user_id = u.id
      ORDER BY a.created_at DESC LIMIT 5
    `).all();

    const recentUsers = db.prepare(`
      SELECT id, username, email, full_name, role, account_status, created_at
      FROM users
      ORDER BY created_at DESC LIMIT 5
    `).all();

    res.json({
      success: true,
      metrics: {
        totalUsers,
        activeUsers,
        disabledUsers: totalUsers - activeUsers,
        totalAudits,
        completedAudits,
        failedAudits,
        totalWebsites,
        totalReports
      },
      recentAudits,
      recentUsers
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── GET /api/admin/audits ───────────────────────────────────────────────────

router.get('/audits', (req, res) => {
  try {
    const db = getDB();
    const audits = db.prepare(`
      SELECT 
        a.id, a.url, a.domain, a.status, a.overall_score,
        a.pages_discovered, a.pages_analyzed, a.issues_found,
        a.created_at, a.finished_at, a.user_id,
        u.username as user_username, u.email as user_email, u.full_name as user_full_name
      FROM audits a
      LEFT JOIN users u ON a.user_id = u.id
      ORDER BY a.created_at DESC
    `).all();

    res.json({ success: true, audits, total: audits.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── GET /api/admin/reports ──────────────────────────────────────────────────

router.get('/reports', (req, res) => {
  try {
    const db = getDB();
    const reports = db.prepare(`
      SELECT 
        r.id, r.audit_id, r.filename, r.format, r.created_at,
        a.url as audit_url, a.domain as audit_domain, a.overall_score,
        u.username as user_username, u.email as user_email
      FROM audit_reports r
      LEFT JOIN audits a ON r.audit_id = a.id
      LEFT JOIN users u ON r.user_id = u.id
      ORDER BY r.created_at DESC
    `).all();

    res.json({ success: true, reports, total: reports.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── DELETE /api/admin/users/:id ─────────────────────────────────────────────

router.delete('/users/:id', (req, res) => {
  try {
    const db = getDB();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });
    if (user.role === 'admin' || (user.username && user.username.toUpperCase() === 'PUJA')) {
      return res.status(403).json({ success: false, error: 'Cannot delete primary Administrator account' });
    }

    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM user_devices WHERE user_id = ?').run(user.id);
    db.prepare('UPDATE audits SET user_id = NULL WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);

    res.json({ success: true, message: `User ${user.username || user.email} deleted successfully` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── DELETE /api/admin/audits/:id ───────────────────────────────────────────

router.delete('/audits/:id', (req, res) => {
  try {
    const auditRouter = require('./audit');
    const deleteFn = auditRouter.deleteAuditCascade;
    if (typeof deleteFn === 'function') {
      const result = deleteFn(req.params.id, req.user.id, 'admin');
      if (!result.success) return res.status(result.status || 500).json({ success: false, error: result.error });
      return res.json({ success: true, message: result.message });
    }
    const db = getDB();
    db.prepare('DELETE FROM audits WHERE id = ?').run(req.params.id);
    res.json({ success: true, message: 'Audit deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── POST /api/admin/audits/bulk-delete ─────────────────────────────────────

router.post('/audits/bulk-delete', (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, error: 'Array of audit IDs is required' });
    }

    const auditRouter = require('./audit');
    const deleteFn = auditRouter.deleteAuditCascade;
    let deletedCount = 0;

    for (const id of ids) {
      if (typeof deleteFn === 'function') {
        const result = deleteFn(id, req.user.id, 'admin');
        if (result.success) deletedCount++;
      }
    }

    res.json({ success: true, message: `${deletedCount} audit(s) permanently deleted`, deletedCount });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── GET /api/admin/security-logs ───────────────────────────────────────────

router.get('/security-logs', (req, res) => {
  try {
    const limit = parseInt(req.query.limit || '50', 10);
    const event = req.query.event || null;
    const severity = req.query.severity || null;
    const logs = getSecurityLogs({ limit, event, severity });
    res.json({ success: true, count: logs.length, logs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
