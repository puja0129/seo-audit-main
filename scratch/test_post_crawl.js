const { initDatabase, getDB } = require('../database/init');
const { runIssueEngine } = require('../services/issueEngine');
const { runDetailedCheckEngine } = require('../services/detailedCheckEngine');
const { calculateAuditScore } = require('../services/scoreEngine');
const { analyzeAISearchReadiness } = require('../services/aiSearchService');

(async () => {
  initDatabase();
  const db = getDB();
  const auditId = 'ebd78808-2b76-4eea-92fd-aa11de084f7d';

  console.log('Testing runIssueEngine on audit:', auditId);
  const t0 = Date.now();
  await runIssueEngine(auditId);
  console.log('runIssueEngine finished in', Date.now() - t0, 'ms');

  const issues = db.prepare('SELECT COUNT(*) as c FROM seo_issues WHERE audit_id = ?').get(auditId);
  console.log('Generated issues count:', issues.c);

  console.log('Testing runDetailedCheckEngine...');
  const t1 = Date.now();
  await runDetailedCheckEngine(auditId);
  console.log('runDetailedCheckEngine finished in', Date.now() - t1, 'ms');

  const checks = db.prepare('SELECT COUNT(*) as c FROM audit_checks WHERE audit_id = ?').get(auditId);
  console.log('Generated checks count:', checks.c);

  console.log('Testing calculateAuditScore...');
  const t2 = Date.now();
  await calculateAuditScore(auditId);
  console.log('calculateAuditScore finished in', Date.now() - t2, 'ms');

  console.log('Testing analyzeAISearchReadiness...');
  const t3 = Date.now();
  const geo = await analyzeAISearchReadiness(auditId);
  console.log('analyzeAISearchReadiness finished in', Date.now() - t3, 'ms', 'Score:', geo.overallScore);
})();
