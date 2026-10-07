const r = JSON.parse(require('fs').readFileSync('scratch/controlled_audit_result.json'));
const codes = ['TECH_TEMP_302_REDIRECT', 'TECH_ORPHAN_PAGES', 'TECH_CRAWL_DEPTH', 'IMAGE_ALT_PRESENT'];
const found = r.checks.filter(c => codes.includes(c.check_code));
for (const f of found) {
  console.log(`${f.check_code} => Status: ${f.status} | Score: ${f.score} | Evidence: ${f.evidence}`);
}
