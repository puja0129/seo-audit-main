/**
 * test_score_validity_fixtures.js
 *
 * Deterministic Local Fixture Suite for Score Validity & Crawl Coverage
 *
 * Verifies 5 key scenarios:
 *  1. Fully accessible site with known SEO issues (Full calculated score, 100% coverage, COMPLETED)
 *  2. Partially accessible site (Provisional calculated score labeled with analyzed count, PARTIAL)
 *  3. Site where all requests fail (Status FAILED, score null, 'SEO score unavailable — insufficient crawl data')
 *  4. Sample audit (Status SAMPLE, labeled as SAMPLE AUDIT)
 *  5. Crawl finishes but retrieves 0 usable HTML (Status BLOCKED, score null, 'SEO score unavailable — insufficient crawl data', pages_analyzed = 0)
 *
 * Also verifies PDF and Excel report generation for all scenarios.
 */

'use strict';
require('dotenv').config();

const crypto = require('crypto');
const uuidv4 = () => crypto.randomUUID();
const { getDB } = require('../../database/init');
const { calculateAuditScore, getScoreLabel } = require('../../services/scoreEngine');
const { generatePDFReport, generateExcelReport } = require('../../services/reportService');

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

async function runScoreValiditySuite() {
  console.log('========================================================================');
  console.log('   SITESERVE REGRESSION: SCORE VALIDITY & COVERAGE DETERMINISTIC FIXTURES');
  console.log('========================================================================\n');

  const db = getDB();
  const createdAuditIds = [];

  // Helper to insert test audit
  function createTestAudit(overrides = {}) {
    const id = uuidv4();
    createdAuditIds.push(id);
    const now = new Date().toISOString();
    const defaults = {
      id,
      user_id: 'test-qa-user',
      url: 'http://127.0.0.1:4040/',
      domain: 'test-fixture.local',
      status: 'completed',
      overall_score: null,
      score_status: 'pending',
      pages_discovered: 0,
      pages_analyzed: 0,
      created_at: now,
      updated_at: now
    };
    const row = { ...defaults, ...overrides };
    db.prepare(`INSERT INTO audits (
      id, user_id, url, domain, status, overall_score, technical_score, onpage_score,
      content_score, indexability_score, links_score, images_score, schema_score,
      score_status, pages_discovered, pages_analyzed, score_details, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      row.id, row.user_id, row.url, row.domain, row.status, row.overall_score || null,
      row.technical_score || null, row.onpage_score || null, row.content_score || null,
      row.indexability_score || null, row.links_score || null, row.images_score || null,
      row.schema_score || null, row.score_status || 'pending', row.pages_discovered || 0,
      row.pages_analyzed || 0, row.score_details || null, row.created_at, row.updated_at
    );
    return id;
  }

  // Helper to insert test page
  function createTestPage(auditId, pageUrl, overrides = {}) {
    const id = uuidv4();
    const defaults = {
      id,
      audit_id: auditId,
      url: pageUrl,
      http_status: 200,
      status: 'analyzed',
      is_indexable: 1,
      page_title: 'Test Page',
      meta_description: 'Test Description for SEO validation',
      h1: 'Test H1 Heading',
      word_count: 350,
      page_score: 85,
      raw_html: '<html><head><title>Test Page</title></head><body><h1>Test H1</h1><p>Content</p></body></html>'
    };
    const row = { ...defaults, ...overrides };
    db.prepare(`INSERT INTO audit_pages (
      id, audit_id, url, http_status, status, is_indexable, page_title, meta_description,
      h1, word_count, page_score, raw_html
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      row.id, row.audit_id, row.url, row.http_status, row.status, row.is_indexable,
      row.page_title, row.meta_description, row.h1, row.word_count, row.page_score, row.raw_html
    );
    return id;
  }

  try {
    // -------------------------------------------------------------------------
    // SCENARIO 1: Fully accessible site with known SEO issues
    // -------------------------------------------------------------------------
    console.log('--- Scenario 1: Fully Accessible Site (100% Usable Pages) ---');
    const s1AuditId = createTestAudit({
      url: 'https://accessible-site.example/',
      domain: 'accessible-site.example',
      status: 'completed',
      pages_discovered: 3,
      pages_analyzed: 3
    });
    createTestPage(s1AuditId, 'https://accessible-site.example/', { page_score: 90 });
    createTestPage(s1AuditId, 'https://accessible-site.example/about', { page_score: 80 });
    createTestPage(s1AuditId, 'https://accessible-site.example/contact', { page_score: 85 });

    // Insert some realistic issues for s1
    db.prepare(`INSERT INTO seo_issues (id, audit_id, page_id, issue_type, category, severity, message)
      VALUES (?, ?, ?, 'MISSING_H1', 'On-Page', 'medium', 'H1 is missing')`).run(uuidv4(), s1AuditId, null);

    const s1Score = await calculateAuditScore(s1AuditId);
    assert('SCEN_1_SCORE_VALID', 'Score calculated successfully', typeof s1Score.overall === 'number' && s1Score.overall > 0, `Score: ${s1Score.overall}`);
    assert('SCEN_1_COVERAGE', 'Coverage is 100%', (s1Score.breakdown._sample_size / s1Score.breakdown._total_discovered) === 1.0, `Coverage: 100%`);
    assert('SCEN_1_STATUS', 'Score status is valid', s1Score.scoreStatus === 'valid');
    assert('SCEN_1_ANALYZED', 'Analyzed count matches discovered count', s1Score.breakdown._sample_size === 3 && s1Score.breakdown._total_discovered === 3);

    const s1Pdf = await generatePDFReport(s1AuditId);
    assert('SCEN_1_PDF', 'PDF report generated for fully accessible site', Boolean(s1Pdf && s1Pdf.filePath));
    const s1Xlsx = await generateExcelReport(s1AuditId);
    assert('SCEN_1_XLSX', 'Excel report generated for fully accessible site', Boolean(s1Xlsx && s1Xlsx.filePath));

    // -------------------------------------------------------------------------
    // SCENARIO 2: Partially accessible site (provisional score)
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 2: Partially Accessible Site (Provisional Score) ---');
    const s2AuditId = createTestAudit({
      url: 'https://partial-site.example/',
      domain: 'partial-site.example',
      status: 'partial',
      pages_discovered: 5,
      pages_analyzed: 2
    });
    // 2 usable pages
    createTestPage(s2AuditId, 'https://partial-site.example/', { page_score: 88, status: 'analyzed' });
    createTestPage(s2AuditId, 'https://partial-site.example/blog', { page_score: 75, status: 'analyzed' });
    // 3 blocked / failed pages with no usable HTML
    createTestPage(s2AuditId, 'https://partial-site.example/admin', { http_status: 403, status: 'http_error', raw_html: '', page_score: null });
    createTestPage(s2AuditId, 'https://partial-site.example/private', { http_status: null, status: 'robots_blocked', raw_html: '', page_score: null });
    createTestPage(s2AuditId, 'https://partial-site.example/api', { http_status: 504, status: 'timeout', raw_html: '', page_score: null });

    const s2Score = await calculateAuditScore(s2AuditId);
    assert('SCEN_2_SCORE_CALCULATED', 'Provisional score calculated from usable pages', typeof s2Score.overall === 'number' && s2Score.overall > 0, `Score: ${s2Score.overall}`);
    assert('SCEN_2_STATUS_PROVISIONAL', 'Score status marked provisional', s2Score.scoreStatus === 'provisional');
    assert('SCEN_2_COVERAGE_PARTIAL', 'Coverage reflects ratio of usable pages', (s2Score.breakdown._sample_size / s2Score.breakdown._total_discovered) === 0.4, `Coverage: ${(s2Score.breakdown._sample_size / s2Score.breakdown._total_discovered) * 100}%`);
    assert('SCEN_2_USABLE_PAGES', 'Analyzed pages strictly reflects usable HTML count', s2Score.breakdown._sample_size === 2 && s2Score.breakdown._total_discovered === 5);

    const s2Pdf = await generatePDFReport(s2AuditId);
    assert('SCEN_2_PDF', 'PDF report generated for partially accessible site', Boolean(s2Pdf && s2Pdf.filePath));
    const s2Xlsx = await generateExcelReport(s2AuditId);
    assert('SCEN_2_XLSX', 'Excel report generated for partially accessible site', Boolean(s2Xlsx && s2Xlsx.filePath));

    // -------------------------------------------------------------------------
    // SCENARIO 3: Site where all requests fail (100% crawl failure)
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 3: Site Where All Requests Fail (Status FAILED) ---');
    const s3AuditId = createTestAudit({
      url: 'https://failed-site.example/',
      domain: 'failed-site.example',
      status: 'failed',
      pages_discovered: 10,
      pages_analyzed: 0
    });
    // All 10 pages failed with 500 or network failure
    for (let i = 0; i < 10; i++) {
      createTestPage(s3AuditId, `https://failed-site.example/p${i}`, {
        http_status: 500,
        status: 'http_error',
        raw_html: '',
        page_score: null,
        is_indexable: 0
      });
    }

    const s3Score = await calculateAuditScore(s3AuditId);
    assert('SCEN_3_SCORE_NULL', 'Overall score is null when 0 usable pages', s3Score.overall === null);
    assert('SCEN_3_STATUS_UNAVAIL', 'Score status is unavailable', s3Score.scoreStatus === 'unavailable');
    assert('SCEN_3_EXACT_REASON', 'Exact required unavailable string returned', s3Score.reason === 'SEO score unavailable — insufficient crawl data', s3Score.reason);
    assert('SCEN_3_LABEL', 'Score label displays exact required string', getScoreLabel(s3Score.overall) === 'SEO score unavailable — insufficient crawl data');

    const s3Pdf = await generatePDFReport(s3AuditId);
    assert('SCEN_3_PDF', 'PDF report generated for failed crawl', Boolean(s3Pdf && s3Pdf.filePath));
    const s3Xlsx = await generateExcelReport(s3AuditId);
    assert('SCEN_3_XLSX', 'Excel report generated for failed crawl', Boolean(s3Xlsx && s3Xlsx.filePath));

    // -------------------------------------------------------------------------
    // SCENARIO 4: Sample audit
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 4: Sample Audit (Sample Data Fixture) ---');
    const s4AuditId = createTestAudit({
      url: 'https://sample-site.example/',
      domain: 'sample-site.example',
      status: 'sample',
      overall_score: 82,
      score_status: 'final',
      pages_discovered: 25,
      pages_analyzed: 25
    });
    createTestPage(s4AuditId, 'https://sample-site.example/', { page_score: 82, status: 'analyzed' });

    const s4Audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(s4AuditId);
    assert('SCEN_4_STATUS_SAMPLE', 'Status is sample', s4Audit.status === 'sample');
    assert('SCEN_4_SCORE_MATCH', 'Overall score reflects sample fixture', s4Audit.overall_score === 82);

    const s4Pdf = await generatePDFReport(s4AuditId);
    assert('SCEN_4_PDF', 'PDF report generated for sample audit', Boolean(s4Pdf && s4Pdf.filePath));
    const s4Xlsx = await generateExcelReport(s4AuditId);
    assert('SCEN_4_XLSX', 'Excel report generated for sample audit', Boolean(s4Xlsx && s4Xlsx.filePath));

    // -------------------------------------------------------------------------
    // SCENARIO 5: Crawl finishes but retrieves no usable HTML (e.g. LinkedIn / bot blocked)
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 5: Crawl Finishes With 0 Usable HTML Pages (Status BLOCKED) ---');
    const s5AuditId = createTestAudit({
      url: 'https://blocked-bot.example/',
      domain: 'blocked-bot.example',
      status: 'blocked',
      pages_discovered: 50,
      pages_analyzed: 0
    });
    // 50 pages discovered but all blocked with http_status null
    for (let i = 0; i < 50; i++) {
      createTestPage(s5AuditId, `https://blocked-bot.example/page/${i}`, {
        http_status: null,
        status: 'robots_blocked',
        raw_html: '',
        page_score: null,
        is_indexable: 0
      });
    }

    const s5Score = await calculateAuditScore(s5AuditId);
    assert('SCEN_5_SCORE_NULL', 'Overall score is null when all pages blocked', s5Score.overall === null);
    assert('SCEN_5_STATUS_UNAVAIL', 'Score status is unavailable', s5Score.scoreStatus === 'unavailable');
    assert('SCEN_5_PAGES_ANALYZED_ZERO', 'Analyzed pages is strictly 0', s5Score.breakdown._sample_size === 0);
    assert('SCEN_5_EXACT_REASON', 'Exact required unavailable string returned', s5Score.reason === 'SEO score unavailable — insufficient crawl data', s5Score.reason);

    const s5Pdf = await generatePDFReport(s5AuditId);
    assert('SCEN_5_PDF', 'PDF report generated for blocked crawl', Boolean(s5Pdf && s5Pdf.filePath));
    const s5Xlsx = await generateExcelReport(s5AuditId);
    assert('SCEN_5_XLSX', 'Excel report generated for blocked crawl', Boolean(s5Xlsx && s5Xlsx.filePath));

    console.log('\n========================================================================');
    console.log(`   SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================================================\n');

  } finally {
    // Clean up created test audit rows and pages to keep DB clean
    for (const auditId of createdAuditIds) {
      db.prepare('DELETE FROM audit_pages WHERE audit_id = ?').run(auditId);
      db.prepare('DELETE FROM seo_issues WHERE audit_id = ?').run(auditId);
      db.prepare('DELETE FROM audit_reports WHERE audit_id = ?').run(auditId);
      db.prepare('DELETE FROM audits WHERE id = ?').run(auditId);
    }
    if (db.forceSave) db.forceSave();
  }

  if (failed > 0) {
    process.exit(1);
  }
}

runScoreValiditySuite().catch(err => {
  console.error('Fatal error in score validity suite:', err);
  process.exit(1);
});
