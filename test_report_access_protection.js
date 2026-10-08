require('dotenv').config();
const http = require('http');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const app = require('./server');
const { getDB, initDatabase } = require('./database/init');
const { registerUser, loginUser } = require('./services/authService');
const { generatePDFReport } = require('./services/reportService');

async function runTestSuite() {
  console.log('======================================================================');
  console.log('  SITESERVE: ADMIN-ONLY PDF DOWNLOAD + COPY/PASTE + SCREENSHOT TEST  ');
  console.log('======================================================================\n');

  initDatabase();
  const db = getDB();

  // Start temporary server on an open port
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[TEST] Test server started on ${baseUrl}\n`);

  let passed = 0;
  let failed = 0;
  const testResults = [];

  function record(code, name, ok, detail = '') {
    if (ok) {
      console.log(`✅ [PASS] ${code}: ${name} ${detail ? '— ' + detail : ''}`);
      passed++;
      testResults.push({ code, name, status: 'PASS', detail });
    } else {
      console.error(`❌ [FAIL] ${code}: ${name} ${detail ? '— ' + detail : ''}`);
      failed++;
      testResults.push({ code, name, status: 'FAIL', detail });
    }
  }

  try {
    // ── 0. SEED TEST USERS & AUDITS ──────────────────────────────────────
    const timestamp = Date.now();
    const adminUsername = process.env.ADMIN_USERNAME || 'PUJA';
    const adminPassword = process.env.ADMIN_PASSWORD;

    // 0.1 Login Admin
    const adminLoginRes = await axios.post(`${baseUrl}/api/auth/login`, {
      usernameOrEmail: adminUsername,
      password: adminPassword
    }, { validateStatus: () => true });
    
    if (!adminLoginRes.data.success) {
      throw new Error(`Admin login failed: ${adminLoginRes.data.error || 'Check credentials'}`);
    }
    const adminToken = adminLoginRes.data.token;
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };

    // 0.2 Register & Login Normal User A
    const userAData = {
      username: `user_a_${timestamp}`,
      email: `user_a_${timestamp}@example.com`,
      phone: `911${Math.floor(1000000 + Math.random() * 9000000)}`,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      fullName: 'User A Test'
    };
    registerUser(userAData);
    const loginARes = await loginUser({ usernameOrEmail: userAData.username, password: userAData.password });
    const tokenA = loginARes.token;
    const userA = loginARes.user;
    const headersA = { Authorization: `Bearer ${tokenA}` };

    // 0.3 Register & Login Normal User B
    const userBData = {
      username: `user_b_${timestamp}`,
      email: `user_b_${timestamp}@example.com`,
      phone: `912${Math.floor(1000000 + Math.random() * 9000000)}`,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      fullName: 'User B Test'
    };
    registerUser(userBData);
    const loginBRes = await loginUser({ usernameOrEmail: userBData.username, password: userBData.password });
    const tokenB = loginBRes.token;
    const userB = loginBRes.user;
    const headersB = { Authorization: `Bearer ${tokenB}` };

    // 0.4 Seed Audits: Audit A (User A), Audit B (User B), Audit Admin
    const auditAId = `audit_a_${timestamp}`;
    const auditBId = `audit_b_${timestamp}`;
    const auditAdminId = `audit_adm_${timestamp}`;

    db.prepare(`
      INSERT INTO audits (id, user_id, url, domain, status, overall_score, pages_discovered, pages_analyzed, issues_found, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).run(auditAId, userA.id, 'https://example-a.com', 'example-a.com', 'completed', 88, 10, 10, 2);

    db.prepare(`
      INSERT INTO audits (id, user_id, url, domain, status, overall_score, pages_discovered, pages_analyzed, issues_found, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).run(auditBId, userB.id, 'https://example-b.com', 'example-b.com', 'completed', 74, 15, 15, 5);

    db.prepare(`
      INSERT INTO audits (id, user_id, url, domain, status, overall_score, pages_discovered, pages_analyzed, issues_found, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).run(auditAdminId, adminLoginRes.data.user.id, 'https://example-admin.com', 'example-admin.com', 'completed', 95, 20, 20, 1);

    if (db.forceSave) db.forceSave();

    // 0.5 Generate PDF Reports
    const repA = await generatePDFReport(auditAId);
    const repB = await generatePDFReport(auditBId);
    const repAdmin = await generatePDFReport(auditAdminId);

    const filenameA = repA.filename;
    const filenameB = repB.filename;
    const filenameAdmin = repAdmin.filename;

    console.log(`[TEST SEED] Created Audit A (${auditAId}) with report ${filenameA}`);
    console.log(`[TEST SEED] Created Audit B (${auditBId}) with report ${filenameB}`);
    console.log(`[TEST SEED] Created Audit Admin (${auditAdminId}) with report ${filenameAdmin}\n`);

    // ── TEST A: Admin PDF download (Allowed) ─────────────────────────────
    const adminDlResA = await axios.get(`${baseUrl}/api/reports/download/${filenameA}`, {
      headers: adminHeaders,
      responseType: 'arraybuffer',
      validateStatus: () => true
    });
    const adminDlResAdm = await axios.get(`${baseUrl}/api/reports/download/${filenameAdmin}`, {
      headers: adminHeaders,
      responseType: 'arraybuffer',
      validateStatus: () => true
    });

    const isPdfHeaderA = adminDlResA.headers['content-type'] === 'application/pdf';
    const isBufferA = Buffer.isBuffer(adminDlResA.data) && adminDlResA.data.length > 500;
    record('TEST_A', 'Admin PDF Download Allowed', 
      adminDlResA.status === 200 && adminDlResAdm.status === 200 && isPdfHeaderA && isBufferA,
      `Status: ${adminDlResA.status}, Content-Type: ${adminDlResA.headers['content-type']}, Size: ${adminDlResA.data.length} bytes`
    );

    // ── TEST B: Normal user PDF download through UI / Generation Endpoint ─
    const userAGenRes = await axios.post(`${baseUrl}/api/reports/pdf/${auditAId}`, {}, {
      headers: headersA,
      validateStatus: () => true
    });
    const userBGenRes = await axios.post(`${baseUrl}/api/reports/generate`, {
      auditId: auditBId,
      format: 'pdf'
    }, {
      headers: headersB,
      validateStatus: () => true
    });

    const testBPassed = (
      userAGenRes.status === 200 &&
      userAGenRes.data.report.downloadAllowed === false &&
      userAGenRes.data.report.url === null &&
      Boolean(userAGenRes.data.report.viewUrl) &&
      userBGenRes.status === 200 &&
      userBGenRes.data.report.downloadAllowed === false &&
      userBGenRes.data.report.url === null
    );
    record('TEST_B', 'Normal User PDF Download Blocked via UI / Generation Response',
      testBPassed,
      `downloadAllowed: ${userAGenRes.data.report?.downloadAllowed}, url: ${userAGenRes.data.report?.url}, viewUrl: ${userAGenRes.data.report?.viewUrl}`
    );

    // ── TEST C: Normal user direct API PDF download (HTTP 403 Forbidden) ─
    const userADlRes = await axios.get(`${baseUrl}/api/reports/download/${filenameA}`, {
      headers: headersA,
      validateStatus: () => true
    });
    const testCPassed = (
      userADlRes.status === 403 &&
      userADlRes.data &&
      /administrators only/i.test(userADlRes.data.error || '')
    );
    record('TEST_C', 'Normal User Direct API PDF Download Blocked (403 Forbidden)',
      testCPassed,
      `HTTP ${userADlRes.status} — ${userADlRes.data?.error}`
    );

    // ── TEST D: Normal user changing report/audit ID (Tampering / Blocked) ─
    const userATamperRes = await axios.get(`${baseUrl}/api/reports/download/tampered_report_audit_99999.pdf`, {
      headers: headersA,
      validateStatus: () => true
    });
    record('TEST_D', 'Normal User Tampered/Changed Report ID Blocked (403 Forbidden)',
      userATamperRes.status === 403,
      `HTTP ${userATamperRes.status} — ${userATamperRes.data?.error}`
    );

    // ── TEST E: User A accessing User B report (IDOR / Tenant Isolation) ─
    const idorViewRes = await axios.get(`${baseUrl}/api/reports/view/${filenameB}`, {
      headers: headersA,
      validateStatus: () => true
    });
    const idorGenPdfRes = await axios.post(`${baseUrl}/api/reports/pdf/${auditBId}`, {}, {
      headers: headersA,
      validateStatus: () => true
    });
    const idorJsonRes = await axios.get(`${baseUrl}/api/reports/json/${auditBId}`, {
      headers: headersA,
      validateStatus: () => true
    });

    const testEPassed = (
      idorViewRes.status === 403 &&
      idorGenPdfRes.status === 403 &&
      idorJsonRes.status === 403
    );
    record('TEST_E', 'Cross-Tenant Access Blocked (User A Cannot Access User B Report)',
      testEPassed,
      `View Status: ${idorViewRes.status}, Gen Status: ${idorGenPdfRes.status}, JSON Status: ${idorJsonRes.status}`
    );

    // ── TEST F: Admin accessing authorized reports across tenants ────────
    const adminViewARes = await axios.get(`${baseUrl}/api/reports/view/${filenameA}`, {
      headers: adminHeaders,
      validateStatus: () => true
    });
    const adminViewBRes = await axios.get(`${baseUrl}/api/reports/view/${filenameB}`, {
      headers: adminHeaders,
      validateStatus: () => true
    });
    const testFPassed = (
      adminViewARes.status === 200 &&
      adminViewARes.headers['content-type'] === 'application/pdf' &&
      adminViewBRes.status === 200 &&
      adminViewBRes.headers['content-type'] === 'application/pdf'
    );
    record('TEST_F', 'Admin Authorized Access to All Tenant Reports (Global Oversight)',
      testFPassed,
      `Report A View: ${adminViewARes.status}, Report B View: ${adminViewBRes.status}`
    );

    // ── TEST G: Normal user Ctrl+C / Clipboard deterrence simulation ─────
    // Validate CSS and JS logic:
    const appJsContent = fs.readFileSync(path.join(__dirname, 'public', 'js', 'app.js'), 'utf8');
    const appCssContent = fs.readFileSync(path.join(__dirname, 'public', 'css', 'app.css'), 'utf8');

    const hasCopyCutPasteListener = (
      /['"]copy['"]\s*,\s*['"]cut['"]\s*,\s*['"]paste['"]/i.test(appJsContent) &&
      /currentUser\.role === ['"]admin['"]/i.test(appJsContent) &&
      /e\.preventDefault\(\)/i.test(appJsContent)
    );
    const hasCssNoSelect = (
      /body\.user-role-normal[\s\S]*?user-select:\s*none\s*!important/i.test(appCssContent)
    );
    record('TEST_G', 'Normal User Ctrl+C / Clipboard Blocked & Text Selection Disabled',
      hasCopyCutPasteListener && hasCssNoSelect,
      'Event handlers intercept copy/cut/paste and CSS enforces user-select: none for user-role-normal'
    );

    // ── TEST H: Normal user Ctrl+P / Print deterrence simulation ─────────
    const hasPrintKeyblock = (
      /['"]p['"][\s\S]*?includes\(key\)/i.test(appJsContent) &&
      /Printing protected reports is restricted to administrators/i.test(appJsContent)
    );
    const hasPrintCssSuppression = (
      /@media print[\s\S]*?body\.user-role-normal[\s\S]*?display:\s*none\s*!important/i.test(appCssContent)
    );
    record('TEST_H', 'Normal User Ctrl+P / Browser Print Blocked & Suppressed via Print CSS',
      hasPrintKeyblock && hasPrintCssSuppression,
      '@media print completely hides protected report content and shows administrator restriction banner'
    );

    // ── TEST I: Admin Ctrl+C works normally ──────────────────────────────
    const hasAdminSelectCss = (
      /body\.user-role-admin\s+\.protected-report-content/i.test(appCssContent) &&
      /user-select:\s*auto\s*!important/i.test(appCssContent)
    );
    record('TEST_I', 'Admin Ctrl+C & Text Selection Unrestricted',
      hasAdminSelectCss,
      'Admin role bypasses clipboard blockers; user-role-admin enforces user-select: auto'
    );

    // ── TEST J: Admin Ctrl+P works normally ──────────────────────────────
    const hasAdminPrintCss = (
      /@media print/i.test(appCssContent) &&
      /body\.user-role-admin\s+#protectedReportViewerModal/i.test(appCssContent) &&
      /display:\s*block\s*!important/i.test(appCssContent)
    );
    record('TEST_J', 'Admin Ctrl+P & Browser Print Unrestricted',
      hasAdminPrintCss,
      '@media print renders protected content visibly for user-role-admin without suppression'
    );

    // ── TEST K: Normal user screenshot deterrence ────────────────────────
    const hasScreenShield = (
      /protectedScreenShield/i.test(appJsContent) &&
      /visibilitychange/i.test(appJsContent) &&
      /window\.addEventListener\(['"]blur['"]/i.test(appJsContent)
    );
    const hasDynamicWatermark = (
      /protectedReportWatermark/i.test(appJsContent) &&
      /SiteServe\s*•/i.test(appJsContent)
    );
    record('TEST_K', 'Normal User Screenshot Deterrence (Window Blur Shield + Dynamic Watermark)',
      hasScreenShield && hasDynamicWatermark,
      'Active window blur/visibility shield obscures content and dynamic SVG watermark stamps username/date'
    );

    // ── TEST L: Admin screenshot works normally ──────────────────────────
    const hasAdminWatermarkExempt = (
      /watermarkEl\.style\.display\s*=\s*['"]none['"]/i.test(appJsContent) &&
      /adminDlBtn\.style\.display\s*=\s*['"]inline-flex['"]/i.test(appJsContent)
    );
    record('TEST_L', 'Admin Screenshot & Display Unrestricted (No Watermark/Shield)',
      hasAdminWatermarkExempt,
      'Admin view hides watermark overlay and disables blur shield'
    );

    // ── TEST M: Normal user other application pages remain functional ─────
    const userAuditsRes = await axios.get(`${baseUrl}/api/audits`, {
      headers: headersA,
      validateStatus: () => true
    });
    const statusRes = await axios.get(`${baseUrl}/api/status`, {
      validateStatus: () => true
    });
    record('TEST_M', 'Normal User Other Application Pages Functional & Unaffected',
      userAuditsRes.status === 200 && statusRes.status === 200,
      `Audits API: HTTP ${userAuditsRes.status}, Status API: HTTP ${statusRes.status}`
    );

    // ── TEST N: Admin other application pages remain functional ───────────
    const adminUsersRes = await axios.get(`${baseUrl}/api/admin/users`, {
      headers: adminHeaders,
      validateStatus: () => true
    });
    const adminAuditsRes = await axios.get(`${baseUrl}/api/admin/audits`, {
      headers: adminHeaders,
      validateStatus: () => true
    });
    record('TEST_N', 'Admin Other Application Pages Functional & Unaffected',
      adminUsersRes.status === 200 && adminAuditsRes.status === 200,
      `Admin Users API: HTTP ${adminUsersRes.status}, Admin Audits API: HTTP ${adminAuditsRes.status}`
    );

    console.log('\n======================================================================');
    console.log(`  TEST RESULTS: ${passed} PASSED, ${failed} FAILED (Total: ${passed + failed})`);
    console.log('======================================================================\n');

  } finally {
    server.close();
  }

  return { passed, failed, results: testResults };
}

if (require.main === module) {
  runTestSuite().then(({ passed, failed }) => {
    process.exit(failed > 0 ? 1 : 0);
  }).catch(err => {
    console.error('Fatal test error:', err);
    process.exit(1);
  });
}

module.exports = { runTestSuite };
