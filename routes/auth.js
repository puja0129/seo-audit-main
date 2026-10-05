const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  requireAuth,
  requireAdmin,
  registerOrValidateDevice,
  toSafeUser,
  resetUserAudit,
  resetUserDevice
} = require('../services/authService');
const { getDB } = require('../database/init');

// ─── Cookie Config ───────────────────────────────────────────────────────────

const DEVICE_COOKIE_NAME = 'seo_device_token';
const SESSION_COOKIE_NAME = 'seo_auth_session';
const COOKIE_OPTIONS = {
  httpOnly: true,              // Cannot be read by JavaScript
  sameSite: 'Strict',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 365 * 24 * 60 * 60 * 1000 // 1 year
};

// ─── POST /api/auth/register ─────────────────────────────────────────────────

router.post('/register', (req, res) => {
  try {
    const { username, phone, email, password, confirmPassword, fullName } = req.body;

    // Server-side validation
    if (!username || !String(username).trim()) {
      return res.status(400).json({ success: false, error: 'Username is required' });
    }
    if (!phone || !String(phone).trim()) {
      return res.status(400).json({ success: false, error: 'Phone number is required' });
    }
    if (!email || !String(email).trim()) {
      return res.status(400).json({ success: false, error: 'Email address is required' });
    }
    if (!password) {
      return res.status(400).json({ success: false, error: 'Password is required' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, error: 'Passwords do not match' });
    }

    const result = registerUser({ username, phone, email, password, confirmPassword, fullName });

    // Register device immediately on registration (counts as first login)
    const reqInfo = {
      ip: req.ip || req.connection?.remoteAddress || null,
      userAgent: req.headers['user-agent'] || null
    };
    const deviceResult = registerOrValidateDevice(result.user.id, null, reqInfo);

    // Set HttpOnly device cookie
    if (deviceResult.deviceToken) {
      res.cookie(DEVICE_COOKIE_NAME, deviceResult.deviceToken, COOKIE_OPTIONS);
    }
    // Set HttpOnly session cookie
    if (result.token) {
      res.cookie(SESSION_COOKIE_NAME, result.token, COOKIE_OPTIONS);
    }

    const db = getDB();
    if (db.forceSave) db.forceSave();

    res.json({
      success: true,
      message: 'Account created successfully',
      user: result.user,
      token: result.token
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ─── POST /api/auth/login ────────────────────────────────────────────────────

router.post('/login', (req, res) => {
  try {
    // Accept usernameOrEmail, email, username, or identifier for backward compatibility
    const usernameOrEmail = req.body.usernameOrEmail || req.body.email || req.body.username || req.body.identifier || '';
    const { password } = req.body;

    if (!usernameOrEmail || !password) {
      return res.status(400).json({ success: false, error: 'Username/email and password are required' });
    }

    const result = loginUser({ usernameOrEmail, password });

    // Device token from HttpOnly cookie (present on 2nd+ logins from same browser)
    const incomingDeviceToken = req.cookies?.[DEVICE_COOKIE_NAME] || null;
    const reqInfo = {
      ip: req.ip || req.connection?.remoteAddress || null,
      userAgent: req.headers['user-agent'] || null
    };

    const deviceResult = registerOrValidateDevice(result.user.id, incomingDeviceToken, reqInfo);

    if (deviceResult.blocked) {
      // Delete the session we just created — deny access
      const db = getDB();
      db.prepare('DELETE FROM sessions WHERE token = ?').run(result.token);

      return res.status(403).json({
        success: false,
        deviceBlocked: true,
        error: 'This account is already linked to another device. For security reasons, the SEO Audit Tool cannot be accessed from this device.'
      });
    }

    // Set/refresh HttpOnly device cookie
    if (deviceResult.deviceToken) {
      res.cookie(DEVICE_COOKIE_NAME, deviceResult.deviceToken, COOKIE_OPTIONS);
    }
    // Set HttpOnly session cookie
    if (result.token) {
      res.cookie(SESSION_COOKIE_NAME, result.token, COOKIE_OPTIONS);
    }

    const db = getDB();
    if (db.forceSave) db.forceSave();

    res.json({
      success: true,
      message: 'Signed in successfully',
      user: result.user,
      token: result.token,
      isNewDevice: deviceResult.isNewDevice
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ─── GET /api/auth/me ────────────────────────────────────────────────────────

router.get('/me', (req, res) => {
  if (req.user) {
    // Re-fetch fresh data from DB (don't rely on cached token data)
    try {
      const db = getDB();
      const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
      const safeUser = freshUser ? toSafeUser(freshUser) : req.user;

      // Check device status
      let deviceStatus = 'unregistered';
      const deviceRecord = db.prepare('SELECT device_status, registered_at FROM user_devices WHERE user_id = ? AND device_status = ?').get(req.user.id, 'active');
      if (deviceRecord) {
        const incomingDeviceToken = req.cookies?.[DEVICE_COOKIE_NAME] || null;
        if (incomingDeviceToken && deviceRecord) {
          deviceStatus = 'authorized';
        } else {
          deviceStatus = 'unauthorized';
        }
      }

      res.json({
        success: true,
        authenticated: true,
        user: safeUser,
        deviceStatus
      });
    } catch (err) {
      res.json({ success: true, authenticated: true, user: req.user, deviceStatus: 'unknown' });
    }
  } else {
    res.json({
      success: true,
      authenticated: false,
      user: null,
      deviceStatus: null
    });
  }
});

// ─── GET /api/auth/audit-status ─────────────────────────────────────────────

router.get('/audit-status', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const user = db.prepare('SELECT audit_used, audit_limit, audit_status, audit_completed_at FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    const incomingDeviceToken = req.cookies?.[DEVICE_COOKIE_NAME] || null;
    const deviceRecord = db.prepare('SELECT device_status FROM user_devices WHERE user_id = ? AND device_status = ?').get(req.user.id, 'active');

    let deviceStatus = 'unregistered';
    if (deviceRecord) {
      deviceStatus = incomingDeviceToken ? 'authorized' : 'unauthorized';
    }

    res.json({
      success: true,
      auditStatus: user.audit_status || 'available',
      auditUsed: parseInt(user.audit_used || 0, 10),
      auditLimit: parseInt(user.audit_limit || 1, 10),
      auditCompletedAt: user.audit_completed_at || null,
      deviceStatus
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── POST /api/auth/logout ───────────────────────────────────────────────────

router.post('/logout', (req, res) => {
  try {
    if (req.token) {
      const db = getDB();
      db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
    }
    // Clear session and device cookies on logout
    res.clearCookie(DEVICE_COOKIE_NAME, { httpOnly: true, sameSite: 'Strict' });
    res.clearCookie(SESSION_COOKIE_NAME, { httpOnly: true, sameSite: 'Strict' });
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
