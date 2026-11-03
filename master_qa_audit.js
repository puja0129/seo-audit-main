require('dotenv').config();
const http = require('http');
const https = require('https');
const axiosLib = require('axios');
const crypto = require('crypto');
const { getDB, initDatabase } = require('./database/init');

const BASE_URL = 'http://127.0.0.1:3000';
const axios = axiosLib.create({
  timeout: 30000,
  httpAgent: new http.Agent({ keepAlive: true, maxSockets: 50 }),
  httpsAgent: new https.Agent({ keepAlive: true, maxSockets: 50 })
});

async function runMasterQA() {
  console.log('========================================================================');
  console.log('      SEO AUDIT TOOL — MASTER QA & TECHNICAL VERIFICATION SUITE       ');
  console.log('========================================================================\n');

  initDatabase();
  const db = getDB();

  const results = {
    total: 0,
    passed: 0,
    failed: 0,
    blocked: 0,
    modules: {}
  };

  function record(module, testName, passed, details = '', severity = 'Normal') {
    results.total++;
    if (!results.modules[module]) {
      results.modules[module] = { passed: 0, failed: 0, tests: [] };
    }
    if (passed) {
      results.passed++;
      results.modules[module].passed++;
      results.modules[module].tests.push({ testName, passed: true, details });
      console.log(`  [PASS] [${module}] ${testName} ${details ? '-> ' + details : ''}`);
    } else {
      results.failed++;
      results.modules[module].failed++;
      results.modules[module].tests.push({ testName, passed: false, details, severity });
      console.error(`  [FAIL] [${module}] ${testName} -> ${details} (Severity: ${severity})`);
    }
  }

  const timestamp = Date.now();

  // ============================================================================
  // MODULE 1: USER REGISTRATION & AUTHENTICATION VALIDATION (PART 1 & PART 11)
  // ============================================================================
  console.log('\n--- MODULE 1: USER REGISTRATION VALIDATION & SECURITY ---');

  // Test 1.1: Empty username
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: '',
      phone: '9876543210',
      email: `test_reg_${timestamp}@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    record('Registration', 'Empty Username Rejection', res.status === 400 && /username/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'Empty Username Rejection', false, e.message, 'High');
  }

  // Test 1.2: Empty phone
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `user_np_${timestamp}`,
      phone: '',
      email: `test_np_${timestamp}@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    record('Registration', 'Empty Phone Rejection', res.status === 400 && /phone/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'Empty Phone Rejection', false, e.message, 'High');
  }

  // Test 1.3: Empty email
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `user_ne_${timestamp}`,
      phone: '9876543211',
      email: '',
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    record('Registration', 'Empty Email Rejection', res.status === 400 && /email/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'Empty Email Rejection', false, e.message, 'High');
  }

  // Test 1.4: Invalid email format
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `user_ie_${timestamp}`,
      phone: '9876543212',
      email: 'notanemail.com',
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    record('Registration', 'Invalid Email Format Rejection', res.status === 400 && /valid email/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'Invalid Email Format Rejection', false, e.message, 'High');
  }

  // Test 1.5: Invalid phone number (< 7 digits)
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `user_ip_${timestamp}`,
      phone: '12345',
      email: `test_ip_${timestamp}@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    record('Registration', 'Invalid Phone Length Rejection', res.status === 400 && /phone/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'Invalid Phone Length Rejection', false, e.message, 'High');
  }

  // Test 1.6: Password mismatch
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `user_pm_${timestamp}`,
      phone: '9876543213',
      email: `test_pm_${timestamp}@example.com`,
      password: 'Password123!',
      confirmPassword: 'DifferentPassword123!'
    }, { validateStatus: () => true });
    record('Registration', 'Password Mismatch Rejection', res.status === 400 && /passwords do not match/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'Password Mismatch Rejection', false, e.message, 'High');
  }

  // Test 1.7: Weak password (< 8 chars)
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `user_wp_${timestamp}`,
      phone: '9876543214',
      email: `test_wp_${timestamp}@example.com`,
      password: '123',
      confirmPassword: '123'
    }, { validateStatus: () => true });
    record('Registration', 'Short Password Rejection (<8 chars)', res.status === 400 && /at least 8/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'Short Password Rejection (<8 chars)', false, e.message, 'High');
  }

  // Test 1.8: XSS in Username
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: '<script>alert(1)</script>',
      phone: '9876543215',
      email: `test_xss_${timestamp}@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    record('Registration', 'XSS in Username Blocked', res.status === 400 && /letters, numbers/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'XSS in Username Blocked', false, e.message, 'Critical');
  }

  // Test 1.9: SQL Injection attempt in Username
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: "admin' OR '1'='1",
      phone: '9876543216',
      email: `test_sqli_${timestamp}@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    record('Registration', 'SQL Injection in Username Blocked', res.status === 400);
  } catch (e) {
    record('Registration', 'SQL Injection in Username Blocked', false, e.message, 'Critical');
  }

  // Test 1.10: Valid User Registration
  let normalUser1Token = null;
  let normalUser1Id = null;
  let normalUser1Cookie = null;
  const user1Username = `valid_u1_${timestamp}`;
  const user1Email = `user1_${timestamp}@example.com`;
  const user1Phone = '98765' + Math.floor(10000 + Math.random() * 90000);
  const user1Pass = 'StrongPass123!';

  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: user1Username,
      phone: user1Phone,
      email: user1Email,
      password: user1Pass,
      confirmPassword: user1Pass,
      fullName: 'Manual QA Tester 1'
    }, { validateStatus: () => true });

    const passed = res.status === 200 && res.data.success && res.data.token && res.data.user.role === 'user';
    if (passed) {
      normalUser1Token = res.data.token;
      normalUser1Id = res.data.user.id;
      normalUser1Cookie = res.headers['set-cookie'];
    }
    record('Registration', 'Valid User Registration & Initial State', passed, `User ID: ${normalUser1Id}`);
  } catch (e) {
    record('Registration', 'Valid User Registration & Initial State', false, e.message, 'Critical');
  }

  // Test 1.11: Duplicate Username Rejection
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: user1Username.toUpperCase(), // Test case insensitivity
      phone: '98765' + Math.floor(10000 + Math.random() * 90000),
      email: `diff_${timestamp}@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    record('Registration', 'Duplicate Username Rejection (Case-Insensitive)', res.status === 400 && /already taken/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'Duplicate Username Rejection', false, e.message, 'High');
  }

  // Test 1.12: Duplicate Email Rejection
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `diff_u_${timestamp}`,
      phone: '98765' + Math.floor(10000 + Math.random() * 90000),
      email: user1Email.toUpperCase(), // Test case insensitivity
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    record('Registration', 'Duplicate Email Rejection (Case-Insensitive)', res.status === 400 && /already exists/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'Duplicate Email Rejection', false, e.message, 'High');
  }

  // Test 1.13: Duplicate Phone Rejection
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `diff_u2_${timestamp}`,
      phone: `+91 ${user1Phone}`, // Test formatted phone match
      email: `diff2_${timestamp}@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    record('Registration', 'Duplicate Phone Rejection (Formatted/Normalized)', res.status === 400 && /phone number already exists/i.test(res.data.error || ''));
  } catch (e) {
    record('Registration', 'Duplicate Phone Rejection', false, e.message, 'High');
  }

  // ============================================================================
  // MODULE 2: LOGIN & AUTHENTICATION ENFORCEMENT (PART 2 & PART 11)
  // ============================================================================
  console.log('\n--- MODULE 2: LOGIN & ACCESS CONTROL ---');

  // Test 2.1: Login with wrong password
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: user1Username,
      password: 'WrongPassword!'
    }, { validateStatus: () => true });
    record('Authentication', 'Login with Wrong Password Rejected', res.status === 400 && /invalid credentials/i.test(res.data.error || ''));
  } catch (e) {
    record('Authentication', 'Login with Wrong Password Rejected', false, e.message, 'High');
  }

  // Test 2.2: Login with username (Case-insensitive)
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: user1Username.toUpperCase(),
      password: user1Pass
    }, {
      headers: normalUser1Cookie ? { Cookie: normalUser1Cookie.join('; ') } : {},
      validateStatus: () => true
    });
    record('Authentication', 'Login with Username (Case-Insensitive)', res.status === 200 && res.data.success && res.data.user.id === normalUser1Id);
  } catch (e) {
    record('Authentication', 'Login with Username', false, e.message, 'High');
  }

  // Test 2.3: Login with email
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: user1Email,
      password: user1Pass
    }, {
      headers: normalUser1Cookie ? { Cookie: normalUser1Cookie.join('; ') } : {},
      validateStatus: () => true
    });
    record('Authentication', 'Login with Email Address', res.status === 200 && res.data.success && res.data.user.email === user1Email);
  } catch (e) {
    record('Authentication', 'Login with Email Address', false, e.message, 'High');
  }

  // Test 2.4: Unauthenticated POST /api/audits blocked
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, { url: 'https://example.com' }, { validateStatus: () => true });
    record('Authentication', 'Unauthenticated Audit Blocked (401)', res.status === 401 && res.data.requireAuth);
  } catch (e) {
    record('Authentication', 'Unauthenticated Audit Blocked', false, e.message, 'Critical');
  }

  // Test 2.5: Unauthenticated GET /api/audits blocked
  try {
    const res = await axios.get(`${BASE_URL}/api/audits`, { validateStatus: () => true });
    record('Authentication', 'Unauthenticated Audit List Blocked (401)', res.status === 401);
  } catch (e) {
    record('Authentication', 'Unauthenticated Audit List Blocked', false, e.message, 'Critical');
  }

  // Test 2.6: Unauthenticated Admin Endpoint blocked
  try {
    const res = await axios.get(`${BASE_URL}/api/admin/users`, { validateStatus: () => true });
    record('Authentication', 'Unauthenticated Admin Access Blocked (401)', res.status === 401);
  } catch (e) {
    record('Authentication', 'Unauthenticated Admin Access Blocked', false, e.message, 'Critical');
  }

  // ============================================================================
  // MODULE 3: ONE-TIME AUDIT RESTRICTION (PART 3, 12, 13)
  // ============================================================================
  console.log('\n--- MODULE 3: ONE-TIME AUDIT RESTRICTION FOR NORMAL USERS ---');

  // Verify initial database state
  if (db.load) db.load();
  const dbUserBefore = db.prepare('SELECT audit_used, audit_limit, audit_status FROM users WHERE id = ?').get(normalUser1Id);
  record('OneTimeAudit', 'Initial User DB State: 0 used, available',
    dbUserBefore && dbUserBefore.audit_used === 0 && dbUserBefore.audit_status === 'available');

  // Test 3.1: Audit #1 Passes
  let audit1Id = null;
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com',
      max_pages: 1
    }, {
      headers: {
        Authorization: `Bearer ${normalUser1Token}`,
        Cookie: normalUser1Cookie ? normalUser1Cookie.join('; ') : ''
      },
      validateStatus: () => true
    });

    const passed = res.status === 200 && res.data.success && res.data.auditId;
    if (passed) audit1Id = res.data.auditId;
    record('OneTimeAudit', 'Normal User Audit #1 Allowed (200 OK)', passed, `Audit ID: ${audit1Id}`);
  } catch (e) {
    record('OneTimeAudit', 'Normal User Audit #1 Allowed', false, e.message, 'Critical');
  }

  // Wait for audit crawl & AI to finish and trigger lockUserAudit
  console.log('  ...waiting for background crawl & lock execution (polling up to 20s)...');
  for (let i = 0; i < 20; i++) {
    db.reload();
    const u = db.prepare('SELECT audit_used, audit_status FROM users WHERE id = ?').get(normalUser1Id);
    if (u && u.audit_status === 'locked') break;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  // Verify DB state after audit #1
  db.reload();
  const dbUserAfter = db.prepare('SELECT audit_used, audit_limit, audit_status FROM users WHERE id = ?').get(normalUser1Id);
  record('OneTimeAudit', 'Post-Audit DB State: audit_used=1, audit_status=locked',
    dbUserAfter && dbUserAfter.audit_used === 1 && dbUserAfter.audit_status === 'locked');

  // Test 3.2: Audit #2 on SAME URL -> MUST FAIL (403)
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com',
      max_pages: 1
    }, {
      headers: {
        Authorization: `Bearer ${normalUser1Token}`,
        Cookie: normalUser1Cookie ? normalUser1Cookie.join('; ') : ''
      },
      validateStatus: () => true
    });
    record('OneTimeAudit', 'Audit #2 on Same URL BLOCKED (403)', res.status === 403 && res.data.auditLocked);
  } catch (e) {
    record('OneTimeAudit', 'Audit #2 on Same URL BLOCKED', false, e.message, 'Critical');
  }

  // Test 3.3: Audit #2 on DIFFERENT URL -> MUST FAIL (403)
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.org',
      max_pages: 1
    }, {
      headers: {
        Authorization: `Bearer ${normalUser1Token}`,
        Cookie: normalUser1Cookie ? normalUser1Cookie.join('; ') : ''
      },
      validateStatus: () => true
    });
    record('OneTimeAudit', 'Audit #2 on Different URL BLOCKED (403)', res.status === 403 && res.data.auditLocked);
  } catch (e) {
    record('OneTimeAudit', 'Audit #2 on Different URL BLOCKED', false, e.message, 'Critical');
  }

  // Test 3.4: Audit #2 on http / www / trailing slash variations -> ALL BLOCKED
  const urlVariations = [
    'http://example.com',
    'https://www.example.com',
    'https://example.com/',
    'http://example.com/about'
  ];
  let allBlocked = true;
  for (const vUrl of urlVariations) {
    try {
      const res = await axios.post(`${BASE_URL}/api/audits`, { url: vUrl }, {
        headers: {
          Authorization: `Bearer ${normalUser1Token}`,
          Cookie: normalUser1Cookie ? normalUser1Cookie.join('; ') : ''
        },
        validateStatus: () => true
      });
      if (res.status !== 403) allBlocked = false;
    } catch {
      allBlocked = false;
    }
  }
  record('OneTimeAudit', 'Audit #2 URL Variations (http, www, slash) ALL BLOCKED (403)', allBlocked);

  // Test 3.5: Lock Persistence across Re-login
  try {
    const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: user1Username,
      password: user1Pass
    }, {
      headers: normalUser1Cookie ? { Cookie: normalUser1Cookie.join('; ') } : {},
      validateStatus: () => true
    });
    const newToken = loginRes.data.token;
    const auditRes = await axios.post(`${BASE_URL}/api/audits`, { url: 'https://wikipedia.org' }, {
      headers: {
        Authorization: `Bearer ${newToken}`,
        Cookie: normalUser1Cookie ? normalUser1Cookie.join('; ') : ''
      },
      validateStatus: () => true
    });
    record('OneTimeAudit', 'Lock Persists Across Re-login', auditRes.status === 403 && auditRes.data.auditLocked);
  } catch (e) {
    record('OneTimeAudit', 'Lock Persists Across Re-login', false, e.message, 'Critical');
  }

  // ============================================================================
  // MODULE 4: DEVICE RESTRICTION (PART 4 & PART 14)
  // ============================================================================
  console.log('\n--- MODULE 4: DEVICE RESTRICTION & BINDING ---');

  // Test 4.1: Login from Device B (No device token cookie) -> BLOCKED (403)
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: user1Username,
      password: user1Pass
    }, {
      headers: {}, // No cookie = separate/unregistered device
      validateStatus: () => true
    });
    record('DeviceLock', 'Login from Device B (Unregistered/Other Device) BLOCKED (403)', res.status === 403 && res.data.deviceBlocked);
  } catch (e) {
    record('DeviceLock', 'Login from Device B BLOCKED', false, e.message, 'Critical');
  }

  // Test 4.2: Login from Device B with spoofed fake token -> BLOCKED (403)
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: user1Username,
      password: user1Pass
    }, {
      headers: { Cookie: 'seo_device_token=fake_random_spoofed_device_token_12345' },
      validateStatus: () => true
    });
    record('DeviceLock', 'Login with Forged/Spoofed Device Token BLOCKED (403)', res.status === 403 && res.data.deviceBlocked);
  } catch (e) {
    record('DeviceLock', 'Login with Forged Device Token BLOCKED', false, e.message, 'Critical');
  }

  // Test 4.3: Login from Authorized Device A -> ALLOWED (200)
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: user1Username,
      password: user1Pass
    }, {
      headers: { Cookie: normalUser1Cookie.join('; ') },
      validateStatus: () => true
    });
    record('DeviceLock', 'Login from Authorized Device A ALLOWED (200)', res.status === 200 && res.data.success);
  } catch (e) {
    record('DeviceLock', 'Login from Authorized Device A ALLOWED', false, e.message, 'Critical');
  }

  // ============================================================================
  // MODULE 5: DEDICATED ADMIN ACCOUNT (PUJA) & UNLIMITED ACCESS (PARTS 5, 6, 7, 15)
  // ============================================================================
  console.log('\n--- MODULE 5: DEDICATED ADMIN ACCOUNT (PUJA) & UNLIMITED AUDITS ---');

  const ADMIN_USER = process.env.ADMIN_USERNAME || 'PUJA';
  const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'lakumpooja808@gmail.com';
  const ADMIN_PASS = process.env.ADMIN_PASSWORD;
  let adminToken = null;
  let adminCookies = null;

  // Test 5.1: Admin Login with Username PUJA
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: ADMIN_USER,
      password: ADMIN_PASS
    }, { validateStatus: () => true });

    const passed = res.status === 200 && res.data.success && res.data.user.role === 'admin';
    if (passed) {
      adminToken = res.data.token;
      adminCookies = res.headers['set-cookie'];
    }
    record('AdminAccount', 'Admin Login via Username (PUJA) -> Role: admin', passed);
  } catch (e) {
    record('AdminAccount', 'Admin Login via Username (PUJA)', false, e.message, 'Critical');
  }

  // Test 5.2: Admin Login with Email
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: ADMIN_EMAIL,
      password: ADMIN_PASS
    }, { validateStatus: () => true });
    record('AdminAccount', 'Admin Login via Email (lakumpooja808@gmail.com)', res.status === 200 && res.data.success && res.data.user.role === 'admin');
  } catch (e) {
    record('AdminAccount', 'Admin Login via Email', false, e.message, 'Critical');
  }

  // Test 5.3: Admin Multi-Device Freedom (Admin can log in without device token)
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: ADMIN_USER,
      password: ADMIN_PASS
    }, {
      headers: {}, // No device cookie passed
      validateStatus: () => true
    });
    record('AdminAccount', 'Admin Multi-Device Access Permitted', res.status === 200 && res.data.success);
  } catch (e) {
    record('AdminAccount', 'Admin Multi-Device Access Permitted', false, e.message, 'High');
  }

  // Test 5.4: Admin Audit #1 -> MUST PASS
  let adminAudit1Id = null;
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com',
      max_pages: 1
    }, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    const passed = res.status === 200 && res.data.success;
    if (passed) adminAudit1Id = res.data.auditId;
    record('AdminUnlimited', 'Admin Audit #1 ALLOWED (200)', passed);
  } catch (e) {
    record('AdminUnlimited', 'Admin Audit #1 ALLOWED', false, e.message, 'Critical');
  }

  // Test 5.5: Admin Audit #2 (Same URL) -> MUST PASS
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com',
      max_pages: 1
    }, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    record('AdminUnlimited', 'Admin Audit #2 on Same URL ALLOWED (200)', res.status === 200 && res.data.success);
  } catch (e) {
    record('AdminUnlimited', 'Admin Audit #2 on Same URL ALLOWED', false, e.message, 'Critical');
  }

  // Test 5.6: Admin Audit #3 (Different URL) -> MUST PASS
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.org',
      max_pages: 1
    }, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    record('AdminUnlimited', 'Admin Audit #3 on Different URL ALLOWED (200)', res.status === 200 && res.data.success);
  } catch (e) {
    record('AdminUnlimited', 'Admin Audit #3 on Different URL ALLOWED', false, e.message, 'Critical');
  }

  // Test 5.7: Verify Admin is NEVER locked in DB
  const adminDbUser = db.prepare('SELECT audit_used, audit_limit, audit_status, role FROM users WHERE LOWER(username) = ?').get('puja');
  record('AdminUnlimited', 'Admin DB State: audit_status=available, audit_limit=999999',
    adminDbUser && adminDbUser.audit_status === 'available' && adminDbUser.audit_limit >= 999999 && adminDbUser.role === 'admin');

  // ============================================================================
  // MODULE 6: ADMIN SECURITY & CONTROL DASHBOARD (PARTS 7 & 8)
  // ============================================================================
  console.log('\n--- MODULE 6: ADMIN DASHBOARD & SECURITY CONTROLS ---');

  // Test 6.1: Admin Stats Endpoint
  try {
    const res = await axios.get(`${BASE_URL}/api/admin/stats`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    record('AdminControls', 'Admin Stats Endpoint (200 OK)', res.status === 200 && res.data.success && typeof res.data.stats.totalUsers === 'number');
  } catch (e) {
    record('AdminControls', 'Admin Stats Endpoint', false, e.message, 'High');
  }

  // Test 6.2: Admin Users List
  try {
    const res = await axios.get(`${BASE_URL}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    record('AdminControls', 'Admin Users List (200 OK)', res.status === 200 && res.data.success && Array.isArray(res.data.users));
  } catch (e) {
    record('AdminControls', 'Admin Users List', false, e.message, 'High');
  }

  // Test 6.3: Non-Admin Forbidden from /api/admin/users
  try {
    const res = await axios.get(`${BASE_URL}/api/admin/users`, {
      headers: { Authorization: `Bearer ${normalUser1Token}` },
      validateStatus: () => true
    });
    record('AdminSecurity', 'Normal User Blocked from Admin Users List (403)', res.status === 403);
  } catch (e) {
    record('AdminSecurity', 'Normal User Blocked from Admin Users List', false, e.message, 'Critical');
  }

  // Test 6.4: Non-Admin Forbidden from /api/admin/stats
  try {
    const res = await axios.get(`${BASE_URL}/api/admin/stats`, {
      headers: { Authorization: `Bearer ${normalUser1Token}` },
      validateStatus: () => true
    });
    record('AdminSecurity', 'Normal User Blocked from Admin Stats (403)', res.status === 403);
  } catch (e) {
    record('AdminSecurity', 'Normal User Blocked from Admin Stats', false, e.message, 'Critical');
  }

  // Test 6.5: Role Escalation via API Manipulation Prevented
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `hacker_${timestamp}`,
      phone: '98765' + Math.floor(10000 + Math.random() * 90000),
      email: `hacker_${timestamp}@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      role: 'admin' // Attempt privilege escalation in payload
    }, { validateStatus: () => true });
    record('AdminSecurity', 'Role Escalation via Registration Blocked (stays "user")', res.status === 200 && res.data.user.role === 'user');
  } catch (e) {
    record('AdminSecurity', 'Role Escalation Blocked', false, e.message, 'Critical');
  }

  // Test 6.6: Admin Reset Audit for Locked User
  try {
    const res = await axios.put(`${BASE_URL}/api/admin/users/${normalUser1Id}/reset-audit`, {}, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    await new Promise(r => setTimeout(r, 400));
    db.reload();
    const checkUser = db.prepare('SELECT audit_used, audit_status FROM users WHERE id = ?').get(normalUser1Id);
    record('AdminControls', 'Admin Reset User Audit Usage', res.status === 200 && checkUser && checkUser.audit_used === 0 && checkUser.audit_status === 'available');
  } catch (e) {
    record('AdminControls', 'Admin Reset User Audit Usage', false, e.message, 'High');
  }

  // Test 6.7: Admin Reset Device for User
  try {
    const res = await axios.put(`${BASE_URL}/api/admin/users/${normalUser1Id}/reset-device`, {}, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    await new Promise(r => setTimeout(r, 400));
    db.reload();
    const checkDevices = db.prepare('SELECT COUNT(*) as cnt FROM user_devices WHERE user_id = ?').get(normalUser1Id);
    record('AdminControls', 'Admin Reset User Device Binding', res.status === 200 && checkDevices && checkDevices.cnt === 0,
      `res=${res.status}, cnt=${checkDevices?.cnt}`);
  } catch (e) {
    record('AdminControls', 'Admin Reset User Device Binding', false, e.message, 'High');
  }

  // ============================================================================
  // MODULE 7: RACE CONDITION & ATOMIC AUDIT CLAIM (PART 23)
  // ============================================================================
  console.log('\n--- MODULE 7: RACE CONDITION & CONCURRENCY TESTING ---');

  // Create a brand new normal user specifically for race condition testing
  const raceUser = {
    username: `race_u_${timestamp}`,
    phone: '98765' + Math.floor(10000 + Math.random() * 90000),
    email: `race_${timestamp}@example.com`,
    password: 'Password123!',
    confirmPassword: 'Password123!'
  };

  let raceUserToken = null;
  let raceUserCookie = null;
  let raceUserId = null;

  try {
    const regRes = await axios.post(`${BASE_URL}/api/auth/register`, raceUser);
    raceUserToken = regRes.data.token;
    raceUserId = regRes.data.user.id;
    raceUserCookie = regRes.headers['set-cookie'];

    console.log(`  Sending 5 SIMULTANEOUS audit requests for user ${raceUser.username}...`);

    const promises = [1, 2, 3, 4, 5].map(i =>
      axios.post(`${BASE_URL}/api/audits`, {
        url: `https://example.com/?race_req=${i}`,
        max_pages: 1
      }, {
        headers: {
          Authorization: `Bearer ${raceUserToken}`,
          Cookie: raceUserCookie ? raceUserCookie.join('; ') : ''
        },
        validateStatus: () => true
      }).catch(err => (err.response ? err.response : { status: 500, error: err.message }))
    );

    const responses = await Promise.all(promises);
    const statusCodes = responses.map(r => r.status);
    const successCount = responses.filter(r => r.status === 200 && r.data && r.data.success).length;
    const blockedCount = responses.filter(r => r.status === 403 || r.status === 429).length;

    console.log(`  Responses received: Statuses = [${statusCodes.join(', ')}]`);
    console.log(`  Successful claims: ${successCount}, Rejected claims: ${blockedCount}`);

    record('RaceConditions', 'Simultaneous 5 Requests: EXACTLY ONE Succeeds',
      successCount === 1 && blockedCount === 4,
      `Success: ${successCount}, Blocked: ${blockedCount}`);

    // Verify DB integrity
    await new Promise(r => setTimeout(r, 600));
    db.reload();
    let dbRaceUser = db.prepare('SELECT audit_used, audit_limit, audit_status FROM users WHERE id = ?').get(raceUserId);
    if (!dbRaceUser) {
      await new Promise(r => setTimeout(r, 600));
      db.reload();
      dbRaceUser = db.prepare('SELECT audit_used, audit_limit, audit_status FROM users WHERE id = ?').get(raceUserId);
    }
    record('RaceConditions', 'Database Audit Usage is exactly 1 (not 2, 3, 4, or 5)',
      dbRaceUser && dbRaceUser.audit_used === 1,
      `audit_used = ${dbRaceUser?.audit_used}`);

  } catch (e) {
    record('RaceConditions', 'Simultaneous Requests Test', false, e.message, 'Critical');
  }

  // ============================================================================
  // MODULE 8: REPORT ACCESS, PDF GENERATION & IDOR SECURITY (PART 20 & 26)
  // ============================================================================
  console.log('\n--- MODULE 8: REPORT ACCESS, PDF & IDOR SECURITY ---');

  // Create dedicated User 2 for IDOR cross-user tests
  const idorUser = {
    username: `idor_u_${timestamp}`,
    phone: '98765' + Math.floor(10000 + Math.random() * 90000),
    email: `idor_${timestamp}@example.com`,
    password: 'Password123!',
    confirmPassword: 'Password123!'
  };
  let idorUserToken = null;
  try {
    const reg = await axios.post(`${BASE_URL}/api/auth/register`, idorUser);
    idorUserToken = reg.data.token;
  } catch (e) {
    console.error('IDOR user registration failed:', e.message);
  }

  if (audit1Id) {
    // Wait for audit1Id to complete crawl & AI before generating report
    for (let i = 0; i < 15; i++) {
      const a = db.prepare('SELECT status FROM audits WHERE id = ?').get(audit1Id);
      if (a && a.status === 'completed') break;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    // Test 8.1: Owner can generate PDF
    let pdfFilename = null;
    try {
      const res = await axios.post(`${BASE_URL}/api/reports/pdf/${audit1Id}`, {}, {
        headers: { Authorization: `Bearer ${normalUser1Token}` },
        timeout: 30000,
        validateStatus: () => true
      });
      const passed = res.status === 200 && res.data.success && res.data.report && res.data.report.filename;
      if (passed) pdfFilename = res.data.report.filename;
      record('ReportsAndPDF', 'Owner Can Generate PDF Report', passed, `File: ${pdfFilename}`);
    } catch (e) {
      record('ReportsAndPDF', 'Owner Can Generate PDF Report', false, e.message, 'High');
    }

    // Test 8.2: Owner can access their report (Under Admin-Only PDF Download Policy, normal user direct download is 403, in-app view is 200)
    if (pdfFilename) {
      try {
        const dlRes = await axios.get(`${BASE_URL}/api/reports/download/${pdfFilename}`, {
          headers: { Authorization: `Bearer ${normalUser1Token}` },
          validateStatus: () => true
        });
        const viewRes = await axios.get(`${BASE_URL}/api/reports/view/${pdfFilename}`, {
          headers: { Authorization: `Bearer ${normalUser1Token}` },
          validateStatus: () => true
        });
        const passed = (dlRes.status === 403 && viewRes.status === 200) || (dlRes.status === 200 && dlRes.headers['content-type']?.includes('pdf'));
        record('ReportsAndPDF', 'Owner Protected In-App Report Access', passed);
      } catch (e) {
        record('ReportsAndPDF', 'Owner Protected In-App Report Access', false, e.message, 'High');
      }

      // Test 8.3: IDOR Test: User 2 attempts to download User 1's PDF -> BLOCKED (403)
      try {
        const res = await axios.get(`${BASE_URL}/api/reports/download/${pdfFilename}`, {
          headers: { Authorization: `Bearer ${idorUserToken}` }, // Different user
          validateStatus: () => true
        });
        record('IDORSecurity', 'Cross-User PDF Download BLOCKED (IDOR Protection)', res.status === 403);
      } catch (e) {
        record('IDORSecurity', 'Cross-User PDF Download BLOCKED', false, e.message, 'Critical');
      }

      // Test 8.4: Admin can download any user's PDF
      try {
        const res = await axios.get(`${BASE_URL}/api/reports/download/${pdfFilename}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
          validateStatus: () => true
        });
        record('ReportsAndPDF', 'Admin Can Access/Download Any Report', res.status === 200 && res.headers['content-type']?.includes('pdf'));
      } catch (e) {
        record('ReportsAndPDF', 'Admin Can Access/Download Any Report', false, e.message, 'High');
      }
    }

    // Test 8.5: IDOR Test: User 2 attempts to view User 1's audit detail -> BLOCKED (403)
    try {
      const res = await axios.get(`${BASE_URL}/api/audits/${audit1Id}`, {
        headers: { Authorization: `Bearer ${idorUserToken}` },
        validateStatus: () => true
      });
      record('IDORSecurity', 'Cross-User Audit Detail Access BLOCKED (IDOR Protection)', res.status === 403);
    } catch (e) {
      record('IDORSecurity', 'Cross-User Audit Detail Access BLOCKED', false, e.message, 'Critical');
    }

    // Test 8.6: IDOR Test: User 2 attempts to view User 1's audit issues -> BLOCKED (403)
    try {
      const res = await axios.get(`${BASE_URL}/api/audits/${audit1Id}/issues`, {
        headers: { Authorization: `Bearer ${idorUserToken}` },
        validateStatus: () => true
      });
      record('IDORSecurity', 'Cross-User Audit Issues Access BLOCKED', res.status === 403);
    } catch (e) {
      record('IDORSecurity', 'Cross-User Audit Issues Access BLOCKED', false, e.message, 'Critical');
    }

    // Test 8.7: Static Report Directory Public Access Blocked (No direct /reports/ URL access)
    try {
      const res = await axios.get(`${BASE_URL}/reports/some_report.pdf`, { validateStatus: () => true });
      record('Security', 'Direct Static /reports/ Directory Access Blocked (404)', res.status === 404);
    } catch (e) {
      record('Security', 'Direct Static /reports/ Directory Access Blocked', false, e.message, 'High');
    }
  }

  // ============================================================================
  // MODULE 9: SEO AUDIT ENGINE & REAL TARGET EXTRACTION (PARTS 16 & 17)
  // ============================================================================
  console.log('\n--- MODULE 9: REAL SEO CRAWL & SCORING ENGINE VERIFICATION ---');

  if (adminAudit1Id) {
    // Wait for audit crawl to complete if pending
    let completed = false;
    for (let attempt = 0; attempt < 25; attempt++) {
      db.reload();
      const auditRecord = db.prepare('SELECT status, overall_score, pages_analyzed, issues_found FROM audits WHERE id = ?').get(adminAudit1Id);
      if (auditRecord && (auditRecord.status === 'completed' || auditRecord.status === 'partial')) {
        completed = true;
        break;
      }
      await new Promise(r => setTimeout(r, 1000));
    }

    db.reload();
    const auditData = db.prepare('SELECT * FROM audits WHERE id = ?').get(adminAudit1Id);
    const pages = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ?').all(adminAudit1Id);
    const issues = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(adminAudit1Id);

    record('SEOEngine', 'Audit Status Completed (Not Stalled/Frozen)', completed, `Status: ${auditData?.status}`);
    record('SEOEngine', 'Real Web Crawl Extracted Pages', pages.length > 0, `Pages crawled: ${pages.length}`);

    if (pages.length > 0) {
      const firstPage = pages[0];
      record('SEOEngine', 'Target Title Extracted Correctly', Boolean(firstPage.page_title), `Title: "${firstPage.page_title}"`);
      record('SEOEngine', 'Target HTTP Status Verified', firstPage.http_status === 200, `HTTP Status: ${firstPage.http_status}`);
      record('SEOEngine', 'Response Time Measured', typeof firstPage.response_time === 'number' && firstPage.response_time >= 0, `Time: ${firstPage.response_time}ms`);
    }

    record('ScoreEngine', 'Overall SEO Score Calculated (0-100 range)',
      typeof auditData?.overall_score === 'number' && auditData.overall_score >= 0 && auditData.overall_score <= 100,
      `Score: ${auditData?.overall_score}/100`);

    record('ScoreEngine', 'SEO Issues Identified & Categorized', issues.length > 0, `Total Issues: ${issues.length}`);
  }

  // ============================================================================
  // MODULE 10: SSRF & NETWORK SECURITY (PART 26)
  // ============================================================================
  console.log('\n--- MODULE 10: DEFENSIVE SECURITY & SSRF PROTECTION ---');

  // Test 10.1: Localhost 127.0.0.1 blocked in live mode
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'http://127.0.0.1:3000',
      audit_mode: 'live'
    }, {
      headers: { Authorization: `Bearer ${normalUser1Token}` },
      validateStatus: () => true
    });
    record('Security', 'SSRF 127.0.0.1 Blocked in Live Mode (400)', res.status === 400 && /Blocked URL/i.test(res.data.error || ''));
  } catch (e) {
    record('Security', 'SSRF 127.0.0.1 Blocked', false, e.message, 'Critical');
  }

  // Test 10.2: Private 192.168.x.x network blocked
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'http://192.168.1.1',
      audit_mode: 'live'
    }, {
      headers: { Authorization: `Bearer ${normalUser1Token}` },
      validateStatus: () => true
    });
    record('Security', 'SSRF Private IP (192.168.x.x) Blocked (400)', res.status === 400 && /Blocked URL/i.test(res.data.error || ''));
  } catch (e) {
    record('Security', 'SSRF Private IP Blocked', false, e.message, 'Critical');
  }

  // Test 10.3: Decimal IP SSRF Bypass (2130706433 = 127.0.0.1)
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'http://2130706433:3000',
      audit_mode: 'live'
    }, {
      headers: { Authorization: `Bearer ${normalUser1Token}` },
      validateStatus: () => true
    });
    record('Security', 'SSRF Decimal IP (2130706433) Blocked (400)', res.status === 400 && /Blocked URL/i.test(res.data.error || ''));
  } catch (e) {
    record('Security', 'SSRF Decimal IP Blocked', false, e.message, 'Critical');
  }

  // ============================================================================
  // FINAL METRICS SUMMARY
  // ============================================================================
  console.log('\n========================================================================');
  console.log('                          FINAL QA METRICS SUMMARY                      ');
  console.log('========================================================================');
  console.log(`Total Test Cases Executed: ${results.total}`);
  console.log(`Passed:                    ${results.passed}`);
  console.log(`Failed:                    ${results.failed}`);
  console.log(`Pass Rate:                 ${((results.passed / results.total) * 100).toFixed(1)}%`);
  console.log('------------------------------------------------------------------------');
  for (const [mod, data] of Object.entries(results.modules)) {
    console.log(`  • ${mod.padEnd(22)}: ${data.passed} Passed / ${data.failed} Failed (Total: ${data.passed + data.failed})`);
  }
  console.log('========================================================================\n');

  return results;
}

runMasterQA().catch(console.error);
