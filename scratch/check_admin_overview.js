const db = require('../database/init').getDB();

try {
  const totalUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get()?.cnt || 0;
  const activeUsers = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE account_status = ?").get('active')?.cnt || 0;
  const totalAudits = db.prepare('SELECT COUNT(*) as cnt FROM audits').get()?.cnt || 0;
  const completedAudits = db.prepare("SELECT COUNT(*) as cnt FROM audits WHERE status = 'completed'").get()?.cnt || 0;
  const failedAudits = db.prepare("SELECT COUNT(*) as cnt FROM audits WHERE status = 'failed'").get()?.cnt || 0;
  const totalWebsites = db.prepare("SELECT COUNT(DISTINCT domain) as cnt FROM audits WHERE domain IS NOT NULL").get()?.cnt || 0;
  const totalReports = db.prepare('SELECT COUNT(*) as cnt FROM audit_reports').get()?.cnt || 0;

  console.log(JSON.stringify({ totalUsers, activeUsers, totalAudits, completedAudits, failedAudits, totalWebsites, totalReports }, null, 2));
  console.log('\n--- Raw queries ---');
  console.log('totalWebsites raw:', db.prepare("SELECT COUNT(DISTINCT domain) as cnt FROM audits WHERE domain IS NOT NULL").get());
  console.log('totalReports raw:', db.prepare('SELECT COUNT(*) as cnt FROM audit_reports').get());
  console.log('totalUsers raw:', db.prepare('SELECT COUNT(*) as cnt FROM users').get());
  console.log('totalAudits raw:', db.prepare('SELECT COUNT(*) as cnt FROM audits').get());
  console.log('completedAudits raw:', db.prepare("SELECT COUNT(*) as cnt FROM audits WHERE status = 'completed'").get());
} catch(e) {
  console.error('ERROR:', e.message);
  console.error(e.stack);
}

