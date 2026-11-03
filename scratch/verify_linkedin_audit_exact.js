const db = require('../database/init').getDB();

const auditId = '96a45c37-2356-49a2-90da-a28d18b5ad88';

const allIssues = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(auditId);
console.log('Total issues:', allIssues.length);

const bySeverity = {};
const byCode = {};
allIssues.forEach(iss => {
  const sev = iss.severity || 'unknown';
  bySeverity[sev] = (bySeverity[sev] || 0) + 1;
  const c = `${iss.category || 'none'}:${iss.code || iss.check_code || 'none'}:${iss.title || 'no-title'}`;
  byCode[c] = (byCode[c] || 0) + 1;
});

console.log('\nBY SEVERITY:');
console.log(JSON.stringify(bySeverity, null, 2));

console.log('\nBY CODE/TITLE:');
console.log(JSON.stringify(byCode, null, 2));

const allPages = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ?').all(auditId);
console.log('\nTOTAL PAGES:', allPages.length);
const statuses = {};
allPages.forEach(p => {
  const s = p.http_status === null ? 'null' : String(p.http_status);
  statuses[s] = (statuses[s] || 0) + 1;
});
console.log('PAGE HTTP STATUSES:', JSON.stringify(statuses, null, 2));
