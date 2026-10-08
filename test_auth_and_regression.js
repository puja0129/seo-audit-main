require('dotenv').config();
const axios = require('axios');
const path = require('path');
const fs = require('fs');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

function extractCookies(res) {
  const setCookies = res.headers['set-cookie'] || [];
  return setCookies.map(c => c.split(';')[0]).join('; ');
}

async function runTests() {
  console.log('🧪 Starting Full Auth Flow and Regression Verification...\n');
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  try {
    // 1. Logged out test: GET /api/audits should return 401
    console.log('Test 1: Unauthenticated GET /api/audits');
    const unauthRes = await axios.get(`${BASE_URL}/api/audits`, { validateStatus: () => true });
    assert(unauthRes.status === 401, `GET /api/audits returned status 401 (got ${unauthRes.status})`);
    assert(unauthRes.data.requireAuth === true, 'Response payload contains requireAuth: true');

    // 2. Register User A
    console.log('\nTest 2: Register User A');
    const userAUsername = `testuser_a_${Date.now()}`;
    const userAEmail = `${userAUsername}@example.com`;
    const userAPhone = `98${Math.floor(10000000 + Math.random() * 90000000)}`;
    const regRes = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: userAUsername,
      phone: userAPhone,
      email: userAEmail,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      fullName: 'User A Test'
    }, { validateStatus: () => true });
    assert(regRes.status === 200, `User A registered successfully (got status ${regRes.status})`);
    assert(Boolean(regRes.data.token), 'Registration returned session token');
    const tokenA = regRes.data.token;
    const cookieA = extractCookies(regRes);

    // 3. User A calling GET /api/audits with Bearer Token
    console.log('\nTest 3: Authenticated User A GET /api/audits');
    const userAAuditsRes = await axios.get(`${BASE_URL}/api/audits`, {
      headers: { 
        Authorization: `Bearer ${tokenA}`,
        Cookie: cookieA
      },
      validateStatus: () => true
    });
    assert(userAAuditsRes.status === 200, `Authenticated GET /api/audits returned 200 (got ${userAAuditsRes.status})`);
    assert(Array.isArray(userAAuditsRes.data.audits), 'Response contains audits array');
    assert(userAAuditsRes.data.audits.length === 0, 'New user starts with 0 audits');

    // 4. User A launches an audit
    console.log('\nTest 4: User A launches an audit');
    const auditCreateRes = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com',
      max_pages: 1,
      audit_mode: 'live'
    }, {
      headers: { 
        Authorization: `Bearer ${tokenA}`,
        Cookie: cookieA
      },
      validateStatus: () => true
    });
    assert(auditCreateRes.status === 201 || auditCreateRes.status === 200, `Audit created successfully (got status ${auditCreateRes.status})`);
    const auditId = auditCreateRes.data.auditId;
    assert(Boolean(auditId), `Audit ID returned: ${auditId}`);

    // Wait a brief moment for audit crawl to complete
    await new Promise(r => setTimeout(r, 4000));

    // 5. User A calling GET /api/audits again
    console.log('\nTest 5: User A audits list reflects created audit');
    const userAAuditsRes2 = await axios.get(`${BASE_URL}/api/audits`, {
      headers: { 
        Authorization: `Bearer ${tokenA}`,
        Cookie: cookieA
      },
      validateStatus: () => true
    });
    assert(userAAuditsRes2.status === 200, 'GET /api/audits returned 200');
    assert(userAAuditsRes2.data.audits.length === 1, `User A sees 1 audit (got ${userAAuditsRes2.data?.audits?.length})`);
    assert(userAAuditsRes2.data?.audits?.[0]?.id === auditId, 'Audit ID matches');

    // 6. User Isolation Test: Register User B and verify they CANNOT see User A's audit
    console.log('\nTest 6: User Isolation (User B cannot see User A audits)');
    const userBUsername = `testuser_b_${Date.now()}`;
    const userBEmail = `${userBUsername}@example.com`;
    const userBPhone = `98${Math.floor(10000000 + Math.random() * 90000000)}`;
    const regResB = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: userBUsername,
      phone: userBPhone,
      email: userBEmail,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      fullName: 'User B Test'
    }, { validateStatus: () => true });
    assert(regResB.status === 200, 'User B registered');
    const tokenB = regResB.data.token;
    const cookieB = extractCookies(regResB);

    const userBAuditsRes = await axios.get(`${BASE_URL}/api/audits`, {
      headers: { 
        Authorization: `Bearer ${tokenB}`,
        Cookie: cookieB
      },
      validateStatus: () => true
    });
    assert(userBAuditsRes.status === 200, 'User B GET /api/audits returned 200');
    assert(userBAuditsRes.data.audits.length === 0, 'User B sees 0 audits (User A audit isolated)');

    // 7. Direct IDOR check: User B attempting to access User A's audit details
    console.log('\nTest 7: Direct IDOR Check (User B accessing User A audit by ID)');
    const idorRes = await axios.get(`${BASE_URL}/api/audits/${auditId}`, {
      headers: { 
        Authorization: `Bearer ${tokenB}`,
        Cookie: cookieB
      },
      validateStatus: () => true
    });
    assert(idorRes.status === 403, `Access denied with 403 for unauthorized audit (got ${idorRes.status})`);

    // 8. User A Login Test
    console.log('\nTest 8: Login Flow');
    const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: userAEmail,
      password: 'Password123!'
    }, { 
      headers: { Cookie: cookieA },
      validateStatus: () => true 
    });
    assert(loginRes.status === 200, 'Login succeeded with 200');
    assert(Boolean(loginRes.data.token), 'Login returned token');

    // 9. Logout Test
    console.log('\nTest 9: Logout Flow');
    const logoutRes = await axios.post(`${BASE_URL}/api/auth/logout`, {}, {
      headers: { 
        Authorization: `Bearer ${tokenA}`,
        Cookie: cookieA
      },
      validateStatus: () => true
    });
    assert(logoutRes.status === 200, 'Logout returned 200');

    // After logout, tokenA should be invalid (returns 401)
    const afterLogoutRes = await axios.get(`${BASE_URL}/api/audits`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      validateStatus: () => true
    });
    assert(afterLogoutRes.status === 401, `GET /api/audits after logout returns 401 (got ${afterLogoutRes.status})`);

    // 10. Dedicated Admin Login & Access Test
    const adminLoginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: process.env.ADMIN_USERNAME || 'PUJA',
      password: process.env.ADMIN_PASSWORD
    }, { validateStatus: () => true });
    assert(adminLoginRes.status === 200, 'Admin login succeeded');
    const adminToken = adminLoginRes.data.token;
    const adminCookie = extractCookies(adminLoginRes);
    assert(adminLoginRes.data.user.role === 'admin', 'User role is admin');

    const adminAuditsRes = await axios.get(`${BASE_URL}/api/audits`, {
      headers: { 
        Authorization: `Bearer ${adminToken}`,
        Cookie: adminCookie
      },
      validateStatus: () => true
    });
    assert(adminAuditsRes.status === 200, 'Admin can view all audits');
    assert(adminAuditsRes.data.audits.length >= 1, 'Admin sees audits across all users');

    // 11. PDF Report Generation Test
    console.log('\nTest 11: PDF Report Generation');
    const pdfRes = await axios.post(`${BASE_URL}/api/reports/pdf/${auditId}`, {}, {
      headers: { 
        Authorization: `Bearer ${adminToken}`,
        Cookie: adminCookie
      },
      validateStatus: () => true
    });
    assert(pdfRes.status === 200 && pdfRes.data.success, 'PDF report generated successfully');
    if (pdfRes.data?.report?.filename) {
      const downloadRes = await axios.get(`${BASE_URL}/api/reports/download/${pdfRes.data.report.filename}`, {
        headers: { 
          Authorization: `Bearer ${adminToken}`,
          Cookie: adminCookie
        },
        validateStatus: () => true
      });
      assert(downloadRes.status === 200, 'PDF report download works with 200');
    }

    // 12. Excel Report Generation Test
    console.log('\nTest 12: Excel Report Generation');
    const excelRes = await axios.post(`${BASE_URL}/api/reports/excel/${auditId}`, {}, {
      headers: { 
        Authorization: `Bearer ${adminToken}`,
        Cookie: adminCookie
      },
      validateStatus: () => true
    });
    assert(excelRes.status === 200 && excelRes.data.success, 'Excel report generated successfully');

    // 13. Homepage Loading Test
    console.log('\nTest 13: Homepage Static & UI Load');
    const homeRes = await axios.get(`${BASE_URL}/`, { validateStatus: () => true });
    assert(homeRes.status === 200, 'Homepage loaded with status 200');
    assert(homeRes.data.includes('SEO Audit Platform'), 'Homepage contains title');

    console.log(`\n========================================`);
    console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log(`========================================\n`);

    if (failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error('Fatal test runner error:', err);
    process.exit(1);
  }
}

runTests();
