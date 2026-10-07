const { getDB } = require('../database/init');
const { findInternalLinkOpportunities } = require('../services/keywordService');

const db = getDB();
const audits = db.prepare("SELECT id, url, pages_analyzed FROM audits WHERE status = 'completed' AND pages_analyzed > 5").all();
console.log('Audits with >5 pages:', audits.length);
for (const a of audits) {
  const result = findInternalLinkOpportunities(a.id);
  console.log(`Audit ${a.id} (${a.url}, ${a.pages_analyzed} pages): ${result.totalOpportunities} opportunities`);
  if (result.opportunities.length > 0) {
    console.log('Sample:', result.opportunities[0].sourceUrl, '->', result.opportunities[0].targetUrl, 'anchor:', result.opportunities[0].suggestedAnchor);
  }
}
