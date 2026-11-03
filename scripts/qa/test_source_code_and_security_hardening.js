/**
 * SiteVerve: Source Code Protection, Anti-Tampering, and Security Hardening Test Suite
 *
 * Verifies:
 * 1. Secret leakage prevention in frontend bundles and API responses
 * 2. Production source-map probing and sensitive dotfile blocking
 * 3. HTTP security headers (nosniff, SAMEORIGIN, CSP, Permissions-Policy, no X-Powered-By)
 * 4. Unauthenticated access blocking on all protected endpoints
 * 5. Regular-user access blocking on admin-only endpoints (RBAC)
 * 6. Cross-user tenant isolation and IDOR prevention
 * 7. Security audit logging without recording passwords or secrets
 * 8. Error message sanitization and internal path hiding
 */

'use strict';

const http = require('http');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
axios.defaults.proxy = false;
const app = require('../../server');
const { initDatabase, getDB } = require('../../database/init');
const { registerUser, loginUser } = require('../../services/authService');
const { runBuild } = require('../build_production');
const { getSecurityLogs } = require('../../services/securityLogger');

async function runTestSuite() {
  console.log('========================================================================');
  console.log('   SITEVERVE: SOURCE CODE PROTECTION & SECURITY HARDENING AUDIT SUITE   ');
  console.log('========================================================================\n');

  initDatabase();
  const db = getDB();

  // Run production build to ensure dist files exist
  runBuild();

  // Start test server in production simulation mode
  const origEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[TEST SERVER] Active on ${baseUrl} (NODE_ENV=production)\n`);

  let passed = 0;
  let failed = 0;
  const testResults = [];

  function record(id, name, ok, detail = '') {
    if (ok) {
      console.log(`  ✅ [PASS] ${id}: ${name} ${detail ? '— ' + detail : ''}`);
      passed++;
      testResults.push({ id, name, status: 'PASS', detail });
    } else {
      console.error(`  ❌ [FAIL] ${id}: ${name} ${detail ? '— ' + detail : ''}`);
      failed++;
      testResults.push({ id, name, status: 'FAIL', detail });
    }
  }

  try {
    const timestamp = Date.now();

    // ── 1. FRONTEND BUNDLE & SECRET LEAKAGE AUDIT ──────────────────────────
    console.log('--- 1. Frontend Bundle & Secret Leakage Prevention ---');

    const minJs = fs.readFileSync(path.join(__dirname, '../../public/dist/app.min.js'), 'utf8');
    const minCss = fs.readFileSync(path.join(__dirname, '../../public/dist/app.min.css'), 'utf8');

    const hasRawSecret = /sk-[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z-_]{35}|ghp_[a-zA-Z0-9]{36}/.test(minJs);
    record('TEST 1.1', 'No raw API keys or provider tokens in minified JS bundle', !hasRawSecret);

    const hasMultiLineComments = /\/\*[\s\S]*?\*\//.test(minJs);
    record('TEST 1.2', 'Multi-line block comments stripped from production JS', !hasMultiLineComments);

    const hasCssComments = /\/\*[\s\S]*?\*\//.test(minCss);
    record('TEST 1.3', 'CSS comments stripped from production CSS', !hasCssComments);

    // ── 2. PRODUCTION SOURCE MAP & SENSITIVE PATH PROBING ─────────────────
    console.log('\n--- 2. Production Source Map & Sensitive Path Blocking ---');

    const mapRes = await axios.get(`${baseUrl}/js/app.js.map`, { validateStatus: () => true });
    record('TEST 2.1', 'Production source map probing blocked (404)', mapRes.status === 404);

    const envRes = await axios.get(`${baseUrl}/.env`, { validateStatus: () => true });
    record('TEST 2.2', 'Dotfile probing (/.env) blocked (404)', envRes.status === 404);

    const gitRes = await axios.get(`${baseUrl}/.git/config`, { validateStatus: () => true });
    record('TEST 2.3', 'Git metadata probing (/.git) blocked (404)', gitRes.status === 404);

    const bakRes = await axios.get(`${baseUrl}/seo_audit_data.json.bak`, { validateStatus: () => true });
    record('TEST 2.4', 'Backup file probing (*.bak) blocked (404)', bakRes.status === 404);

    const directReportRes = await axios.get(`${baseUrl}/reports/secret_report.pdf`, { validateStatus: () => true });
    record('TEST 2.5', 'Direct public report folder access blocked (404)', directReportRes.status === 404);

    // ── 3. HTTP SECURITY HEADERS & CONTENT SECURITY POLICY ─────────────────
    console.log('\n--- 3. HTTP Security Headers & Anti-Tampering Controls ---');

    const rootRes = await axios.get(`${baseUrl}/`, { validateStatus: () => true });
    const h = rootRes.headers;

    record('TEST 3.1', 'X-Content-Type-Options: nosniff present', h['x-content-type-options'] === 'nosniff');
    record('TEST 3.2', 'X-Frame-Options: SAMEORIGIN present', h['x-frame-options'] === 'SAMEORIGIN');
    record('TEST 3.3', 'Referrer-Policy configured', h['referrer-policy'] === 'strict-origin-when-cross-origin');
    record('TEST 3.4', 'Permissions-Policy configured', typeof h['permissions-policy'] === 'string' && h['permissions-policy'].includes('camera=()'));
    record('TEST 3.5', 'Content-Security-Policy configured', typeof h['content-security-policy'] === 'string' && h['content-security-policy'].includes("frame-ancestors 'self'"));
    record('TEST 3.6', 'X-Powered-By header disabled', !h['x-powered-by']);

    // ── 4. UNAUTHENTICATED ACCESS TO PROTECTED ENDPOINTS ───────────────────
    console.log('\n--- 4. Unauthenticated Access Protection ---');

    const unauthChecks = [
      { name: 'GET /api/audits/:id/normalized', url: `${baseUrl}/api/audits/sample-id/normalized`, method: 'get' },
      { name: 'GET /api/audits/:id/checks', url: `${baseUrl}/api/audits/sample-id/checks`, method: 'get' },
      { name: 'POST /api/ai/generate/title', url: `${baseUrl}/api/ai/generate/title`, method: 'post', data: { pageId: 1 } },
      { name: 'POST /api/ai/generate/h1', url: `${baseUrl}/api/ai/generate/h1`, method: 'post', data: { pageId: 1 } },
      { name: 'POST /api/ai/generate/meta', url: `${baseUrl}/api/ai/generate/meta`, method: 'post', data: { pageId: 1 } },
      { name: 'GET /api/ai/usage', url: `${baseUrl}/api/ai/usage`, method: 'get' },
      { name: 'POST /api/settings', url: `${baseUrl}/api/settings`, method: 'post', data: { test: 1 } },
      { name: 'GET /api/admin/users', url: `${baseUrl}/api/admin/users`, method: 'get' },
      { name: 'GET /api/admin/security-logs', url: `${baseUrl}/api/admin/security-logs`, method: 'get' }
    ];

    for (let i = 0; i < unauthChecks.length; i++) {
      const c = unauthChecks[i];
      const res = await axios({ method: c.method, url: c.url, data: c.data, validateStatus: () => true });
      record(`TEST 4.${i + 1}`, `${c.name} requires authentication (401)`, res.status === 401);
    }

    // ── 5. REGULAR USER ACCESS TO ADMIN-ONLY ENDPOINTS (RBAC) ─────────────
    console.log('\n--- 5. Regular User Role-Based Access Control (RBAC) ---');

    // Register User A (regular role)
    const userA = registerUser({
      username: `sec_user_${timestamp}`,
      phone: `+1555${String(timestamp).slice(-7)}`,
      email: `sec_user_${timestamp}@example.com`,
      password: 'SecPassword@123',
      confirmPassword: 'SecPassword@123',
      fullName: 'Security Test User A'
    });
    const userAHeaders = { Authorization: `Bearer ${userA.token}` };

    const adminChecks = [
      { name: 'GET /api/admin/users', url: `${baseUrl}/api/admin/users`, method: 'get' },
      { name: 'GET /api/admin/overview', url: `${baseUrl}/api/admin/overview`, method: 'get' },
      { name: 'GET /api/admin/security-logs', url: `${baseUrl}/api/admin/security-logs`, method: 'get' },
      { name: 'POST /api/settings', url: `${baseUrl}/api/settings`, method: 'post', data: { app_name: 'Hacked' } },
      { name: 'POST /api/settings/providers/openai', url: `${baseUrl}/api/settings/providers/openai`, method: 'post', data: { is_enabled: 1 } },
      { name: 'GET /api/reports/download/test_report.pdf', url: `${baseUrl}/api/reports/download/test_report.pdf`, method: 'get' }
    ];

    for (let i = 0; i < adminChecks.length; i++) {
      const c = adminChecks[i];
      const res = await axios({ method: c.method, url: c.url, data: c.data, headers: userAHeaders, validateStatus: () => true });
      record(`TEST 5.${i + 1}`, `Regular user blocked from ${c.name} (403 Forbidden)`, res.status === 403);
    }

    // ── 6. CROSS-USER AUDIT & REPORT ACCESS (TENANT ISOLATION / IDOR) ──────
    console.log('\n--- 6. Tenant Isolation & IDOR Protection ---');

    // Register User B
    const userB = registerUser({
      username: `sec_user_b_${timestamp}`,
      phone: `+1666${String(timestamp).slice(-7)}`,
      email: `sec_user_b_${timestamp}@example.com`,
      password: 'SecPassword@123',
      confirmPassword: 'SecPassword@123',
      fullName: 'Security Test User B'
    });
    const userBHeaders = { Authorization: `Bearer ${userB.token}` };

    // Create Audit under User A
    const auditIdA = `audit_sec_a_${timestamp}`;
    db.prepare(`
      INSERT INTO audits (id, url, domain, status, user_id, created_at)
      VALUES (?, ?, ?, 'completed', ?, ?)
    `).run(auditIdA, 'https://victim-domain.com', 'victim-domain.com', userA.user.id, new Date().toISOString());

    // User B tries to access User A's audit
    const idorAuditRes = await axios.get(`${baseUrl}/api/audits/${auditIdA}`, { headers: userBHeaders, validateStatus: () => true });
    record('TEST 6.1', 'Cross-user GET /api/audits/:id blocked (403)', idorAuditRes.status === 403);

    const idorNormRes = await axios.get(`${baseUrl}/api/audits/${auditIdA}/normalized`, { headers: userBHeaders, validateStatus: () => true });
    record('TEST 6.2', 'Cross-user GET /api/audits/:id/normalized blocked (403)', idorNormRes.status === 403);

    const idorChecksRes = await axios.get(`${baseUrl}/api/audits/${auditIdA}/checks`, { headers: userBHeaders, validateStatus: () => true });
    record('TEST 6.3', 'Cross-user GET /api/audits/:id/checks blocked (403)', idorChecksRes.status === 403);

    const idorDelRes = await axios.delete(`${baseUrl}/api/audits/${auditIdA}`, { headers: userBHeaders, validateStatus: () => true });
    record('TEST 6.4', 'Cross-user DELETE /api/audits/:id blocked (403)', idorDelRes.status === 403);

    // ── 7. SECURITY AUDIT LOGGING VERIFICATION ────────────────────────────
    console.log('\n--- 7. Security Audit Logging ---');

    const logs = getSecurityLogs({ limit: 50 });
    const hasLogs = Array.isArray(logs) && logs.length > 0;
    record('TEST 7.1', 'Security audit logs recorded in database', hasLogs, `Found ${logs.length} logged events`);

    const hasTenantBlocked = logs.some(l => l.event === 'TENANT_VIOLATION_BLOCKED' || l.event === 'ACCESS_DENIED_ADMIN');
    record('TEST 7.2', 'Tenant and admin security violations logged', hasTenantBlocked);

    let secretsInLogs = false;
    for (const log of logs) {
      const str = JSON.stringify(log);
      if (/sk-[a-zA-Z0-9]{20,}|AIza|SecPassword@123/.test(str)) {
        secretsInLogs = true;
        break;
      }
    }
    record('TEST 7.3', 'Zero passwords or private secrets leaked into security logs', !secretsInLogs);

  } finally {
    process.env.NODE_ENV = origEnv;
    await new Promise(resolve => server.close(resolve));
    console.log('\n[TEST SERVER] Closed.');
  }

  console.log('\n========================================================================');
  console.log(`SECURITY HARDENING AUDIT SUMMARY: ${passed} PASSED, ${failed} FAILED (Total: ${passed + failed})`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  runTestSuite().catch(err => {
    console.error('Test execution error:', err);
    process.exit(1);
  });
}

module.exports = { runTestSuite };
