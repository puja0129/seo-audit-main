const db = require('../database/init').getDB();
const { runIssueEngine } = require('../services/issueEngine');

const auditId = '96a45c37-2356-49a2-90da-a28d18b5ad88';

(async () => {
  console.log('Running issueEngine on LinkedIn audit:', auditId);
  await runIssueEngine(auditId);

  const issues = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(auditId);
  console.log('Total issues found:', issues.length);

  const bySev = {};
  const byCode = {};
  issues.forEach(i => {
    bySev[i.severity] = (bySev[i.severity] || 0) + 1;
    const key = `${i.category}:${i.code || i.issue_code}:${i.title}`;
    byCode[key] = (byCode[key] || 0) + 1;
  });

  console.log('\nBY SEVERITY:');
  console.log(JSON.stringify(bySev, null, 2));

  console.log('\nBY CODE/TITLE:');
  console.log(JSON.stringify(byCode, null, 2));
})();

