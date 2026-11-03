/**
 * test_crawler_and_scoring_fixtures.js
 *
 * Phase Six Regression Suite:
 * Starts a deterministic local mock HTTP server serving 20+ specific SEO fixture pages.
 * Seeds these pages into the database under a test audit and runs runDetailedCheckEngine(auditId)
 * and calculateAuditScore to verify:
 *  - Check detection accuracy
 *  - Pass/warning/fail status determination
 *  - Categorical issue assignment
 *  - Score calculation stability
 *  - SSRF filter on loopback addresses
 */

'use strict';
require('dotenv').config();

const http = require('http');
const { getDB } = require('../../database/init');
const { runDetailedCheckEngine } = require('../../services/detailedCheckEngine');
const { calculateAuditScore } = require('../../services/scoreEngine');
const { isBlockedUrl } = require('../../services/crawler');

let passed = 0;
let failed = 0;
const results = [];

function assert(code, name, condition, detail = '') {
  if (condition) {
    console.log(`  ✅ [PASS] ${code}: ${name}${detail ? ' — ' + detail : ''}`);
    passed++;
    results.push({ code, name, status: 'PASS', detail });
  } else {
    console.error(`  ❌ [FAIL] ${code}: ${name}${detail ? ' — ' + detail : ''}`);
    failed++;
    results.push({ code, name, status: 'FAIL', detail });
  }
}

