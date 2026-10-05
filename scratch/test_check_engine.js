const { initDatabase, getDB } = require('../database/init');
initDatabase();
const { runDetailedCheckEngine, getAuditChecks } = require('../services/detailedCheckEngine');

const db = getDB();
const audits = db.prepare('SELECT id FROM audits LIMIT 1').all();
console.log('Audits in DB:', audits.length);

if (audits.length > 0) {
  const auditId = audits[0].id;
  console.log('Testing detailedCheckEngine on audit:', auditId);
  runDetailedCheckEngine(auditId).then(res => {
    console.log('Check engine completed successfully!');
    console.log('Total checks:', res.summary.total);
    console.log('Passed:', res.summary.passed);
    console.log('Warnings:', res.summary.warnings);
    console.log('Failed:', res.summary.failed);
    const checksRes = getAuditChecks(auditId);
    console.log('Categories found:', Object.keys(checksRes.categories));
  }).catch(err => {
    console.error('Check engine error:', err);
  });
} else {
  console.log('No audits found to test on, but modules loaded successfully!');
}
