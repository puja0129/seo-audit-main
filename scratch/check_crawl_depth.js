const { getDB } = require('../database/init');
const db = getDB();
const depths = db.prepare('SELECT crawl_depth, COUNT(*) as cnt FROM audit_pages GROUP BY crawl_depth ORDER BY crawl_depth').all();
console.log('Crawl depths in DB:', depths);

const pagesByDepth = db.prepare('SELECT url, crawl_depth FROM audit_pages WHERE crawl_depth > 1 LIMIT 10').all();
console.log('Sample pages with crawl_depth > 1:', pagesByDepth);
