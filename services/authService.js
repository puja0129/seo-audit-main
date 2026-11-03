/**
 * Authentication & Access Control Service
 *
 * Provides:
 * - Secure password hashing via PBKDF2 (Native Node.js crypto, zero dependencies)
 * - User registration (username, phone, email, password — all unique)
 * - Login with username OR email; device token generation and binding
 * - Session token lifecycle
 * - Authentication & Role-Based Access Control (RBAC) middleware
 * - Audit ownership & report protection verification
 * - Device registration/validation (one device per account)
 */

const crypto = require('crypto');
const { getDB } = require('../database/init');

const ITERATIONS = 100000;
const KEY_LEN = 64;
const DIGEST = 'sha512';
const SESSION_DURATION_DAYS = 30;
const DEVICE_TOKEN_BYTES = 48;

// ─── Password Utilities ──────────────────────────────────────────────────────

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, ITERATIONS, KEY_LEN, DIGEST).toString('hex');
}

function verifyPassword(password, hash, salt) {
  const checkHash = hashPassword(password, salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(checkHash, 'hex'));
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function generateDeviceToken() {
  return crypto.randomBytes(DEVICE_TOKEN_BYTES).toString('hex');
}

// ─── Validation Helpers ──────────────────────────────────────────────────────

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function isValidPhone(phone) {
  // Accept 7–15 digits, optional leading +, spaces, dashes
  return /^\+?[\d\s\-().]{7,20}$/.test(String(phone || '').trim());
}

function normalizePhone(phone) {
  // Strip all non-digit characters and match significant local digits (last 10 digits)
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

function sanitizeUsername(username) {
  return String(username || '').trim().toLowerCase();
}

// ─── User Safe Object ────────────────────────────────────────────────────────

function toSafeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username || null,
    email: user.email,
    phone: user.phone || null,
    fullName: user.full_name || user.fullName || user.email.split('@')[0],
    role: user.role || 'user',
    auditStatus: user.audit_status || 'available',
    auditUsed: typeof user.audit_used === 'number' ? user.audit_used : parseInt(user.audit_used || 0, 10),
    auditLimit: typeof user.audit_limit === 'number' ? user.audit_limit : parseInt(user.audit_limit || 1, 10),
    accountStatus: user.account_status || 'active',
    createdAt: user.created_at
  };
}

// ─── Registration ────────────────────────────────────────────────────────────

/**
 * Register a new user account.
 * Requires: username, phone, email, password (8+ chars), confirmPassword
 */
