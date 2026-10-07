const { getDB } = require('../database/init');
const { compareAudits } = require('../services/historyService');

const db = getDB();
const audits = db.prepare("SELECT id, url, overall_score, created_at FROM audits WHERE status = 'completed' AND url LIKE '%127.0.0.1:4000%' ORDER BY created_at DESC LIMIT 2").all();

console.log('Audits to compare:', audits);
if (audits.length >= 2) {
  const result = compareAudits(audits[1].id, audits[0].id);
  console.log('--- Comparison Results ---');
  console.log('Baseline:', result.baseline.id, 'Overall:', result.baseline.overallScore);
  console.log('Comparison:', result.comparison.id, 'Overall:', result.comparison.overallScore);
  console.log('Trajectory:', result.trajectory);
  console.log('Common Pages:', result.pages.commonCount);
  console.log('Winning Pages Count:', result.pages.winningPagesCount);
  console.log('Losing Pages Count:', result.pages.losingPagesCount);
  console.log('Winning Pages Sample:', result.pages.winningPages.slice(0, 2));
  console.log('Losing Pages Sample:', result.pages.losingPages.slice(0, 2));
  console.log('Keywords Status:', result.keywords.status);
} else {
  console.log('Need 2 audits for 127.0.0.1:4000 to test comparison.');
}
