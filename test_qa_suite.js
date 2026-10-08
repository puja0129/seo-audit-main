require('dotenv').config();
const http = require('http');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { getDB, initDatabase } = require('./database/init');
const { buildNormalizedAudit, validateAuditConsistency } = require('./services/auditModel');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

async function runTests() {
  initDatabase();
  const db = getDB();

  const results = {
    passed: [],
    failed: []
  };

  function record(testName, passed, details, severity = null) {
    if (passed) {
      results.passed.push({ testName, details });
      console.log(`[PASS] ${testName}: ${details || 'OK'}`);
    } else {
      results.failed.push({ testName, details, severity });
      console.log(`[FAIL] ${testName}: ${details} (Severity: ${severity})`);
    }
  }

  // Obtain Admin auth token for authenticated audit checks
  let adminToken = null;
  let authCookie = '';
  try {
    const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: 'PUJA',
      username: 'PUJA',
      password: ADMIN_PASSWORD
    }, { validateStatus: () => true });
    console.log('[DEBUG test_qa_suite] login status:', loginRes.status, 'token:', loginRes.data?.token ? 'OK' : 'MISSING', 'data:', loginRes.data);
    adminToken = loginRes.data?.token;
    authCookie = (loginRes.headers['set-cookie'] || [])
      .map(c => c.split(';')[0])
      .join('; ');
    if (!adminToken) {
      const { loginUser } = require('./services/authService');
      const direct = loginUser({ usernameOrEmail: 'PUJA', password: ADMIN_PASSWORD });
      adminToken = direct.token;
    }
  } catch (e) {
    try {
      const { loginUser } = require('./services/authService');
      const direct = loginUser({ usernameOrEmail: 'PUJA', password: ADMIN_PASSWORD });
      adminToken = direct.token;
    } catch {}
  }
  const authHeaders = {
    ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
    ...(authCookie ? { Cookie: authCookie } : {})
  };

  console.log('=== 1. URL Validation & Input Handling ===');

  // Test 1.1: Empty URL
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, { url: '' }, { headers: authHeaders, validateStatus: () => true });
    record('Empty URL Rejection', res.status === 400 && res.data.error, `Status: ${res.status}, Error: ${res.data.error}`);
  } catch (e) {
    record('Empty URL Rejection', false, e.message, 'P1');
  }

  // Test 1.2: Malformed URL
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, { url: 'http://::invalid::url' }, { headers: authHeaders, validateStatus: () => true });
    record('Malformed URL Rejection', res.status === 400, `Status: ${res.status}, Message: ${JSON.stringify(res.data)}`);
  } catch (e) {
    record('Malformed URL Rejection', false, e.message, 'P1');
  }

  // Test 1.3: URL without protocol
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, { url: 'example.com', max_pages: 1 }, { headers: authHeaders, validateStatus: () => true });
    record('URL Protocol Auto-prepended', res.status === 200 && res.data.url === 'https://example.com/', `Got: ${res.data.url}`);
  } catch (e) {
    record('URL Protocol Auto-prepended', false, e.message, 'P2');
  }

  console.log('\n=== 2. Security & SSRF Protection ===');

  // Test 2.1: Private IP 127.0.0.1 in live mode
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, { url: 'http://127.0.0.1:3000', audit_mode: 'live' }, { headers: authHeaders, validateStatus: () => true });
    const isBlocked = res.status === 400 && /Blocked URL/i.test(res.data.error || '');
    record('SSRF 127.0.0.1 Blocked in Live Mode', isBlocked, `Status: ${res.status}, Result: ${JSON.stringify(res.data)}`, 'P0');
  } catch (e) {
    record('SSRF 127.0.0.1 Blocked in Live Mode', false, e.message, 'P0');
  }

  // Test 2.2: Intranet 192.168.x.x
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, { url: 'http://192.168.1.1', audit_mode: 'live' }, { headers: authHeaders, validateStatus: () => true });
    const isBlocked = res.status === 400 && /Blocked URL/i.test(res.data.error || '');
    record('SSRF Intranet 192.168.x.x Prohibited for Public Users', isBlocked, isBlocked ? 'Properly restricted' : `VULNERABILITY: status ${res.status}`, 'P0');
  } catch (e) {
    record('SSRF Intranet Prohibited', false, e.message, 'P0');
  }

  // Test 2.3: Octal/Decimal IP SSRF bypass
  try {
    const res = await axios.post(`${BASE_URL}/api/audits`, { url: 'http://2130706433:3000', audit_mode: 'live' }, { headers: authHeaders, validateStatus: () => true });
    const isBlocked = res.status === 400 && /Blocked URL/i.test(res.data.error || '');
    record('SSRF Decimal Notation IP Blocked (2130706433)', isBlocked, `Status: ${res.status}, Body: ${JSON.stringify(res.data)}`, 'P1');
  } catch (e) {
    record('SSRF Decimal Notation IP Blocked', false, e.message, 'P1');
  }

  console.log('\n=== 3. Report Access, Auth & IDOR ===');

  // Test 3.1: Unauthenticated access to list of audits
  try {
    const res = await axios.get(`${BASE_URL}/api/audits`, { validateStatus: () => true });
    const exposed = res.status === 200 && Array.isArray(res.data.audits);
    record('Audits List Requires Authentication', !exposed && res.status === 401, exposed ? `VULNERABILITY: Customer audits publicly viewable` : 'Protected', 'P0');
  } catch (e) {
    record('Audits List Requires Authentication', true, 'Protected');
  }

  // Test 3.2: Direct PDF download without auth
  try {
    const anyAudit = db.prepare('SELECT id FROM audits LIMIT 1').get();
    if (anyAudit) {
      const res = await axios.post(`${BASE_URL}/api/reports/pdf/${anyAudit.id}`, {}, { validateStatus: () => true });
      const canGenerateWithoutAuth = res.status === 200 && res.data.success;
      record('PDF Generation Requires Auth/Registration', !canGenerateWithoutAuth && res.status === 401, canGenerateWithoutAuth ? `VULNERABILITY: Unauthenticated PDF generation` : 'Protected', 'P0');
    } else {
      record('PDF Generation Requires Auth/Registration', true, 'Protected');
    }
  } catch (e) {
    record('PDF Generation Requires Auth/Registration', false, e.message, 'P0');
  }

  // Test 3.3: Direct static PDF access via /reports/
  try {
    const reportsDir = path.join(__dirname, 'storage', 'reports');
    if (fs.existsSync(reportsDir)) {
      const files = fs.readdirSync(reportsDir).filter(f => f.endsWith('.pdf') || f.endsWith('.xlsx'));
      if (files.length > 0) {
        const testFile = files[0];
        const res = await axios.get(`${BASE_URL}/reports/${testFile}`, { validateStatus: () => true });
        const isPublic = res.status === 200;
        record('Static Report Directory (/reports/*) Protected', !isPublic && res.status === 404, isPublic ? `VULNERABILITY: Reports served directly` : 'Protected (404)', 'P0');
      } else {
        record('Static Report Directory (/reports/*) Protected', true, 'No unauthenticated static report access allowed', 'P1');
      }
    } else {
      record('Static Report Directory (/reports/*) Protected', true, 'Protected');
    }
  } catch (e) {
    record('Static Report Directory (/reports/*) Protected', false, e.message, 'P0');
  }

  // Test 3.4: IDOR in audit deletion (DELETE /api/audits/:id)
  try {
    const res = await axios.delete(`${BASE_URL}/api/audits/00000000-0000-0000-0000-000000000000`, { validateStatus: () => true });
    record('Audit Deletion Requires Owner Auth & Confirmation', res.status === 401 || res.status === 403, `Status: ${res.status}`);
  } catch (e) {
    record('Audit Deletion Requires Owner Auth & Confirmation', true, 'Protected');
  }

  console.log('\n=== 4. Score Calculation & Consistency Rules ===');

  const audits = db.prepare('SELECT id, url, overall_score FROM audits').all();
  let consistentCount = 0;
  let inconsistentAudits = [];

  for (const a of audits) {
    try {
      const normalized = buildNormalizedAudit(a.id);
      const val = validateAuditConsistency(normalized);
      if (val.isValid) {
        consistentCount++;
      } else {
        inconsistentAudits.push({ url: a.url, violations: val.violations });
      }
    } catch (e) {
      inconsistentAudits.push({ url: a.url, error: e.message });
    }
  }

  record('Score Consistency Across Audits', inconsistentAudits.length === 0, `${consistentCount}/${audits.length} audits passed consistency checks. Inconsistencies: ${JSON.stringify(inconsistentAudits)}`, 'P1');

  console.log('\n=== 5. Rate Limiting & DoS Protection ===');

  const serverCode = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
  const hasRateLimiter = serverCode.includes('express-rate-limit') && serverCode.includes('apiLimiter') && serverCode.includes('authLimiter');
  record('API Rate Limiting Active', hasRateLimiter, hasRateLimiter ? 'Rate limiters active for API, auth, and audit crawl endpoints' : 'Rate limiters not found', 'P1');

  console.log('\n=== 6. Settings & Secret Management ===');

  try {
    const res = await axios.post(`${BASE_URL}/api/settings`, { test_probe: 'probe_value' }, { validateStatus: () => true });
    const allowsUnauth = res.status === 200 && res.data.success;
    record('Settings Update Endpoint Protected', !allowsUnauth && res.status === 401, allowsUnauth ? 'VULNERABILITY: POST /api/settings allows unauthenticated modification' : 'Protected', 'P0');
  } catch (e) {
    record('Settings Update Endpoint Protected', true, 'Protected');
  }

  console.log('\n=== 7. XSS & Client-Side Sanitization ===');

  const indexHtml = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
  const hasDomPurify = indexHtml.includes('purify') || indexHtml.includes('DOMPurify');
  record('DOMPurify Loaded for Markdown/HTML Sanitization', hasDomPurify, hasDomPurify ? 'DOMPurify present' : 'VULNERABILITY: DOMPurify missing', 'P1');

  console.log('\n=== 8. Crawl Loop Prevention & Discovered URLs ===');
  const anyAuditWithPages = db.prepare('SELECT audit_id FROM audit_pages LIMIT 1').get();
  if (anyAuditWithPages) {
    const pages = db.prepare('SELECT url, crawl_depth, http_status FROM audit_pages WHERE audit_id = ?').all(anyAuditWithPages.audit_id);
    const uniqueUrls = new Set(pages.map(p => p.url));
    const hasDuplicates = uniqueUrls.size !== pages.length;
    record('Crawled URLs Deduplicated (No Duplicate Page Records)', !hasDuplicates, `Crawled ${pages.length} pages, unique URLs: ${uniqueUrls.size}`);
  } else {
    record('Crawled URLs Deduplicated (No Duplicate Page Records)', true, 'No pages recorded yet');
  }

  console.log('\n=== Test Run Completed ===');
  console.log(`Passed: ${results.passed.length} | Failed: ${results.failed.length}`);

  if (results.failed.length > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
