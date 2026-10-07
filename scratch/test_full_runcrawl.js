const { initDatabase, getDB } = require('../database/init');
const { runCrawl } = require('../services/crawler');
const crypto = require('crypto');

(async () => {
  initDatabase();
  const db = getDB();
  const auditId = crypto.randomUUID();
  const baseUrl = 'http://127.0.0.1:4000/';

  db.prepare(`INSERT INTO audits (id, url, domain, status, max_pages, max_depth, audit_mode, created_at)
    VALUES (?, ?, '127.0.0.1', 'pending', 50, 3, 'local', ?)`).run(auditId, baseUrl, new Date().toISOString());

  console.log('Testing full runCrawl...');
  try {
    await runCrawl(auditId);
    console.log('SUCCESS! runCrawl finished.');
  } catch (e) {
    console.error('runCrawl threw:', e);
  }

  const audit = db.prepare('SELECT status, pages_discovered, pages_analyzed, issues_found, current_stage FROM audits WHERE id = ?').get(auditId);
  console.log('Audit in DB:', audit);
  process.exit(0);
})();
