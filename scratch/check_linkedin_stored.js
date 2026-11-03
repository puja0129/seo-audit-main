const fs = require('fs');

const raw = fs.readFileSync('storage/seo_audit_data.json', 'utf8');
const data = JSON.parse(raw);

const audits = data.tables.audits || [];
const linkedinAudit = audits.find(a => a.id === '96a45c37-2356-49a2-90da-a28d18b5ad88' || (a.domain && a.domain.includes('linkedin')));

console.log('Found LinkedIn audit:', linkedinAudit ? {
  id: linkedinAudit.id,
  url: linkedinAudit.url,
  status: linkedinAudit.status,
  overall_score: linkedinAudit.overall_score,
  score_status: linkedinAudit.score_status,
  pages_discovered: linkedinAudit.pages_discovered,
  pages_analyzed: linkedinAudit.pages_analyzed,
  score_details: linkedinAudit.score_details ? JSON.parse(linkedinAudit.score_details) : null
} : 'NONE');

