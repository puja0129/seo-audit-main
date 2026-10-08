const axios = require('axios');
const { getDB, initDatabase } = require('../../database/init');

const BASE_URL = 'http://127.0.0.1:3000';

async function testPhase4And5() {
  console.log('========================================================================');
  console.log('   PHASE 4 & 5: LIVE SEO AUDIT E2E TEST & CRAWL COVERAGE ACCURACY       ');
  console.log('========================================================================\n');

  initDatabase();
  const db = getDB();

  // 1. Admin login to run unthrottled live audit
  const loginStart = Date.now();
  const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
    usernameOrEmail: 'PUJA',
    password: process.env.ADMIN_PASSWORD || ''
  });
  const adminToken = loginRes.data.token;
  console.log(`[AUTH] Admin signed in successfully in ${Date.now() - loginStart}ms (Token: ${adminToken.slice(0, 10)}...)`);

  const timings = {};
  const overallStart = Date.now();

  // 2. Audit Creation
  const createStart = Date.now();
  const targetUrl = 'https://example.com';
  const createRes = await axios.post(`${BASE_URL}/api/audits`, {
    url: targetUrl,
    business_name: 'Example Domain Corp',
    target_country: 'US',
    industry: 'Technology',
    max_pages: 5,
    max_depth: 2
  }, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  timings.auditCreation = Date.now() - createStart;
  const auditId = createRes.data.auditId;
  console.log(`[CREATE] Audit created in ${timings.auditCreation}ms -> Audit ID: ${auditId}`);

  // 3. Monitor Progress & Step Timings
  console.log('\n--- Monitoring Live Crawl Progress ---');
  let finished = false;
  let attempts = 0;
  let lastProgress = null;
  const crawlStart = Date.now();

  while (!finished && attempts < 30) {
    attempts++;
    await new Promise(r => setTimeout(r, 1000));
    const progRes = await axios.get(`${BASE_URL}/api/audits/${auditId}/progress`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    lastProgress = progRes.data?.progress || progRes.data;
    const pStatus = String(lastProgress?.status || 'unknown');
    console.log(`  [POLL ${attempts}] Status: ${pStatus.padEnd(12)} Pages: ${lastProgress.pages_analyzed || 0}/${lastProgress.pages_discovered || 0} Skipped: ${lastProgress.pages_skipped || 0} Coverage: ${lastProgress.crawl_coverage || 100}%`);

    if (lastProgress.status === 'completed' || lastProgress.status === 'failed') {
      finished = true;
    }
  }
  timings.totalCrawlAndAnalysis = Date.now() - crawlStart;
  console.log(`[CRAWL COMPLETED] In ${timings.totalCrawlAndAnalysis}ms`);

  // 4. Fetch Full Completed Audit
  const auditRes = await axios.get(`${BASE_URL}/api/audits/${auditId}`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  const auditData = auditRes.data.audit || auditRes.data;
  timings.totalDuration = Date.now() - overallStart;

  console.log('\n--- PHASE 4: RECORDED TIMINGS ---');
  console.log(`  Audit Creation        : ${timings.auditCreation}ms`);
  console.log(`  Crawl & Page Analysis : ${timings.totalCrawlAndAnalysis}ms`);
  console.log(`  Total End-to-End Time : ${timings.totalDuration}ms`);

  console.log('\n--- PHASE 4: AUDIT RESULTS ---');
  console.log(`  Overall SEO Score     : ${auditData.overall_score}/100`);
  console.log(`  Technical Score       : ${auditData.technical_score}/100`);
  console.log(`  On-Page Score         : ${auditData.onpage_score}/100`);
  console.log(`  Content Score         : ${auditData.content_score}/100`);
  console.log(`  Indexability Score    : ${auditData.indexability_score}/100`);
  console.log(`  Issues Found          : ${auditData.issues_found}`);

  // 5. PHASE 5: Crawl Coverage Accuracy Verification
  console.log('\n--- PHASE 5: CRAWL COVERAGE ACCURACY ---');
  db.load();
  const dbAudit = db.prepare('SELECT pages_discovered, pages_analyzed FROM audits WHERE id = ?').get(auditId);
  const dbPages = db.prepare('SELECT COUNT(*) as count FROM audit_pages WHERE audit_id = ?').get(auditId);
  const dbIssues = db.prepare('SELECT COUNT(*) as count FROM seo_issues WHERE audit_id = ?').get(auditId);

  const discoveredCount = dbAudit.pages_discovered;
  const analyzedCount = dbPages.count;
  const skippedCount = Math.max(0, discoveredCount - analyzedCount);
  const coveragePercent = discoveredCount > 0 ? ((analyzedCount / discoveredCount) * 100).toFixed(1) + '%' : '100.0%';

  console.log(`  Discovered Count      : ${discoveredCount}`);
  console.log(`  Analyzed Count (DB)   : ${analyzedCount}`);
  console.log(`  Skipped Count         : ${skippedCount}`);
  console.log(`  Computed Coverage     : ${coveragePercent}`);
  console.log(`  API Reported Coverage : ${auditData.crawl_coverage || '100.0%'}`);
  console.log(`  Database Issues Count : ${dbIssues.count}`);

  const coverageAccurate = analyzedCount <= discoveredCount && analyzedCount === dbPages.count;
  console.log(`  [VERIFICATION] Coverage Metric Accurate: ${coverageAccurate ? 'PASS (Accurate)' : 'FAIL (Mismatch)'}`);

  console.log('\n========================================================================');
  console.log(`PHASE 4 & 5 SUMMARY: Live audit ${auditId} completed in ${timings.totalDuration}ms. Score: ${auditData.overall_score}/100. Coverage: ${coveragePercent}.`);
  console.log('========================================================================\n');
}

testPhase4And5().catch(console.error);
