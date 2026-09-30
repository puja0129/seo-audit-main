const http = require('http');
const axios = require('axios');
const { getDB, initDatabase } = require('./database/init');
const { 
  registerUser, 
  loginUser, 
  registerOrValidateDevice, 
  claimAuditSlot, 
  releaseAuditLock, 
  lockUserAudit,
  resetUserAudit,
  resetUserDevice
} = require('./services/authService');

const BASE_URL = 'http://localhost:3000';

async function runAuthDeviceAuditTests() {
  console.log('====================================================');
  console.log('  SEO TOOL: AUTH, DEVICE LOCK & 1-TIME AUDIT TESTS  ');
  console.log('====================================================\n');

  let passedCount = 0;
  let failedCount = 0;

  function assert(name, condition, detail = '') {
    if (condition) {
      console.log(`✅ [PASS] ${name} ${detail ? '(' + detail + ')' : ''}`);
      passedCount++;
    } else {
      console.error(`❌ [FAIL] ${name} ${detail ? '(' + detail + ')' : ''}`);
      failedCount++;
    }
  }

  // Initialize DB
  initDatabase();
  const db = getDB();

  // Clean test users
  const testPrefix = 'test_' + Date.now();
  const testUser1 = {
    username: `${testPrefix}_u1`,
    phone: '987654' + Math.floor(1000 + Math.random() * 9000),
    email: `${testPrefix}_u1@example.com`,
    password: 'Password123!',
    confirmPassword: 'Password123!',
    fullName: 'Test User 1'
  };

  // ─────────────────────────────────────────────────────────────
  // TEST 1: Registration Validation & Success
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- 1. Registration System Tests ---');

  // 1.1 Missing username
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      ...testUser1,
      username: ''
    }, { validateStatus: () => true });
    assert('Reject registration without username', res.status === 400 && res.data.error.includes('Username is required'));
  } catch (e) {
    assert('Reject registration without username', false, e.message);
  }

  // 1.2 Missing phone number
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      ...testUser1,
      phone: ''
    }, { validateStatus: () => true });
    assert('Reject registration without phone number', res.status === 400 && res.data.error.includes('Phone number is required'));
  } catch (e) {
    assert('Reject registration without phone number', false, e.message);
  }

  // 1.3 Missing email
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      ...testUser1,
      email: ''
    }, { validateStatus: () => true });
    assert('Reject registration without email', res.status === 400 && res.data.error.includes('Email address is required'));
  } catch (e) {
    assert('Reject registration without email', false, e.message);
  }

  // 1.4 Password mismatch
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      ...testUser1,
      confirmPassword: 'DifferentPassword123!'
    }, { validateStatus: () => true });
    assert('Reject password mismatch', res.status === 400 && res.data.error.includes('Passwords do not match'));
  } catch (e) {
    assert('Reject password mismatch', false, e.message);
  }

  // 1.5 Short password (< 8 chars)
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      ...testUser1,
      password: '123',
      confirmPassword: '123'
    }, { validateStatus: () => true });
    assert('Reject short password (< 8 chars)', res.status === 400 && res.data.error.includes('at least 8 characters'));
  } catch (e) {
    assert('Reject short password', false, e.message);
  }

  // 1.6 Successful registration
  let regResponse;
  let deviceCookie1;
  try {
    regResponse = await axios.post(`${BASE_URL}/api/auth/register`, testUser1, { validateStatus: () => true });
    const setCookie = regResponse.headers['set-cookie'];
    if (setCookie) {
      deviceCookie1 = setCookie.find(c => c.startsWith('seo_device_token='));
    }
    assert('Successful registration with all 5 fields', 
      regResponse.status === 200 && regResponse.data.success === true && regResponse.data.token,
      `User ID: ${regResponse.data?.user?.id}`
    );
    assert('Device cookie set upon registration', !!deviceCookie1, deviceCookie1 ? deviceCookie1.split(';')[0] : 'None');
  } catch (e) {
    assert('Successful registration', false, e.message);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 2: Unique Constraints (Username, Phone, Email)
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- 2. Uniqueness Enforcement Tests ---');

  // 2.1 Duplicate username
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: testUser1.username, // duplicate
      phone: '1111111111',
      email: `${testPrefix}_different1@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    assert('Reject duplicate username', res.status === 400 && /already taken/i.test(res.data.error), res.data.error);
  } catch (e) {
    assert('Reject duplicate username', false, e.message);
  }

  // 2.2 Duplicate phone number
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `${testPrefix}_diffuser`,
      phone: testUser1.phone, // duplicate
      email: `${testPrefix}_different2@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    assert('Reject duplicate phone number', res.status === 400 && /phone.*already exists/i.test(res.data.error), res.data.error);
  } catch (e) {
    assert('Reject duplicate phone number', false, e.message);
  }

  // 2.3 Duplicate email
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: `${testPrefix}_diffuser2`,
      phone: '2222222222',
      email: testUser1.email, // duplicate
      password: 'Password123!',
      confirmPassword: 'Password123!'
    }, { validateStatus: () => true });
    assert('Reject duplicate email', res.status === 400 && /email.*already exists/i.test(res.data.error), res.data.error);
  } catch (e) {
    assert('Reject duplicate email', false, e.message);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 3: Login (Username or Email)
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- 3. Login Flexibility Tests ---');

  // 3.1 Login using username
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: testUser1.username,
      password: testUser1.password
    }, { 
      headers: deviceCookie1 ? { Cookie: deviceCookie1 } : {},
      validateStatus: () => true 
    });
    assert('Login successfully with Username', res.status === 200 && res.data.success === true && res.data.user.username === testUser1.username);
  } catch (e) {
    assert('Login with Username', false, e.message);
  }

  // 3.2 Login using email
  let userToken;
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: testUser1.email,
      password: testUser1.password
    }, { 
      headers: deviceCookie1 ? { Cookie: deviceCookie1 } : {},
      validateStatus: () => true 
    });
    userToken = res.data?.token;
    assert('Login successfully with Email address', res.status === 200 && res.data.success === true);
  } catch (e) {
    assert('Login with Email', false, e.message);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 4: Audit Gate (Authentication Required)
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- 4. Authentication Required Before Audit ---');

  // 4.1 Unauthenticated audit creation rejected with 401
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com'
    }, { validateStatus: () => true });
    assert('Reject unauthenticated audit request (401)', res.status === 401 && (res.data.requireAuth === true || res.data.loginRequired === true), `Status: ${res.status}`);
  } catch (e) {
    assert('Reject unauthenticated audit request', false, e.message);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 5: One-Time Audit Usage & Account Lockout
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- 5. One-Time Audit Enforcement ---');

  // 5.1 Authenticated user with valid device creates their 1st audit
  let auditId;
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com',
      max_pages: 1
    }, {
      headers: {
        Authorization: `Bearer ${userToken}`,
        Cookie: deviceCookie1
      },
      validateStatus: () => true
    });
    auditId = res.data?.auditId;
    assert('First audit successfully launched by authenticated user', res.status === 200 && auditId, `Audit ID: ${auditId}`);
  } catch (e) {
    assert('First audit launched', false, e.message);
  }

  // 5.2 Wait for audit to complete naturally (server crawler runs and calls lockUserAudit)
  const userId = regResponse.data.user.id;
  let auditCompleted = false;
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 600));
    const auditCheck = await axios.get(`${BASE_URL}/api/audits/${auditId}`, {
      headers: { Authorization: `Bearer ${userToken}` },
      validateStatus: () => true
    });
    if (auditCheck.data?.audit?.status === 'completed') {
      auditCompleted = true;
      break;
    }
  }
  assert('Audit finished and completed', auditCompleted, `Audit: ${auditId}`);

  // 5.3 Attempting 2nd audit -> blocked with 403 auditLocked
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.org'
    }, {
      headers: {
        Authorization: `Bearer ${userToken}`,
        Cookie: deviceCookie1
      },
      validateStatus: () => true
    });
    assert('Second audit blocked with 403 auditLocked', 
      res.status === 403 && res.data.auditLocked === true,
      `Status: ${res.status}, Error: "${res.data.error}"`
    );
  } catch (e) {
    assert('Second audit blocked', false, e.message);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 6: Device Lock & Prevention of Account Sharing
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- 6. Device Lock System Tests ---');

  // 6.1 Attempt login from a 2nd device (no device cookie or different device cookie)
  try {
    const res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: testUser1.username,
      password: testUser1.password
    }, {
      // Intentionally sending WITHOUT deviceCookie1 (representing a second device / different browser)
      validateStatus: () => true
    });
    assert('Reject login from unauthorized second device (403 deviceBlocked)', 
      res.status === 403 && res.data.deviceBlocked === true,
      `Status: ${res.status}, Error: "${res.data.error}"`
    );
  } catch (e) {
    assert('Reject login from unauthorized second device', false, e.message);
  }

  // ─────────────────────────────────────────────────────────────
  // TEST 7: Admin Panel Capabilities
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- 7. Admin Reset & Control Tests ---');

  // Login as admin
  let adminToken;
  try {
    const adminLoginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: 'admin_1789373359055',
      password: 'AdminPassword123!'
    }, { validateStatus: () => true });

    if (adminLoginRes.data && adminLoginRes.data.token) {
      adminToken = adminLoginRes.data.token;
    } else {
      // Fallback: create an admin user
      const adminRegRes = await axios.post(`${BASE_URL}/api/auth/register`, {
        username: 'admin_' + Date.now(),
        phone: '999999' + Math.floor(1000 + Math.random() * 9000),
        email: `admin_${Date.now()}@example.com`,
        password: 'AdminPassword123!',
        confirmPassword: 'AdminPassword123!',
        fullName: 'Admin User'
      }, { validateStatus: () => true });
      adminToken = adminRegRes.data?.token;
    }
  } catch (e) {
    console.warn('Admin login/register exception:', e.message);
  }

  // 7.1 Admin stats
  try {
    const res = await axios.get(`${BASE_URL}/api/admin/stats`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    assert('Admin can fetch system stats', res.status === 200 && res.data.success && res.data.stats.totalUsers >= 1);
  } catch (e) {
    assert('Admin stats fetch', false, e.message);
  }

  // 7.2 Admin reset audit for locked user
  try {
    const res = await axios.put(`${BASE_URL}/api/admin/users/${userId}/reset-audit`, {}, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    assert('Admin can reset audit usage for user', res.status === 200 && res.data.success);
    
    // Verify user can now start an audit again
    const userMe = await axios.get(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${userToken}` }
    });
    assert('User audit status is reset to available', userMe.data.user.auditStatus === 'available' && userMe.data.user.auditUsed === 0);
  } catch (e) {
    assert('Admin reset audit', false, e.message);
  }

  // 7.3 Admin reset device binding
  try {
    const res = await axios.put(`${BASE_URL}/api/admin/users/${userId}/reset-device`, {}, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    assert('Admin can reset device binding for user', res.status === 200 && res.data.success);

    // Now the user can log in from a new device!
    const newDeviceLogin = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: testUser1.username,
      password: testUser1.password
    }, { validateStatus: () => true });

    assert('User can bind a new device after admin reset', newDeviceLogin.status === 200 && newDeviceLogin.data.success);
  } catch (e) {
    assert('Admin reset device', false, e.message);
  }

  // 7.4 Non-admin cannot access admin endpoints
  try {
    const res = await axios.get(`${BASE_URL}/api/admin/users`, {
      headers: { Authorization: `Bearer ${userToken}` },
      validateStatus: () => true
    });
    assert('Non-admin users are blocked from admin endpoints (403)', res.status === 403);
  } catch (e) {
    assert('Non-admin access blocked', false, e.message);
  }

  // ─────────────────────────────────────────────────────────────
  // Summary
  // ─────────────────────────────────────────────────────────────
  console.log('\n====================================================');
  console.log(`TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('====================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

// Start test runner
runAuthDeviceAuditTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