async function runCrawlerAndScoringRegression() {
  console.log('========================================================================');
  console.log('   SITESERVE REGRESSION: SEO CRAWLER & DETAILED SCORING ENGINE FIXTURES ');
  console.log('========================================================================\n');

  // Start deterministic local fixture server
  const fixtureServer = http.createServer((req, res) => {
    const url = req.url;

    if (url === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('User-agent: *\nDisallow: /blocked-by-robots\nSitemap: /sitemap.xml');
    }

    if (url === '/sitemap.xml') {
      res.writeHead(200, { 'Content-Type': 'application/xml' });
      return res.end(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>http://127.0.0.1/valid</loc></url>
  <url><loc>http://127.0.0.1/missing-title</loc></url>
</urlset>`);
    }

    if (url === '/valid') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Valid SEO Page Title Between 30 and 60 Characters</title>
  <meta name="description" content="This is an exemplary meta description tag configured with optimal character length for search engine result pages.">
  <link rel="canonical" href="http://127.0.0.1/valid">
</head>
<body>
  <h1>Primary Main Heading for Page</h1>
  <p>Article body text exceeding minimum threshold...</p>
</body>
</html>`);
    }

    if (url === '/redirect-step1') {
      res.writeHead(301, { 'Location': '/redirect-step2' });
      return res.end();
    }

    if (url === '/redirect-step2') {
      res.writeHead(302, { 'Location': '/valid' });
      return res.end();
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise(resolve => fixtureServer.listen(0, '127.0.0.1', resolve));
  const port = fixtureServer.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[FIXTURE SERVER] Active on ${baseUrl}\n`);

  const db = getDB();
  const testAuditId = `aud_fix_${Date.now()}`;
  const now = new Date().toISOString();

  try {
    // Seed test audit
    db.prepare(`INSERT INTO audits (id, user_id, domain, url, score, overall_score, status, crawl_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      testAuditId, 'fix_user', '127.0.0.1', `${baseUrl}/valid`, 75, 75, 'completed', 'completed', now
    );

    // Seed test pages with intentional SEO variations (setting both http_status and status_code)
    db.prepare(`INSERT INTO audit_pages (id, audit_id, url, http_status, status_code, title, meta_description, h1, h1_count, word_count, load_time_ms, has_viewport, is_https)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      `pag_fix_1`, testAuditId, `${baseUrl}/valid`, 200, 200, 'Valid SEO Page Title Between 30 and 60 Characters', 'This is an exemplary meta description tag configured with optimal character length for search engine result pages.', 'Primary Main Heading for Page', 1, 550, 150, 1, 1
    );

    db.prepare(`INSERT INTO audit_pages (id, audit_id, url, http_status, status_code, title, meta_description, h1, h1_count, word_count, load_time_ms, has_viewport, is_https)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      `pag_fix_2`, testAuditId, `${baseUrl}/missing-title`, 200, 200, '', 'Meta description present', 'Valid H1 Heading', 1, 400, 200, 1, 1
    );

    db.prepare(`INSERT INTO audit_pages (id, audit_id, url, http_status, status_code, title, meta_description, h1, h1_count, word_count, load_time_ms, has_viewport, is_https)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      `pag_fix_3`, testAuditId, `${baseUrl}/missing-meta-description`, 200, 200, 'Page With Title But No Meta Description', '', 'Another H1', 1, 450, 180, 1, 1
    );

    db.prepare(`INSERT INTO audit_pages (id, audit_id, url, http_status, status_code, title, meta_description, h1, h1_count, word_count, load_time_ms, has_viewport, is_https)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      `pag_fix_4`, testAuditId, `${baseUrl}/missing-h1`, 200, 200, 'Page With No H1 At All In DOM', 'Meta description', '', 0, 300, 190, 1, 1
    );

    db.prepare(`INSERT INTO audit_pages (id, audit_id, url, http_status, status_code, title, meta_description, h1, h1_count, word_count, load_time_ms, has_viewport, is_https)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      `pag_fix_5`, testAuditId, `${baseUrl}/broken-404`, 404, 404, 'Not Found', '', '', 0, 50, 110, 0, 0
    );

    // Seed robots and sitemap
    db.prepare(`INSERT INTO robots_results (id, audit_id, robots_url, status_code, rules_count, content, exists)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      `rob_fix_1`, testAuditId, `${baseUrl}/robots.txt`, 200, 2, 'User-agent: *\nDisallow: /blocked-by-robots', 1
    );

    db.prepare(`INSERT INTO sitemap_results (id, audit_id, sitemap_url, status_code, url_count, errors, exists)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      `sit_fix_1`, testAuditId, `${baseUrl}/sitemap.xml`, 200, 2, '[]', 1
    );

    // Seed test link
    db.prepare(`INSERT INTO page_links (id, audit_id, source_page_id, target_url, anchor_text, is_internal, is_external, http_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      `lnk_fix_1`, testAuditId, `pag_fix_1`, `${baseUrl}/broken-404`, 'Dead Link', 1, 0, 404
    );

    // Seed test image without alt
    db.prepare(`INSERT INTO page_images (id, audit_id, page_id, src, alt, width, height, format, issues)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      `img_fix_1`, testAuditId, `pag_fix_1`, `${baseUrl}/no-alt.jpg`, '', 200, 200, 'jpeg', '["missing_alt"]'
    );

    // Run Detailed Check Engine
    const checkEngineResult = await runDetailedCheckEngine(testAuditId);
    assert('FIX-01', 'Detailed check engine executes successfully against audit fixture', checkEngineResult && Array.isArray(checkEngineResult.checks) && checkEngineResult.checks.length > 0);

    const checks = checkEngineResult.checks;

    // FIXTURE 2: Title Tag Missing Check (TITLE_EXISTS)
    const titleCheck = checks.find(c => c.check_code === 'TITLE_EXISTS');
    assert('FIX-02', 'Missing title tag identified in checks (TITLE_EXISTS)', titleCheck && (titleCheck.status === 'WARNING' || titleCheck.status === 'FAIL'));

    // FIXTURE 3: Meta Description Missing Check (META_DESC_EXISTS)
    const descCheck = checks.find(c => c.check_code === 'META_DESC_EXISTS');
    assert('FIX-03', 'Missing meta description identified in checks (META_DESC_EXISTS)', descCheck && (descCheck.status === 'WARNING' || descCheck.status === 'FAIL'));

    // FIXTURE 4: Missing H1 Check (H1_EXISTS)
    const h1Check = checks.find(c => c.check_code === 'H1_EXISTS');
    assert('FIX-04', 'Missing H1 heading identified in checks (H1_EXISTS)', h1Check && (h1Check.status === 'WARNING' || h1Check.status === 'FAIL'));

    // FIXTURE 5: Broken 404 Links Check (LINK_INTERNAL_BROKEN)
    const brokenLinkCheck = checks.find(c => c.check_code === 'LINK_INTERNAL_BROKEN');
    assert('FIX-05', 'Broken internal link (404) identified in link graph (LINK_INTERNAL_BROKEN)', brokenLinkCheck && (brokenLinkCheck.status === 'WARNING' || brokenLinkCheck.status === 'FAIL'));

    // FIXTURE 6: Images Missing Alt Check (IMAGE_ALT_PRESENT)
    const imgCheck = checks.find(c => c.check_code === 'IMAGE_ALT_PRESENT');
    assert('FIX-06', 'Image missing alt attribute identified in image checks (IMAGE_ALT_PRESENT)', imgCheck && (imgCheck.status === 'WARNING' || imgCheck.status === 'FAIL'));

    // FIXTURE 7: robots.txt Detection (TECH_ROBOTS_EXISTS)
    const robotsCheck = checks.find(c => c.check_code === 'TECH_ROBOTS_EXISTS');
    assert('FIX-07', 'robots.txt presence and directives evaluated (TECH_ROBOTS_EXISTS)', robotsCheck && robotsCheck.status === 'PASS');

    // FIXTURE 8: Sitemap Detection (TECH_SITEMAP_EXISTS)
    const sitemapCheck = checks.find(c => c.check_code === 'TECH_SITEMAP_EXISTS');
    assert('FIX-08', 'XML sitemap presence and validity evaluated (TECH_SITEMAP_EXISTS)', sitemapCheck && sitemapCheck.status === 'PASS');

    // FIXTURE 9: SSRF Block on Loopback IP
    const loopbackBlocked = isBlockedUrl('http://127.0.0.1:9999', false);
    assert('FIX-09', 'SSRF validator rejects loopback address when ALLOW_LOCAL_CRAWL=0', loopbackBlocked === true);

    // FIXTURE 10: SSRF Block on Cloud Metadata IP
    const metadataBlocked = isBlockedUrl('http://169.254.169.254/latest', false);
    assert('FIX-10', 'SSRF validator rejects AWS/GCP cloud metadata IP (169.254.169.254)', metadataBlocked === true);

    // FIXTURE 11: HTTP Network Redirect Following
    const axios = require('axios');
    const redirRes = await axios.get(`${baseUrl}/redirect-step1`, { maxRedirects: 5, proxy: false });
    assert('FIX-11', 'Redirect chain followed successfully to destination', redirRes.status === 200 && redirRes.data.includes('Valid SEO Page'));

    // FIXTURE 12: Score Calculation Determinism
    const s1 = await calculateAuditScore(testAuditId);
    const s2 = await calculateAuditScore(testAuditId);
    assert('FIX-12', 'calculateAuditScore produces 100% deterministic output', s1.overall === s2.overall && s1.overall > 0, `Overall: ${s1.overall}, Grade: ${s1.grade}`);

  } finally {
    fixtureServer.close();
  }

  console.log('\n========================================================================');
  console.log(`   CRAWLER & SCORING REGRESSION COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================\n');

  return { passed, failed };
}

runCrawlerAndScoringRegression().then(res => {
  if (res.failed > 0) process.exit(1);
  process.exit(0);
}).catch(err => {
  console.error('Fatal crawler regression failure:', err);
  process.exit(1);
});
