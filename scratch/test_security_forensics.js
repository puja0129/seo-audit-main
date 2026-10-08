require('dotenv').config();
const axios = require('axios');
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

(async () => {
  console.log('========================================================================');
  console.log('  RUNNING FORENSIC SECURITY & AUTHORIZATION TESTS');
  console.log('========================================================================\n');

  const results = [];

  // 1. SSRF Attacks in 'live' audit mode
  console.log('--- 1. SSRF PROTECTION ---');
  const adminLogin = await axios.post(`${BASE_URL}/api/auth/login`, { usernameOrEmail: 'PUJA', password: process.env.ADMIN_PASSWORD });
  const adminToken = adminLogin.data.token;
  const adminHeaders = { Authorization: `Bearer ${adminToken}` };

  const ssrfPayloads = [
    { name: 'Localhost IPv4', url: 'http://127.0.0.1:8080' },
    { name: 'Localhost Hostname', url: 'http://localhost:3000' },
    { name: 'Private IP 192.168.1.1', url: 'http://192.168.1.1' },
    { name: 'Private IP 10.0.0.1', url: 'http://10.0.0.1' },
    { name: 'Decimal Encoded Localhost', url: 'http://2130706433:8080' },
    { name: 'IPv6 Loopback', url: 'http://[::1]:8080' },
    { name: 'Cloud Metadata 169.254.169.254', url: 'http://169.254.169.254' }
  ];

  for (const p of ssrfPayloads) {
    try {
      const res = await axios.post(`${BASE_URL}/api/audits`, {
        url: p.url,
        audit_mode: 'live' // live mode strictly enforces SSRF protection
      }, { headers: adminHeaders, validateStatus: () => true });

      const blocked = res.status === 400 || res.status === 403;
      results.push({ test: `SSRF Blocked: ${p.name}`, expected: 'Blocked (400/403)', actual: `Status ${res.status}: ${res.data?.error}`, pass: blocked });
      console.log(`[SSRF] ${p.name}: ${blocked ? '✅ BLOCKED' : '❌ ALLOWED'} (Status: ${res.status})`);
    } catch (e) {
      console.log(`[SSRF] ${p.name}: Error ${e.message}`);
    }
  }

  // 2. Unauthenticated Access
  console.log('\n--- 2. UNAUTHENTICATED ACCESS ---');
  const protectedEndpoints = [
    { method: 'GET', url: `${BASE_URL}/api/audits` },
    { method: 'POST', url: `${BASE_URL}/api/audits`, body: { url: 'https://example.com' } },
    { method: 'GET', url: `${BASE_URL}/api/reports/some-audit` },
    { method: 'POST', url: `${BASE_URL}/api/reports/pdf/some-audit`, body: {} },
    { method: 'GET', url: `${BASE_URL}/api/admin/users` },
    { method: 'GET', url: `${BASE_URL}/api/growth/leads` },
    { method: 'GET', url: `${BASE_URL}/api/automation/workflows` }
  ];

  for (const ep of protectedEndpoints) {
    const res = await axios({
      method: ep.method,
      url: ep.url,
      data: ep.body,
      validateStatus: () => true
    });
    const pass = res.status === 401 || res.status === 403;
    results.push({ test: `Unauthenticated: ${ep.method} ${ep.url.replace(BASE_URL, '')}`, expected: '401/403', actual: `${res.status}`, pass });
    console.log(`[AUTH] ${ep.method} ${ep.url.replace(BASE_URL, '')}: ${pass ? '✅ BLOCKED (401)' : '❌ ALLOWED (Status ' + res.status + ')'}`);
  }

  // 3. Tenant Isolation / IDOR Test
  console.log('\n--- 3. TENANT ISOLATION / IDOR ---');
  // Register User A
  const uId = Date.now();
  const userARes = await axios.post(`${BASE_URL}/api/auth/register`, {
    username: `userA_${uId}`,
    email: `usera_${uId}@example.com`,
    phone: `+1555123${String(uId).slice(-4)}`,
    password: 'Password123!',
    confirmPassword: 'Password123!'
  });
  const userAToken = userARes.data.token;
  const userACookie = (userARes.headers['set-cookie'] || []).find(c => c.startsWith('seo_device_token='));
  const userAHeaders = { Authorization: `Bearer ${userAToken}`, Cookie: userACookie || '' };

  // Register User B
  const userBRes = await axios.post(`${BASE_URL}/api/auth/register`, {
    username: `userB_${uId}`,
    email: `userb_${uId}@example.com`,
    phone: `+1555987${String(uId).slice(-4)}`,
    password: 'Password123!',
    confirmPassword: 'Password123!'
  });
  const userBToken = userBRes.data.token;
  const userBCookie = (userBRes.headers['set-cookie'] || []).find(c => c.startsWith('seo_device_token='));
  const userBHeaders = { Authorization: `Bearer ${userBToken}`, Cookie: userBCookie || '' };

  // User A launches audit
  const auditRes = await axios.post(`${BASE_URL}/api/audits`, {
    url: 'https://example.com',
    max_pages: 1
  }, { headers: userAHeaders });
  const auditAId = auditRes.data.auditId;

  // User B attempts to access User A's audit
  const idorGet = await axios.get(`${BASE_URL}/api/audits/${auditAId}`, {
    headers: userBHeaders,
    validateStatus: () => true
  });
  const idorBlocked = idorGet.status === 403;
  results.push({ test: 'IDOR: User B cannot view User A audit', expected: '403 Forbidden', actual: `${idorGet.status}`, pass: idorBlocked });
  console.log(`[IDOR] User B GET User A audit: ${idorBlocked ? '✅ 403 FORBIDDEN' : '❌ ' + idorGet.status}`);

  // User B attempts to delete User A's audit
  const idorDel = await axios.delete(`${BASE_URL}/api/audits/${auditAId}`, {
    headers: userBHeaders,
    validateStatus: () => true
  });
  const idorDelBlocked = idorDel.status === 403;
  results.push({ test: 'IDOR: User B cannot delete User A audit', expected: '403 Forbidden', actual: `${idorDel.status}`, pass: idorDelBlocked });
  console.log(`[IDOR] User B DELETE User A audit: ${idorDelBlocked ? '✅ 403 FORBIDDEN' : '❌ ' + idorDel.status}`);

  // User B attempts to access User A's traffic analytics
  const idorAna = await axios.get(`${BASE_URL}/api/analytics/overview/${auditAId}`, {
    headers: userBHeaders,
    validateStatus: () => true
  });
  const idorAnaBlocked = idorAna.status === 403;
  results.push({ test: 'IDOR: User B cannot view User A analytics', expected: '403 Forbidden', actual: `${idorAna.status}`, pass: idorAnaBlocked });
  console.log(`[IDOR] User B GET User A analytics: ${idorAnaBlocked ? '✅ 403 FORBIDDEN' : '❌ ' + idorAna.status}`);

  // User B attempts to download User A's JSON report
  const idorRep = await axios.get(`${BASE_URL}/api/reports/json/${auditAId}`, {
    headers: userBHeaders,
    validateStatus: () => true
  });
  const idorRepBlocked = idorRep.status === 403;
  results.push({ test: 'IDOR: User B cannot download User A report', expected: '403 Forbidden', actual: `${idorRep.status}`, pass: idorRepBlocked });
  console.log(`[IDOR] User B GET User A report: ${idorRepBlocked ? '✅ 403 FORBIDDEN' : '❌ ' + idorRep.status}`);

  // User A creates a private workflow
  const wfRes = await axios.post(`${BASE_URL}/api/automation/workflows`, {
    name: 'User A Private Workflow',
    trigger_type: 'manual'
  }, { headers: userAHeaders });
  const wfAId = wfRes.data?.workflow?.id;

  // User B attempts to access User A's workflow
  const idorWf = await axios.get(`${BASE_URL}/api/automation/workflows/${wfAId}`, {
    headers: userBHeaders,
    validateStatus: () => true
  });
  const idorWfBlocked = idorWf.status === 403;
  results.push({ test: 'IDOR: User B cannot view User A workflow', expected: '403 Forbidden', actual: `${idorWf.status}`, pass: idorWfBlocked });
  console.log(`[IDOR] User B GET User A workflow: ${idorWfBlocked ? '✅ 403 FORBIDDEN' : '❌ ' + idorWf.status}`);

  // User B attempts to access Admin route
  const adminCheck = await axios.get(`${BASE_URL}/api/admin/users`, {
    headers: userBHeaders,
    validateStatus: () => true
  });
  const adminBlocked = adminCheck.status === 403;
  results.push({ test: 'RBAC: Normal user cannot access Admin panel', expected: '403 Forbidden', actual: `${adminCheck.status}`, pass: adminBlocked });
  console.log(`[RBAC] Normal user GET /api/admin/users: ${adminBlocked ? '✅ 403 FORBIDDEN' : '❌ ' + adminCheck.status}`);

  // 4. Token Hardening & Tampering Tests
  console.log('\n--- 4. TOKEN HARDENING & TAMPERING ---');
  const invalidTokenRes = await axios.get(`${BASE_URL}/api/audits`, {
    headers: { Authorization: 'Bearer this_is_a_completely_invalid_token_12345' },
    validateStatus: () => true
  });
  const invalidPass = invalidTokenRes.status === 401;
  results.push({ test: 'Token: Invalid token returns 401', expected: '401', actual: `${invalidTokenRes.status}`, pass: invalidPass });
  console.log(`[TOKEN] Invalid token: ${invalidPass ? '✅ 401 UNAUTHORIZED' : '❌ ' + invalidTokenRes.status}`);

  const tamperedTokenRes = await axios.get(`${BASE_URL}/api/audits`, {
    headers: { Authorization: `Bearer ${userAToken.slice(0, -6)}tamper` },
    validateStatus: () => true
  });
  const tamperedPass = tamperedTokenRes.status === 401;
  results.push({ test: 'Token: Tampered token returns 401', expected: '401', actual: `${tamperedTokenRes.status}`, pass: tamperedPass });
  console.log(`[TOKEN] Tampered token: ${tamperedPass ? '✅ 401 UNAUTHORIZED' : '❌ ' + tamperedTokenRes.status}`);

  // Summary
  const passed = results.filter(r => r.pass).length;
  console.log(`\n========================================================================`);
  console.log(`  SECURITY RESULTS: ${passed}/${results.length} PASSED (${Math.round(passed/results.length*100)}%)`);
  console.log(`========================================================================`);

  require('fs').writeFileSync('scratch/security_test_evidence.json', JSON.stringify(results, null, 2));
})();
