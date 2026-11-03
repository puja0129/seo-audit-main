const { getDB } = require('../database/init');
const db = getDB();

console.log('--- Testing Admin Queries ---');
const totalUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get()?.cnt || 0;
const activeUsers = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE status = 'active'").get()?.cnt || 0;
const disabledUsers = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE status != 'active'").get()?.cnt || 0;
const totalAudits = db.prepare('SELECT COUNT(*) as cnt FROM audits').get()?.cnt || 0;
const completedAudits = db.prepare("SELECT COUNT(*) as cnt FROM audits WHERE status = 'completed'").get()?.cnt || 0;
const failedAudits = db.prepare("SELECT COUNT(*) as cnt FROM audits WHERE status = 'failed'").get()?.cnt || 0;

const totalWebsitesQuery = "SELECT COUNT(DISTINCT domain) as cnt FROM audits WHERE domain IS NOT NULL";
const totalWebsitesResult = db.prepare(totalWebsitesQuery).get();
console.log('totalUsers:', totalUsers, 'active:', activeUsers, 'disabled:', disabledUsers);
console.log('totalAudits:', totalAudits, 'completed:', completedAudits, 'failed:', failedAudits);
console.log('totalWebsitesResult for "' + totalWebsitesQuery + '":', totalWebsitesResult);

const distinctDomainRows = db.prepare("SELECT DISTINCT domain FROM audits WHERE domain IS NOT NULL").all();
console.log('distinctDomainRows length:', distinctDomainRows.length);
console.log('distinctDomainRows sample:', distinctDomainRows.slice(0, 10));

const allAudits = db.prepare("SELECT id, domain, target_url, url, status FROM audits").all();
console.log('total audit rows in db:', allAudits.length);
const domains = allAudits.map(a => a.domain);
console.log('Sample audit domains:', domains.slice(0, 20));
const nonNullDomains = domains.filter(d => d !== null && d !== undefined && d !== '');
console.log('Non-null domains count:', nonNullDomains.length);
const uniqueSet = new Set(nonNullDomains);
console.log('Unique non-null domains Set size:', uniqueSet.size, Array.from(uniqueSet).slice(0, 10));
