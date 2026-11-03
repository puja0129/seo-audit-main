/**
 * Step 3: Trace the active LinkedIn audit and all its sub-records
 */
const db = require('../database/init').getDB();

const LINKEDIN_DOMAIN = 'www.linkedin.com';

// Find the audit
const audits = db.prepare("SELECT * FROM audits WHERE domain = ? ORDER BY created_at DESC").all(LINKEDIN_DOMAIN);
console.log('=== LINKEDIN AUDITS ===');
console.log('Found:', audits.length);
audits.forEach((a, i) => {
  console.log(`\nAudit #${i+1}:`, JSON.stringify({
    id: a.id,
    url: a.url,
    domain: a.domain,
    status: a.status,
    audit_mode: a.audit_mode,
    overall_score: a.overall_score,
    pages_discovered: a.pages_discovered,
    pages_analyzed: a.pages_analyzed,
    indexability_score: a.indexability_score,
    max_pages: a.max_pages,
    created_at: a.created_at,
    user_id: a.user_id
  }, null, 2));
});

if (audits.length === 0) { console.log('No LinkedIn audits found.'); process.exit(0); }

const auditId = audits[0].id;
console.log('\n=== AUDIT PAGES for', auditId.slice(0,8), '... ===');

// Page count
const pageCount = db.prepare('SELECT COUNT(*) as cnt FROM audit_pages WHERE audit_id = ?').get(auditId);
console.log('Total pages:', pageCount?.cnt);

// Sample pages
const pages = db.prepare('SELECT url, http_status, is_indexable, robots_blocked, noindex, page_title FROM audit_pages WHERE audit_id = ? LIMIT 10').all(auditId);
console.log('Sample pages (first 10):');
pages.forEach(p => console.log(' -', JSON.stringify({url: p.url, status: p.http_status, indexable: p.is_indexable, robots: p.robots_blocked, noindex: p.noindex, title: (p.page_title||'').slice(0,40)})));

// Indexable count
const indexable = db.prepare('SELECT COUNT(*) as cnt FROM audit_pages WHERE audit_id = ? AND is_indexable = 1').get(auditId);
const nonIndexable = db.prepare('SELECT COUNT(*) as cnt FROM audit_pages WHERE audit_id = ? AND (is_indexable = 0 OR is_indexable IS NULL)').get(auditId);
console.log('\nIndexable pages:', indexable?.cnt);
console.log('Non-indexable pages:', nonIndexable?.cnt);

// Issues by severity
console.log('\n=== SEO ISSUES ===');
const issuesBySev = db.prepare("SELECT severity, COUNT(*) as cnt FROM seo_issues WHERE audit_id = ? GROUP BY severity").all(auditId);
console.log('Issues by severity:', JSON.stringify(issuesBySev));

const totalIssues = db.prepare('SELECT COUNT(*) as cnt FROM seo_issues WHERE audit_id = ?').get(auditId);
console.log('Total issues:', totalIssues?.cnt);

// Sample critical issues
const critIssues = db.prepare("SELECT check_code, severity, page_url, title, description FROM seo_issues WHERE audit_id = ? AND severity = 'critical' LIMIT 5").all(auditId);
console.log('\nSample CRITICAL issues:');
critIssues.forEach(iss => console.log(' -', JSON.stringify({code: iss.check_code, page: (iss.page_url||'').slice(0,60), title: (iss.title||'').slice(0,50)})));

// audit_checks table
console.log('\n=== AUDIT CHECKS ===');
const checksBySev = db.prepare("SELECT severity, COUNT(*) as cnt FROM audit_checks WHERE audit_id = ? GROUP BY severity").all(auditId);
console.log('Checks by severity:', JSON.stringify(checksBySev));
const checksTotal = db.prepare('SELECT COUNT(*) as cnt FROM audit_checks WHERE audit_id = ?').get(auditId);
console.log('Total audit checks:', checksTotal?.cnt);

// Score engine
console.log('\n=== SCORE ENGINE ===');
try {
  const { calculateAuditScore } = require('../services/scoreEngine');
  const score = calculateAuditScore(auditId);
  console.log('Calculated score:', JSON.stringify(score, null, 2));
} catch(e) {
  console.log('Score engine error:', e.message);
}

// Check data source — is it real crawl or fixture?
console.log('\n=== DATA ORIGIN CHECK ===');
const samplePage = db.prepare("SELECT url, crawl_depth, content_hash, http_status FROM audit_pages WHERE audit_id = ? LIMIT 3").all(auditId);
console.log('Page records:', JSON.stringify(samplePage, null, 2));
console.log('Audit mode:', audits[0].audit_mode);
console.log('Status:', audits[0].status);
console.log('pages_discovered field:', audits[0].pages_discovered);
console.log('pages_analyzed field:', audits[0].pages_analyzed);

