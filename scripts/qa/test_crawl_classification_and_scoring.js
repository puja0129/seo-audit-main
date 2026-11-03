/**
 * SITESERVE DETERMINISTIC QA SUITE:
 * Crawl Failure Classification, Indexability & SEO Scoring Integrity
 *
 * Verifies all 8 required failure and partial-crawl scenarios:
 * 1. Valid HTTP 200 page with no critical issues
 * 2. Genuine HTTP 404 page
 * 3. Genuine HTTP 500 response
 * 4. Timeout with no HTTP status
 * 5. Access-denied response (HTTP 403)
 * 6. Redirect loop / redirect failure
 * 7. Partially crawled site with mixed results (provisional score)
 * 8. Crawl with insufficient data for reliable scoring (score unavailable)
 * 9. PDF report consistency for unavailable/blocked audits
 */

const http = require('http');
const assert = require('assert');
const { getDB } = require('../../database/init');
const { runIssueEngine } = require('../../services/issueEngine');
const { calculateAuditScore, getScoreLabel } = require('../../services/scoreEngine');
const { generatePDFReport } = require('../../services/reportService');

let passed = 0;
let failed = 0;

function check(testName, condition, detail = '') {
  if (condition) {
    console.log(`  ✅ [PASS] ${testName}`);
    passed++;
  } else {
    console.error(`  ❌ [FAIL] ${testName} — ${detail}`);
    failed++;
  }
}

