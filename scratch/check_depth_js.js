const { getDB } = require('../database/init');
const db = getDB();
const pages = db.prepare('SELECT url, crawl_depth FROM audit_pages').all();
console.log('Total pages in DB:', pages.length);
const depthCounts = {};
for (const p of pages) {
  const d = p.crawl_depth !== undefined ? p.crawl_depth : 'undefined';
  depthCounts[d] = (depthCounts[d] || 0) + 1;
}
console.log('Depth distribution:', depthCounts);
