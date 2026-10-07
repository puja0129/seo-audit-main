const { initDatabase, getDB } = require('../database/init');

initDatabase();
const db = getDB();
const auditId = '872cc49e-6ba4-4353-8128-a5f7870a945d';

console.log('Query 1: SELECT * FROM audits WHERE id = ?');
let t = Date.now();
const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
console.log('Result 1 in', Date.now() - t, 'ms:', audit?.id, audit?.status);

console.log('Query 2: issuesCount aggregation...');
t = Date.now();
const issuesCount = db.prepare(`SELECT 
  SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical,
  SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high,
  SUM(CASE WHEN severity = 'medium' THEN 1 ELSE 0 END) as medium,
  SUM(CASE WHEN severity = 'low' THEN 1 ELSE 0 END) as low,
  COUNT(*) as total
  FROM seo_issues WHERE audit_id = ?`).get(auditId);
console.log('Result 2 in', Date.now() - t, 'ms:', issuesCount);

console.log('Query 3: sitemap_results...');
t = Date.now();
const sitemap = db.prepare('SELECT * FROM sitemap_results WHERE audit_id = ?').get(auditId);
console.log('Result 3 in', Date.now() - t, 'ms:', sitemap?.id);

console.log('Query 4: robots_results...');
t = Date.now();
const robots = db.prepare('SELECT * FROM robots_results WHERE audit_id = ?').get(auditId);
console.log('Result 4 in', Date.now() - t, 'ms:', robots?.id);

console.log('Query 5: indexableCount...');
t = Date.now();
const indexableCount = db.prepare(
  'SELECT COUNT(*) as cnt FROM audit_pages WHERE audit_id = ? AND is_indexable = 1'
).get(auditId)?.cnt || 0;
console.log('Result 5 in', Date.now() - t, 'ms:', indexableCount);