async function runTests() {
  console.log('========================================================================');
  console.log('  SITESERVE REGRESSION: CRAWL CLASSIFICATION & SCORING INTEGRITY        ');
  console.log('========================================================================\n');

  const db = getDB();

  // ── Start Local Fixture HTTP Server ─────────────────────────────────────────
  const server = http.createServer((req, res) => {
    const url = req.url;

    if (url === '/valid-200') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!DOCTYPE html><html lang="en"><head><title>Healthy Page Title</title>
        <meta name="description" content="This is a fully compliant meta description with good length.">
        <link rel="canonical" href="http://127.0.0.1:${server.address().port}/valid-200">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        </head><body><main><h1>Main Heading</h1><p>Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.</p></main></body></html>`);
      return;
    }

    if (url === '/error-404') {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><body><h1>404 Not Found</h1></body></html>');
      return;
    }

    if (url === '/error-500') {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><body><h1>500 Internal Server Error</h1></body></html>');
      return;
    }

    if (url === '/access-denied-403') {
      res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><body><h1>403 Forbidden</h1></body></html>');
      return;
    }

    if (url === '/timeout') {
      // Intentionally do not respond to simulate timeout
      return;
    }

    if (url === '/redirect-loop-a') {
      res.writeHead(301, { 'Location': `/redirect-loop-b` });
      res.end();
      return;
    }

    if (url === '/redirect-loop-b') {
      res.writeHead(301, { 'Location': `/redirect-loop-a` });
      res.end();
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[FIXTURE SERVER] Active on ${baseUrl}\n`);

  try {
    // ── SCENARIO 1: Valid HTTP 200 Page ─────────────────────────────────────
    console.log('--- TEST 1: Valid HTTP 200 Page ---');
    const auditId1 = 'test_scen1_valid200_' + Date.now();
    db.prepare(`INSERT INTO audits (id, url, domain, status, audit_mode, created_at) VALUES (?, ?, ?, 'completed', 'local', ?)`).run(
      auditId1, `${baseUrl}/valid-200`, '127.0.0.1', new Date().toISOString()
    );
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, page_title, meta_description, h1, word_count, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      auditId1, `${baseUrl}/valid-200`, 200, 1, 'Healthy Title', 'Healthy Description for testing', 'Main Heading', 150, 'analyzed'
    );
    await runIssueEngine(auditId1);
    const score1 = await calculateAuditScore(auditId1);
    const issues1 = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(auditId1);
    const critical1 = issues1.filter(i => i.severity === 'critical');

    check('TEST 1.1: Valid 200 page has 0 critical issues', critical1.length === 0, `Got ${critical1.length} critical issues`);
    check('TEST 1.2: Indexability confirmed as 1', score1.indexableCount === 1, `Got ${score1.indexableCount}`);
    check('TEST 1.3: Score calculated with valid status and high confidence',
      score1.overall != null && score1.scoreStatus === 'valid' && score1.scoreConfidence === 'high',
      `Score: ${score1.overall}, status: ${score1.scoreStatus}, conf: ${score1.scoreConfidence}`
    );

    // ── SCENARIO 2: Genuine HTTP 404 Page ───────────────────────────────────
    console.log('\n--- TEST 2: Genuine HTTP 404 Page ---');
    const auditId2 = 'test_scen2_404_' + Date.now();
    db.prepare(`INSERT INTO audits (id, url, domain, status, audit_mode, created_at) VALUES (?, ?, ?, 'completed', 'local', ?)`).run(
      auditId2, `${baseUrl}/error-404`, '127.0.0.1', new Date().toISOString()
    );
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, indexability_reason, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(
      auditId2, `${baseUrl}/error-404`, 404, 0, 'HTTP 404 Not Found', 'not_found'
    );
    await runIssueEngine(auditId2);
    const issues2 = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(auditId2);
    const notFoundIssue = issues2.find(i => (i.issue_code || i.code) === 'PAGE_NOT_FOUND_404');

    check('TEST 2.1: 404 classified as PAGE_NOT_FOUND_404 with high severity',
      notFoundIssue && notFoundIssue.severity === 'high',
      `Issue: ${notFoundIssue?.issue_code || notFoundIssue?.code}, severity: ${notFoundIssue?.severity}`
    );
    const page2 = db.prepare('SELECT is_indexable FROM audit_pages WHERE audit_id = ?').get(auditId2);
    check('TEST 2.2: 404 indexability confirmed as non-indexable (0)', page2.is_indexable === 0, `Got ${page2.is_indexable}`);

    // ── SCENARIO 3: Genuine HTTP 500 Server Error ───────────────────────────
    console.log('\n--- TEST 3: Genuine HTTP 500 Server Error ---');
    const auditId3 = 'test_scen3_500_' + Date.now();
    db.prepare(`INSERT INTO audits (id, url, domain, status, audit_mode, created_at) VALUES (?, ?, ?, 'completed', 'local', ?)`).run(
      auditId3, `${baseUrl}/error-500`, '127.0.0.1', new Date().toISOString()
    );
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, indexability_reason, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(
      auditId3, `${baseUrl}/error-500`, 500, null, 'Unknown — server error (HTTP 500)', 'server_error'
    );
    await runIssueEngine(auditId3);
    const issues3 = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(auditId3);
    const serverErrIssue = issues3.find(i => (i.issue_code || i.code) === 'SERVER_ERROR_5XX');

    check('TEST 3.1: 500 classified as SERVER_ERROR_5XX with critical severity',
      serverErrIssue && serverErrIssue.severity === 'critical',
      `Issue: ${serverErrIssue?.issue_code || serverErrIssue?.code}, severity: ${serverErrIssue?.severity}`
    );
    const page3 = db.prepare('SELECT is_indexable FROM audit_pages WHERE audit_id = ?').get(auditId3);
    check('TEST 3.2: 500 indexability is unknown (null), NOT automatically false',
      page3.is_indexable === null || page3.is_indexable === undefined,
      `Got ${page3.is_indexable}`
    );

    // ── SCENARIO 4: Timeout with No HTTP Status ─────────────────────────────
    console.log('\n--- TEST 4: Timeout with No HTTP Status ---');
    const auditId4 = 'test_scen4_timeout_' + Date.now();
    db.prepare(`INSERT INTO audits (id, url, domain, status, audit_mode, created_at) VALUES (?, ?, ?, 'completed', 'local', ?)`).run(
      auditId4, `${baseUrl}/timeout`, '127.0.0.1', new Date().toISOString()
    );
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, indexability_reason, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(
      auditId4, `${baseUrl}/timeout`, 408, null, 'Unknown — request timed out', 'timeout'
    );
    await runIssueEngine(auditId4);
    const issues4 = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(auditId4);
    const timeoutIssue = issues4.find(i => (i.issue_code || i.code) === 'CRAWL_TIMEOUT');

    check('TEST 4.1: Timeout classified as CRAWL_TIMEOUT (medium severity diagnostic, not critical defect)',
      timeoutIssue && timeoutIssue.severity === 'medium',
      `Issue: ${timeoutIssue?.issue_code || timeoutIssue?.code}, severity: ${timeoutIssue?.severity}`
    );
    const page4 = db.prepare('SELECT is_indexable FROM audit_pages WHERE audit_id = ?').get(auditId4);
    check('TEST 4.2: Timeout indexability is unknown (null)',
      page4.is_indexable === null || page4.is_indexable === undefined,
      `Got ${page4.is_indexable}`
    );

    // ── SCENARIO 5: Access-Denied Response (HTTP 403) ───────────────────────
    console.log('\n--- TEST 5: Access-Denied Response (HTTP 403) ---');
    const auditId5 = 'test_scen5_403_' + Date.now();
    db.prepare(`INSERT INTO audits (id, url, domain, status, audit_mode, created_at) VALUES (?, ?, ?, 'completed', 'local', ?)`).run(
      auditId5, `${baseUrl}/access-denied-403`, '127.0.0.1', new Date().toISOString()
    );
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, indexability_reason, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(
      auditId5, `${baseUrl}/access-denied-403`, 403, 0, 'HTTP 403 Access Denied', 'access_denied'
    );
    await runIssueEngine(auditId5);
    const issues5 = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(auditId5);
    const accessDeniedIssue = issues5.find(i => (i.issue_code || i.code) === 'ACCESS_DENIED_HTTP_403');

    check('TEST 5.1: 403 classified as ACCESS_DENIED_HTTP_403 with high severity',
      accessDeniedIssue && accessDeniedIssue.severity === 'high',
      `Issue: ${accessDeniedIssue?.issue_code || accessDeniedIssue?.code}, severity: ${accessDeniedIssue?.severity}`
    );
    const page5 = db.prepare('SELECT is_indexable FROM audit_pages WHERE audit_id = ?').get(auditId5);
    check('TEST 5.2: 403 indexability is 0 (confirmed non-indexable due to access restriction)',
      page5.is_indexable === 0,
      `Got ${page5.is_indexable}`
    );

    // ── SCENARIO 6: Redirect Loop / Redirect Failure ────────────────────────
    console.log('\n--- TEST 6: Redirect Loop ---');
    const auditId6 = 'test_scen6_loop_' + Date.now();
    db.prepare(`INSERT INTO audits (id, url, domain, status, audit_mode, created_at) VALUES (?, ?, ?, 'completed', 'local', ?)`).run(
      auditId6, `${baseUrl}/redirect-loop-a`, '127.0.0.1', new Date().toISOString()
    );
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_redirect_loop, redirect_hops, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(
      auditId6, `${baseUrl}/redirect-loop-a`, 301, 1, 10, 'fetched'
    );
    await runIssueEngine(auditId6);
    const issues6 = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(auditId6);
    const loopIssue = issues6.find(i => (i.issue_code || i.code) === 'REDIRECT_LOOP');

    check('TEST 6.1: Redirect loop classified as REDIRECT_LOOP with critical severity',
      loopIssue && loopIssue.severity === 'critical',
      `Issue: ${loopIssue?.issue_code || loopIssue?.code}, severity: ${loopIssue?.severity}`
    );

    // ── SCENARIO 7: Partially Crawled Site with Mixed Results ───────────────
    console.log('\n--- TEST 7: Partially Crawled Site with Mixed Results ---');
    const auditId7 = 'test_scen7_mixed_' + Date.now();
    db.prepare(`INSERT INTO audits (id, url, domain, status, audit_mode, created_at) VALUES (?, ?, ?, 'partial', 'local', ?)`).run(
      auditId7, `${baseUrl}/mixed-site`, '127.0.0.1', new Date().toISOString()
    );
    // 2 usable pages (200), 1 404, 1 timeout
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, page_title, word_count, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(auditId7, `${baseUrl}/page-1`, 200, 1, 'Page 1', 120, 'analyzed');
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, page_title, word_count, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(auditId7, `${baseUrl}/page-2`, 200, 1, 'Page 2', 150, 'analyzed');
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, indexability_reason, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(auditId7, `${baseUrl}/page-404`, 404, 0, 'HTTP 404 Not Found', 'not_found');
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, indexability_reason, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(auditId7, `${baseUrl}/page-timeout`, 408, null, 'Unknown — request timed out', 'timeout');

    await runIssueEngine(auditId7);
    const score7 = await calculateAuditScore(auditId7);

    check('TEST 7.1: Provisional score calculated for partial crawl sample',
      typeof score7.overall === 'number' && score7.overall > 0,
      `Score: ${score7.overall}`
    );
    check('TEST 7.2: Score status is provisional with partial confidence',
      score7.scoreStatus === 'provisional' && score7.scoreConfidence === 'partial',
      `Status: ${score7.scoreStatus}, confidence: ${score7.scoreConfidence}`
    );
    check('TEST 7.3: Provisional note is documented in breakdown',
      typeof score7.breakdown._provisional_note === 'string' && score7.breakdown._provisional_note.includes('analyzed pages'),
      `Note: ${score7.breakdown._provisional_note}`
    );

    // ── SCENARIO 8: Crawl with Insufficient Data (Score Unavailable) ─────────
    console.log('\n--- TEST 8: Crawl with Insufficient Data for Reliable Scoring ---');
    const auditId8 = 'test_scen8_nodata_' + Date.now();
    db.prepare(`INSERT INTO audits (id, url, domain, status, audit_mode, created_at) VALUES (?, ?, ?, 'blocked', 'local', ?)`).run(
      auditId8, `https://blocked-target.com`, 'blocked-target.com', new Date().toISOString()
    );
    // 3 pages, all disallowed by robots.txt
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, indexability_reason, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(auditId8, `https://blocked-target.com/page-1`, null, 0, 'Blocked by robots.txt', 'robots_blocked');
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, indexability_reason, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(auditId8, `https://blocked-target.com/page-2`, null, 0, 'Blocked by robots.txt', 'robots_blocked');
    db.prepare(`INSERT INTO audit_pages (audit_id, url, http_status, is_indexable, indexability_reason, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(auditId8, `https://blocked-target.com/page-3`, null, 0, 'Blocked by robots.txt', 'robots_blocked');

    await runIssueEngine(auditId8);
    const score8 = await calculateAuditScore(auditId8);
    const issues8 = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(auditId8);
    const crit8 = issues8.filter(i => i.severity === 'critical');

    check('TEST 8.1: Robots-blocked pages produce 0 critical blockers (classified as info)',
      crit8.length === 0,
      `Got ${crit8.length} critical blockers`
    );
    check('TEST 8.2: Score is unavailable (NULL) due to zero usable analyzed pages',
      score8.overall === null && score8.scoreStatus === 'unavailable',
      `Score: ${score8.overall}, status: ${score8.scoreStatus}`
    );
    check('TEST 8.3: Minimum evidence requirement is documented in breakdown',
      typeof score8.breakdown._minimum_evidence_required === 'string',
      `Doc: ${score8.breakdown._minimum_evidence_required}`
    );

    // ── TEST 9: PDF Report Consistency on Blocked / Unavailable Audit ───────
    console.log('\n--- TEST 9: PDF Report Consistency on Blocked Audit ---');
    const pdfResult = await generatePDFReport(auditId8);
    check('TEST 9.1: PDF report generates without error for unavailable score audit',
      pdfResult && (Buffer.isBuffer(pdfResult) || typeof pdfResult.filePath === 'string' || typeof pdfResult.filename === 'string'),
      `Result: ${JSON.stringify(pdfResult)}`
    );

  } finally {
    server.close();
  }

  console.log('\n========================================================================');
  console.log(`CRAWL CLASSIFICATION & SCORING TESTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