function registerUser({ username, phone, email, password, confirmPassword, fullName, role = 'user' }) {
  // --- Field presence ---
  if (!username || !String(username).trim()) throw new Error('Username is required');
  if (!phone || !String(phone).trim()) throw new Error('Phone number is required');
  if (!email || !String(email).trim()) throw new Error('Email address is required');
  if (!password) throw new Error('Password is required');

  const normalizedUsername = sanitizeUsername(username);
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = normalizePhone(phone);

  // --- Format validation ---
  if (normalizedUsername.length < 3) throw new Error('Username must be at least 3 characters');
  if (normalizedUsername.length > 30) throw new Error('Username must be 30 characters or less');
  if (!/^[a-z0-9_.-]+$/.test(normalizedUsername)) throw new Error('Username may only contain letters, numbers, dots, dashes, and underscores');
  if (!isValidEmail(normalizedEmail)) throw new Error('Please enter a valid email address');
  if (!isValidPhone(phone)) throw new Error('Please enter a valid phone number (7–15 digits)');
  if (normalizedPhone.length < 7) throw new Error('Phone number must have at least 7 digits');
  if (password.length < 8) throw new Error('Password must be at least 8 characters long');
  if (confirmPassword !== undefined && password !== confirmPassword) throw new Error('Passwords do not match');

  const db = getDB();

  // --- Uniqueness checks ---
  const existingEmail = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(normalizedEmail);
  if (existingEmail) throw new Error('An account with this email address already exists');

  const existingUsername = db.prepare('SELECT id FROM users WHERE LOWER(username) = ?').get(normalizedUsername);
  if (existingUsername) throw new Error('This username is already taken. Please choose another');

  const allUsers = db.prepare('SELECT id, phone FROM users').all();
  const phoneExists = allUsers.some(u => u.phone && normalizePhone(u.phone) === normalizedPhone);
  if (phoneExists) throw new Error('An account with this phone number already exists');

  // --- Create user ---
  const userId = crypto.randomUUID();
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);

  // Normal users registering can never become admin
  const userRole = 'user';

  const now = new Date().toISOString();
  db.prepare(`INSERT INTO users (id, username, phone, email, password_hash, salt, full_name, role,
    audit_limit, audit_used, audit_status, account_status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    userId,
    normalizedUsername,
    normalizedPhone,
    normalizedEmail,
    passwordHash,
    salt,
    fullName ? fullName.trim() : normalizedEmail.split('@')[0],
    userRole,
    1,          // audit_limit
    0,          // audit_used
    'available',
    'active',
    now
  );

  // Create session
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`INSERT INTO sessions (id, user_id, token, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)`).run(
    crypto.randomUUID(), userId, token, expiresAt, now
  );

  const createdUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return { user: toSafeUser(createdUser), token };
}

// ─── Login ───────────────────────────────────────────────────────────────────

/**
 * Login with username OR email + password.
 * Returns user + session token.
 * Device registration is handled separately in the route.
 */
function loginUser({ usernameOrEmail, password }) {
  if (!usernameOrEmail || !password) {
    throw new Error('Username/email and password are required');
  }

  const db = getDB();
  const normalized = usernameOrEmail.trim().toLowerCase();

  // Try email first, then username (case-insensitive)
  let user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(normalized);
  if (!user) {
    user = db.prepare('SELECT * FROM users WHERE LOWER(username) = ?').get(normalized);
  }

  if (!user || !user.password_hash || !user.salt) {
    throw new Error('Invalid credentials. Please check your username/email and password');
  }

  const isValid = verifyPassword(password, user.password_hash, user.salt);
  if (!isValid) {
    try {
      const { logSecurityEvent } = require('./securityLogger');
      logSecurityEvent({
        event: 'AUTH_LOGIN_FAILED',
        details: { identifier: normalized },
        severity: 'WARN'
      });
    } catch {}
    throw new Error('Invalid credentials. Please check your username/email and password');
  }

  // Check account status
  if (user.account_status && user.account_status === 'disabled') {
    throw new Error('This account has been disabled. Please contact support');
  }

  // Create new session
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const now = new Date().toISOString();

  db.prepare(`INSERT INTO sessions (id, user_id, token, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)`).run(
    crypto.randomUUID(), user.id, token, expiresAt, now
  );

  // Update last_login_at
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, user.id);

  try {
    const { logSecurityEvent } = require('./securityLogger');
    logSecurityEvent({
      event: 'AUTH_LOGIN_SUCCESS',
      userId: user.id,
      severity: 'INFO'
    });
  } catch {}

  return { user: toSafeUser(user), token };
}

// ─── Device Management ───────────────────────────────────────────────────────

/**
 * Register or validate device for a user.
 * On first login: creates device record and returns a new device token.
 * On subsequent logins: validates the incoming device token against stored record.
 * Administrators are permitted multi-device access for management & testing.
 *
 * @param {string} userId
 * @param {string|null} incomingDeviceToken  - from HttpOnly cookie on subsequent logins
 * @param {object} reqInfo - { ip, userAgent }
 * @returns {{ deviceToken: string, isNewDevice: boolean, blocked: boolean }}
 */
function registerOrValidateDevice(userId, incomingDeviceToken, reqInfo = {}) {
  const db = getDB();
  const now = new Date().toISOString();

  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(userId);
  const isAdmin = user && user.role === 'admin';

  // Check if this user already has an active registered device
  const existingDevices = db.prepare('SELECT * FROM user_devices WHERE user_id = ?').all(userId);
  const activeDevice = existingDevices.find(d => d.device_status === 'active');

  // Administrator bypass: allow seamless login & testing from different devices/browsers
  if (isAdmin) {
    const deviceToken = incomingDeviceToken || activeDevice?.device_token || generateDeviceToken();
    if (activeDevice) {
      db.prepare('UPDATE user_devices SET device_token = ?, last_seen_at = ?, ip_address = ? WHERE id = ?')
        .run(deviceToken, now, reqInfo.ip || null, activeDevice.id);
    } else {
      db.prepare(`INSERT INTO user_devices (id, user_id, device_token, ip_address, user_agent, registered_at, last_seen_at, device_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
        crypto.randomUUID(),
        userId,
        deviceToken,
        reqInfo.ip || null,
        reqInfo.userAgent || null,
        now,
        now,
        'active'
      );
    }
    return { deviceToken, isNewDevice: !activeDevice, blocked: false };
  }

  if (!activeDevice) {
    // First login for normal user — register this device
    const deviceToken = generateDeviceToken();
    db.prepare(`INSERT INTO user_devices (id, user_id, device_token, ip_address, user_agent, registered_at, last_seen_at, device_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      crypto.randomUUID(),
      userId,
      deviceToken,
      reqInfo.ip || null,
      reqInfo.userAgent || null,
      now,
      now,
      'active'
    );
    return { deviceToken, isNewDevice: true, blocked: false };
  }

  // Normal user: device already registered — validate incoming token
  if (!incomingDeviceToken || incomingDeviceToken !== activeDevice.device_token) {
    // Different device or cookie cleared — BLOCK
    return { deviceToken: null, isNewDevice: false, blocked: true };
  }

  // Valid device — update last seen
  db.prepare('UPDATE user_devices SET last_seen_at = ? WHERE id = ?').run(now, activeDevice.id);
  return { deviceToken: activeDevice.device_token, isNewDevice: false, blocked: false };
}

/**
 * Validate device token for audit enforcement.
 * Called on every audit attempt.
 * Administrators bypass device restriction for unrestricted platform testing.
 */
function validateDeviceForAudit(userId, incomingDeviceToken) {
  const db = getDB();
  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(userId);
  if (user && user.role === 'admin') {
    return true; // Admin bypasses device check
  }

  if (!incomingDeviceToken) return false;
  const activeDevice = db.prepare(
    'SELECT device_token FROM user_devices WHERE user_id = ? AND device_status = ?'
  ).get(userId, 'active');
  if (!activeDevice) return false;

  // Timing-safe comparison
  try {
    const a = Buffer.from(String(activeDevice.device_token).padEnd(100), 'utf8');
    const b = Buffer.from(String(incomingDeviceToken).padEnd(100), 'utf8');
    if (a.length !== b.length) return activeDevice.device_token === incomingDeviceToken;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return activeDevice.device_token === incomingDeviceToken;
  }
}

/**
 * Admin: Reset device — deletes all device records for a user so they can re-register.
 */
function resetUserDevice(userId) {
  const db = getDB();
  db.prepare('DELETE FROM user_devices WHERE user_id = ?').run(userId);
  if (db.forceSave) db.forceSave();
}

// ─── Audit Lock Management ───────────────────────────────────────────────────

// In-memory lock set: user IDs currently running an audit (race condition guard)
const auditInProgress = new Set();

/**
 * Attempt to claim the audit slot for a user.
 * - Regular users: strictly limited to 1 audit; atomic increment and lockout.
 * - Administrators: UNLIMITED AUDITS; never locked or blocked.
 *
 * Returns { success, reason } where reason is one of:
 *   'ok' | 'alreadyUsed' | 'locked' | 'inProgress' | 'error'
 */
function claimAuditSlot(userId) {
  const db = getDB();
  const user = db.prepare('SELECT audit_used, audit_limit, audit_status, account_status, role FROM users WHERE id = ?').get(userId);
  if (!user) return { success: false, reason: 'error' };
  if (user.account_status === 'disabled') return { success: false, reason: 'disabled' };

  // ADMINISTRATOR: UNLIMITED AUDITS & UNRESTRICTED PARALLEL TESTING
  if (user.role === 'admin') {
    db.prepare('UPDATE users SET audit_used = audit_used + 1, audit_status = ? WHERE id = ?').run('available', userId);
    if (db.forceSave) db.forceSave();
    return { success: true, reason: 'ok' };
  }

  // Normal user race condition guard: prevent simultaneous requests
  if (auditInProgress.has(userId)) {
    return { success: false, reason: 'inProgress' };
  }

  // NORMAL USER: 1-audit limit check
  if (user.audit_status === 'locked') return { success: false, reason: 'alreadyUsed' };

  const auditUsed = parseInt(user.audit_used || 0, 10);
  const auditLimit = parseInt(user.audit_limit || 1, 10);

  if (auditUsed >= auditLimit) {
    return { success: false, reason: 'alreadyUsed' };
  }

  // Mark in-progress (race guard)
  auditInProgress.add(userId);

  // Atomic increment: only succeeds if audit_used < audit_limit at the time of update
  const result = db.prepare(
    'UPDATE users SET audit_used = audit_used + 1 WHERE id = ? AND audit_used < audit_limit'
  ).run(userId);

  if (!result || result.changes === 0) {
    // Another concurrent request won the race
    auditInProgress.delete(userId);
    return { success: false, reason: 'alreadyUsed' };
  }

  if (db.forceSave) db.forceSave();
  // Successfully claimed slot — caller must call releaseAuditLock(userId) when done/failed
  return { success: true, reason: 'ok' };
}

/**
 * Release the in-progress lock (does NOT undo the DB increment).
 * Call this after audit finishes (success or fail).
 */
function releaseAuditLock(userId) {
  auditInProgress.delete(userId);
}

/**
 * Permanently lock the user's audit after completion.
 * Administrators are NEVER locked and remain 'available' for unlimited runs.
 */
function lockUserAudit(userId) {
  const db = getDB();
  const now = new Date().toISOString();
  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(userId);

  if (user && user.role === 'admin') {
    // ADMIN NEVER LOCKED: keep audit_status available for unlimited audits
    db.prepare('UPDATE users SET audit_status = ?, audit_completed_at = ? WHERE id = ?').run(
      'available', now, userId
    );
    if (db.forceSave) db.forceSave();
    releaseAuditLock(userId);
    return;
  }

  // Normal user: lock permanently
  db.prepare('UPDATE users SET audit_status = ?, audit_completed_at = ? WHERE id = ?').run(
    'locked', now, userId
  );
  if (db.forceSave) db.forceSave();
  releaseAuditLock(userId);
}

/**
 * Admin: Reset a user's audit usage.
 */
function resetUserAudit(userId) {
  const db = getDB();
  db.prepare('UPDATE users SET audit_used = ?, audit_status = ?, audit_completed_at = ? WHERE id = ?').run(
    0, 'available', null, userId
  );
  if (db.forceSave) db.forceSave();
}

// ─── Session & Auth Middleware ───────────────────────────────────────────────

function getUserByToken(token) {
  if (!token) return null;
  const db = getDB();
  const session = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!session) return null;

  if (new Date(session.expires_at) < new Date()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id);
  if (!user) return null;

  return toSafeUser(user);
}

/**
 * Express Middleware: Extracts Bearer token or Query token into req.user
 */
function authMiddleware(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.query && req.query.token) {
      token = req.query.token;
    } else if (req.cookies && req.cookies.seo_auth_session) {
      token = req.cookies.seo_auth_session;
    }

    if (token) {
      const user = getUserByToken(token);
      if (user) {
        req.user = user;
        req.token = token;
      }
    }
  } catch (e) {
    console.warn('Auth middleware warning:', e.message);
  }
  next();
}

/**
 * Express Middleware: Requires authenticated session
 */
function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      requireAuth: true,
      error: 'Authentication required. Please sign in or register to access this resource.'
    });
  }
  next();
}

/**
 * Express Middleware: Requires administrator privileges
 */
function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      requireAuth: true,
      error: 'Authentication required.'
    });
  }
  if (req.user.role !== 'admin') {
    try {
      const { logSecurityEvent } = require('./securityLogger');
      logSecurityEvent({
        event: 'ACCESS_DENIED_ADMIN',
        userId: req.user.id,
        ip: req.ip,
        details: { path: req.originalUrl, role: req.user.role },
        severity: 'HIGH'
      });
    } catch {}
    return res.status(403).json({
      success: false,
      error: 'Access denied. Administrator privileges required.'
    });
  }
  next();
}

module.exports = {
  registerUser,
  loginUser,
  getUserByToken,
  registerOrValidateDevice,
  validateDeviceForAudit,
  resetUserDevice,
  claimAuditSlot,
  releaseAuditLock,
  lockUserAudit,
  resetUserAudit,
  toSafeUser,
  authMiddleware,
  requireAuth,
  requireAdmin
};
