const db = require('../database/init').getDB();
const { runIssueEngine } = require('../services/issueEngine');
const { calculateAuditScore } = require('../services/scoreEngine');

const auditId = '96a45c37-2356-49a2-90da-a28d18b5ad88';

(async () => {
  console.log('Recalculating issues and score for LinkedIn audit...');
  await runIssueEngine(auditId);
  const scoreResult = await calculateAuditScore(auditId);
  console.log('Score result:', JSON.stringify(scoreResult, null, 2));

  // Update audit status to blocked
  db.prepare(`UPDATE audits SET
    status = 'blocked',
    current_stage = 'Crawl Blocked by Target',
    current_activity = 'All 50 discovered pages were disallowed by target robots.txt. SEO health score unavailable.',
    issues_found = (SELECT COUNT(*) FROM seo_issues WHERE audit_id = ?)
    WHERE id = ?
  `).run(auditId, auditId);

  if (typeof db.forceSave === 'function') db.forceSave();

  const finalAudit = db.prepare('SELECT id, status, overall_score, score_status, current_stage, issues_found FROM audits WHERE id = ?').get(auditId);
  console.log('\nFinal stored LinkedIn audit:');
  console.log(JSON.stringify(finalAudit, null, 2));

  const issuesSummary = db.prepare('SELECT severity, COUNT(*) as cnt FROM seo_issues WHERE audit_id = ? GROUP BY severity').all(auditId);
  console.log('\nIssues by severity:');
  console.log(JSON.stringify(issuesSummary, null, 2));
})();

