const { getDB } = require('../database/init');
const { findInternalLinkOpportunities } = require('../services/keywordService');

const db = getDB();
const latestAudit = db.prepare("SELECT id, domain FROM audits WHERE status = 'completed' ORDER BY created_at DESC LIMIT 1").get();
if (latestAudit) {
  const result = findInternalLinkOpportunities(latestAudit.id);
  console.log('Audit ID:', latestAudit.id, latestAudit.domain);
  console.log('Total Opportunities:', result.totalOpportunities);
  if (result.opportunities.length > 0) {
    console.log('Sample opportunity:');
    console.log(JSON.stringify(result.opportunities[0], null, 2));
  }
} else {
  console.log('No completed audit found.');
}
