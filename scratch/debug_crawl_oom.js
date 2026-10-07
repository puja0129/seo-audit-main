const { initDatabase, getDB } = require('../database/init');
const { runCrawl } = require('../services/crawler');
const crypto = require('crypto');

(async () => {
  console.log('--- Initializing DB ---');
  initDatabase();
  console.log('Heap after initDB:', Math.round(process.memoryUsage().heapUsed / 1024 / 1024), 'MB');

  const auditId = crypto.randomUUID();
  const db = getDB();
  db.prepare(`INSERT INTO audits 
    (id, url, domain, status, max_pages, max_depth, audit_mode, created_at)
    VALUES (?, ?, ?, 'pending', 50, 3, 'local', ?)`).run(
    auditId, 'http://127.0.0.1:4000/', '127.0.0.1', new Date().toISOString()
  );

  console.log('Heap after insert audit:', Math.round(process.memoryUsage().heapUsed / 1024 / 1024), 'MB');

  const interval = setInterval(() => {
    const mem = process.memoryUsage();
    console.log(`[HEAP MONITOR] Used: ${Math.round(mem.heapUsed/1024/1024)}MB | Total: ${Math.round(mem.heapTotal/1024/1024)}MB | RSS: ${Math.round(mem.rss/1024/1024)}MB`);
  }, 1000);

  try {
    console.log('Starting runCrawl...');
    await runCrawl(auditId);
    console.log('runCrawl finished successfully!');
  } catch (err) {
    console.error('runCrawl error:', err);
  } finally {
    clearInterval(interval);
    const audit = db.prepare('SELECT status, pages_discovered, pages_analyzed, issues_found FROM audits WHERE id = ?').get(auditId);
    console.log('Final audit record:', audit);
    process.exit(0);
  }
})();
