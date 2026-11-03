const { getDB } = require('../database/init');
const db = getDB();

const auditId = '96a45c37-2356-49a2-90da-a28d18b5ad88';
const existing = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);

if (existing) {
  const details = JSON.stringify({
    _reason: 'SEO score unavailable — insufficient crawl data',
    coverage: 0,
    analyzed_pages: 0,
    discovered_pages: 50
  });

  db.prepare(`UPDATE audits SET
    status = 'blocked',
    overall_score = NULL,
    technical_score = NULL,
    onpage_score = NULL,
    content_score = NULL,
    indexability_score = NULL,
    links_score = NULL,
    images_score = NULL,
    schema_score = NULL,
    score_status = 'unavailable',
    pages_discovered = 50,
    pages_analyzed = 0,
    score_details = ?
    WHERE id = ?`).run(details, auditId);

  if (db.forceSave) db.forceSave();
  console.log('✅ Synchronized LinkedIn audit record successfully.');
} else {
  console.log('Audit not found.');
}

const updated = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
console.log('Updated LinkedIn Audit in DB:', {
  id: updated.id,
  status: updated.status,
  overall_score: updated.overall_score,
  score_status: updated.score_status,
  pages_discovered: updated.pages_discovered,
  pages_analyzed: updated.pages_analyzed,
  score_details: updated.score_details
});

