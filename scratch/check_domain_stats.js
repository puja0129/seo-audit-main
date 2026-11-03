const db = require('../database/init').getDB();

const domains = db.prepare('SELECT DISTINCT domain FROM audits WHERE domain IS NOT NULL ORDER BY domain').all();
console.log('Unique domains (' + domains.length + '):', JSON.stringify(domains.map(r => r.domain)));

const nullDomains = db.prepare("SELECT COUNT(*) as cnt FROM audits WHERE domain IS NULL OR domain = ''").get();
console.log('Audits with NULL/empty domain:', nullDomains.cnt);

// Check audit with null domain
const nullAudit = db.prepare("SELECT id, url, domain, status, created_at FROM audits WHERE domain IS NULL OR domain = '' LIMIT 5").all();
console.log('Null-domain audits:', JSON.stringify(nullAudit, null, 2));

// Summary stats vs screenshot
console.log('\n=== Current DB state vs screenshot ===');
console.log('totalUsers:', db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt, '(screenshot: 96)');
console.log('totalAudits:', db.prepare('SELECT COUNT(*) as cnt FROM audits').get().cnt, '(screenshot: 81)');
console.log('totalWebsites:', db.prepare('SELECT COUNT(DISTINCT domain) as cnt FROM audits WHERE domain IS NOT NULL').get().cnt, '(screenshot: 0)');
console.log('totalReports:', db.prepare('SELECT COUNT(*) as cnt FROM audit_reports').get().cnt, '(screenshot: 45)');

