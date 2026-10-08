const axios = require('axios');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://127.0.0.1:3000';
const TARGET_URL = 'http://127.0.0.1:4000/';

(async () => {
  console.log(`========================================================================`);
  console.log(`  LAUNCHING CONTROLLED GROUND-TRUTH AUDIT FOR: ${TARGET_URL}`);
  console.log(`========================================================================\n`);

  // 1. Authenticate as Admin
  const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
    usernameOrEmail: 'PUJA',
    password: process.env.ADMIN_PASSWORD || ''
  });
  const token = loginRes.data.token;
  console.log('✅ Admin authenticated. Token acquired.');

  // 2. Launch Audit with audit_mode: 'local'
  const createRes = await axios.post(`${BASE_URL}/api/audits`, {
    url: TARGET_URL,
    audit_mode: 'local',
    max_pages: 50,
    max_depth: 3
  }, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const auditId = createRes.data.auditId;
  console.log(`✅ Audit launched. Audit ID: ${auditId}`);

  // 3. Poll for Completion
  let finished = false;
  let attempts = 0;
  let finalAudit = null;
  while (!finished && attempts < 40) {
    await new Promise(r => setTimeout(r, 2000));
    attempts++;
    const res = await axios.get(`${BASE_URL}/api/audits/${auditId}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const status = res.data.audit?.status;
    const stage = res.data.audit?.current_stage;
    const crawled = res.data.audit?.pages_analyzed;
    const disc = res.data.audit?.pages_discovered;
    console.log(`[POLL ${attempts}] Status: ${status} | Stage: ${stage} | Pages: ${crawled}/${disc}`);

    if (status === 'completed' || status === 'failed' || status === 'partial') {
      finished = true;
      finalAudit = res.data;
    }
  }

  if (!finished) {
    console.error('Audit timed out before completing.');
    process.exit(1);
  }

  console.log('\n========================================================================');
  console.log('   CONTROLLED AUDIT COMPLETED SUCCESSFULLY');
  console.log('========================================================================');
  console.log(`Overall Score:     ${finalAudit.audit.overall_score}/100`);
  console.log(`Technical Score:   ${finalAudit.audit.technical_score}/100`);
  console.log(`On-Page Score:     ${finalAudit.audit.onpage_score}/100`);
  console.log(`Content Score:     ${finalAudit.audit.content_score}/100`);
  console.log(`Pages Discovered:  ${finalAudit.audit.pages_discovered}`);
  console.log(`Pages Analyzed:    ${finalAudit.audit.pages_analyzed}`);
  console.log(`Issues Total:      ${finalAudit.issuesCount.total}`);

  // 4. Fetch Pages
  const pagesRes = await axios.get(`${BASE_URL}/api/audits/${auditId}/pages`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  console.log(`\nDiscovered Pages Count: ${pagesRes.data.pages?.length || 0}`);

  // 5. Fetch Issues
  const issuesRes = await axios.get(`${BASE_URL}/api/audits/${auditId}/issues?limit=100`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const issues = issuesRes.data.issues || [];
  console.log(`\nTotal Detected Issues: ${issues.length}`);
  const issueSummary = {};
  for (const iss of issues) {
    issueSummary[iss.issue_code] = (issueSummary[iss.issue_code] || 0) + 1;
  }
  console.log('Issues Breakdown:', issueSummary);

  // 6. Fetch Detailed Checks
  const checksRes = await axios.get(`${BASE_URL}/api/audits/${auditId}/checks`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const checks = checksRes.data.checks || [];
  console.log(`\nTotal Benchmark Checks Evaluated: ${checks.length}`);

  // Save complete audit payload for forensic analysis
  const dump = {
    audit: finalAudit.audit,
    issuesCount: finalAudit.issuesCount,
    pages: pagesRes.data.pages,
    issues: issues,
    checks: checks
  };
  fs.writeFileSync(path.join(__dirname, 'controlled_audit_result.json'), JSON.stringify(dump, null, 2));
  console.log(`Saved controlled audit evidence to scratch/controlled_audit_result.json`);
})();
