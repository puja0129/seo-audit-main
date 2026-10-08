/**
 * test_admin_and_user_flows.js
 * Comprehensive 15-Step End-to-End Comparative Test:
 * Admin vs. Normal User Access Control, IDOR Protection, and System Isolation
 */

'use strict';
require('dotenv').config();

const axios = require('axios');
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function run15StepTests() {
  console.log('================================================================');
  console.log('   SEO AUDIT AI: 15-STEP E2E COMPARATIVE ACCESS CONTROL TEST    ');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(stepNum, name, condition, details = '') {
    if (condition) {
      console.log(`✅ [STEP ${stepNum}] ${name} ${details ? `(${details})` : ''}`);
      passed++;
    } else {
      console.error(`❌ [STEP ${stepNum}] FAILED: ${name} ${details ? `(${details})` : ''}`);
      failed++;
    }
  }

  const timestamp = Date.now();
  const user1Data = {
    username: `u1_${timestamp}`,
    phone: `911${Math.floor(1000000 + Math.random() * 8999999)}`,
    email: `u1_${timestamp}@test.com`,
    password: 'Password123!',
    confirmPassword: 'Password123!',
    fullName: 'Test Normal User 1'
  };

  const user2Data = {
    username: `u2_${timestamp}`,
    phone: `922${Math.floor(1000000 + Math.random() * 8999999)}`,
    email: `u2_${timestamp}@test.com`,
    password: 'Password123!',
    confirmPassword: 'Password123!',
    fullName: 'Test Normal User 2'
  };

  let token1, token2, adminToken;
  let deviceCookie1, deviceCookie2;
  let audit1Id, audit2Id;

  try {
    // -------------------------------------------------------------
    // Step 1: Register a new user (user1)
    // -------------------------------------------------------------
    const reg1Res = await axios.post(`${BASE_URL}/api/auth/register`, user1Data, { validateStatus: () => true });
    token1 = reg1Res.data?.token;
    const cookies1 = reg1Res.headers['set-cookie'] || [];
    deviceCookie1 = cookies1.find(c => c.startsWith('seo_device_token='));

    assert(1, 'Register new user (user1)', reg1Res.status === 200 && reg1Res.data?.success === true, `User ID: ${reg1Res.data?.user?.id}`);

    // -------------------------------------------------------------
    // Step 2: Verify user1 has role 'user' and is locked to their own audits
    // -------------------------------------------------------------
    const me1Res = await axios.get(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token1}` },
      validateStatus: () => true
    });
    assert(2, "Verify user1 has role 'user'", me1Res.status === 200 && me1Res.data?.user?.role === 'user', `Role: ${me1Res.data?.user?.role}`);

    // -------------------------------------------------------------
    // Step 3: Register a second user (user2)
    // -------------------------------------------------------------
    const reg2Res = await axios.post(`${BASE_URL}/api/auth/register`, user2Data, { validateStatus: () => true });
    token2 = reg2Res.data?.token;
    const cookies2 = reg2Res.headers['set-cookie'] || [];
    deviceCookie2 = cookies2.find(c => c.startsWith('seo_device_token='));

    assert(3, 'Register second user (user2)', reg2Res.status === 200 && reg2Res.data?.success === true, `User ID: ${reg2Res.data?.user?.id}`);

    // -------------------------------------------------------------
    // Step 4: Verify user2 has role 'user'
    // -------------------------------------------------------------
    const me2Res = await axios.get(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token2}` },
      validateStatus: () => true
    });
    assert(4, "Verify user2 has role 'user'", me2Res.status === 200 && me2Res.data?.user?.role === 'user', `Role: ${me2Res.data?.user?.role}`);

    // -------------------------------------------------------------
    // Step 5: Log in as user1 and initiate an audit
    // -------------------------------------------------------------
    const login1Res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: user1Data.email,
      password: user1Data.password
    }, {
      headers: deviceCookie1 ? { Cookie: deviceCookie1 } : {},
      validateStatus: () => true
    });
    if (login1Res.data?.token) token1 = login1Res.data.token;

    const audit1Launch = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com',
      max_pages: 1
    }, {
      headers: {
        Authorization: `Bearer ${token1}`,
        Cookie: deviceCookie1 || ''
      },
      validateStatus: () => true
    });
    audit1Id = audit1Launch.data?.auditId;
    assert(5, 'User1 initiates an audit', audit1Launch.status === 200 && !!audit1Id, `Audit ID: ${audit1Id}`);

    // Wait 3 seconds for crawler background init
    await sleep(3000);

    // -------------------------------------------------------------
    // Step 6: Log in as user2 and attempt to view user1's audit (must return 403 or 404)
    // -------------------------------------------------------------
    const viewAudit1AsUser2 = await axios.get(`${BASE_URL}/api/audits/${audit1Id}`, {
      headers: { Authorization: `Bearer ${token2}` },
      validateStatus: () => true
    });
    assert(6, "User2 attempt to view user1's audit returns 403 or 404",
      viewAudit1AsUser2.status === 403 || viewAudit1AsUser2.status === 404,
      `Status: ${viewAudit1AsUser2.status}, Error: ${viewAudit1AsUser2.data?.error}`
    );

    // -------------------------------------------------------------
    // Step 7: Log in as user2 and initiate their own audit
    // -------------------------------------------------------------
    const login2Res = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: user2Data.username,
      password: user2Data.password
    }, {
      headers: deviceCookie2 ? { Cookie: deviceCookie2 } : {},
      validateStatus: () => true
    });
    if (login2Res.data?.token) token2 = login2Res.data.token;

    const audit2Launch = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com',
      max_pages: 1
    }, {
      headers: {
        Authorization: `Bearer ${token2}`,
        Cookie: deviceCookie2 || ''
      },
      validateStatus: () => true
    });
    audit2Id = audit2Launch.data?.auditId;
    assert(7, 'User2 initiates their own audit', audit2Launch.status === 200 && !!audit2Id, `Audit ID: ${audit2Id}`);

    // Wait 3 seconds
    await sleep(3000);

    // -------------------------------------------------------------
    // Step 8: Verify user2 can view their own audit
    // -------------------------------------------------------------
    const viewAudit2AsUser2 = await axios.get(`${BASE_URL}/api/audits/${audit2Id}`, {
      headers: { Authorization: `Bearer ${token2}` },
      validateStatus: () => true
    });
    const audit2Obj = viewAudit2AsUser2.data?.audit || viewAudit2AsUser2.data;
    assert(8, 'User2 can view their own audit', viewAudit2AsUser2.status === 200 && audit2Obj?.id === audit2Id, `Status: ${viewAudit2AsUser2.status}`);

    // -------------------------------------------------------------
    // Step 9: Log in as user1 and attempt to download user2's PDF report (must return 403 or 404)
    // -------------------------------------------------------------
    const pdfTamperRes = await axios.get(`${BASE_URL}/api/reports/pdf/${audit2Id}`, {
      headers: { Authorization: `Bearer ${token1}` },
      validateStatus: () => true
    });
    assert(9, "User1 attempt to download user2's PDF report returns 403 or 404",
      pdfTamperRes.status === 403 || pdfTamperRes.status === 404,
      `Status: ${pdfTamperRes.status}, Error: ${pdfTamperRes.data?.error || pdfTamperRes.data}`
    );

    // -------------------------------------------------------------
    // Step 10: Log in as Admin (PUJA)
    // -------------------------------------------------------------
    const adminLoginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: process.env.ADMIN_USERNAME || 'PUJA',
      password: process.env.ADMIN_PASSWORD
    }, { validateStatus: () => true });
    adminToken = adminLoginRes.data?.token;

    assert(10, 'Log in as Admin (PUJA)', adminLoginRes.status === 200 && !!adminToken, `Admin username: ${adminLoginRes.data?.user?.username}`);

    // -------------------------------------------------------------
    // Step 11: Verify Admin has role 'admin'
    // -------------------------------------------------------------
    const adminMeRes = await axios.get(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    assert(11, "Verify Admin has role 'admin'", adminMeRes.status === 200 && adminMeRes.data?.user?.role === 'admin', `Role: ${adminMeRes.data?.user?.role}`);

    // -------------------------------------------------------------
    // Step 12: Verify Admin can view user1's audit
    // -------------------------------------------------------------
    const adminViewAudit1 = await axios.get(`${BASE_URL}/api/audits/${audit1Id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    const adminAudit1Obj = adminViewAudit1.data?.audit || adminViewAudit1.data;
    assert(12, "Verify Admin can view user1's audit", adminViewAudit1.status === 200 && adminAudit1Obj?.id === audit1Id, `Status: ${adminViewAudit1.status}`);

    // -------------------------------------------------------------
    // Step 13: Verify Admin can view user2's audit
    // -------------------------------------------------------------
    const adminViewAudit2 = await axios.get(`${BASE_URL}/api/audits/${audit2Id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    const adminAudit2Obj = adminViewAudit2.data?.audit || adminViewAudit2.data;
    assert(13, "Verify Admin can view user2's audit", adminViewAudit2.status === 200 && adminAudit2Obj?.id === audit2Id, `Status: ${adminViewAudit2.status}`);

    // -------------------------------------------------------------
    // Step 14: Verify Admin can list all users
    // -------------------------------------------------------------
    const adminUsersRes = await axios.get(`${BASE_URL}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    const hasUsersList = Array.isArray(adminUsersRes.data?.users) || Array.isArray(adminUsersRes.data);
    const usersCount = (adminUsersRes.data?.users || adminUsersRes.data || []).length;
    assert(14, 'Verify Admin can list all users', adminUsersRes.status === 200 && hasUsersList && usersCount > 0, `Total Users: ${usersCount}`);

    // -------------------------------------------------------------
    // Step 15: Verify Admin can view system stats
    // -------------------------------------------------------------
    const adminStatsRes = await axios.get(`${BASE_URL}/api/admin/stats`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    const adminOverviewRes = await axios.get(`${BASE_URL}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      validateStatus: () => true
    });
    const hasStats = adminStatsRes.status === 200 || adminOverviewRes.status === 200;
    assert(15, 'Verify Admin can view system stats and overview metrics', hasStats, `Stats status: ${adminStatsRes.status}, Overview status: ${adminOverviewRes.status}`);

  } catch (error) {
    console.error('Unexpected test exception:', error);
  }

  console.log('\n================================================================');
  console.log(`  SUMMARY: ${passed} PASSED | ${failed} FAILED (Total: ${passed + failed}/15)`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

run15StepTests();
