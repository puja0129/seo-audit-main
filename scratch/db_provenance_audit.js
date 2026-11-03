/**
 * Step 1: Database provenance audit
 * Identify test vs real records using naming patterns, user IDs, and metadata
 */
const db = require('../database/init').getDB();

// --- Users ---
const allUsers = db.prepare("SELECT id, username, email, role, account_status, created_at FROM users ORDER BY created_at ASC").all();
const adminUser = allUsers.find(u => u.role === 'admin');
const testUsers = allUsers.filter(u =>
  /^(test|qa|race|reg_|user_|userA|userB|tenant|sample|fixture)/i.test(u.username) ||
  /test.*@|@test\.|example\.com|example\.org/i.test(u.email)
);
const realUsers = allUsers.filter(u => !testUsers.includes(u));

console.log('=== USERS ===');
console.log('Total:', allUsers.length);
console.log('Admin (PUJA):', adminUser ? `${adminUser.username} / ${adminUser.email} / status:${adminUser.account_status}` : 'NOT FOUND');
console.log('Likely test users:', testUsers.length);
console.log('Likely real users:', realUsers.length);
console.log('Real user list:', JSON.stringify(realUsers.map(u => ({id: u.id.slice(0,8), username: u.username, email: u.email.replace(/(.{2}).*@/, '$1***@'), role: u.role, status: u.account_status})), null, 2));

// --- Audits ---
const allAudits = db.prepare("SELECT id, url, domain, status, audit_mode, user_id, created_at FROM audits ORDER BY created_at ASC").all();
const testAuditPatterns = /^(test_|audit_a_|audit_b_|audit_adm_|race_|fixture|1eb8|7c72|tenant1|tenant2|siteserve-demo)/i;
const testAudits = allAudits.filter(a =>
  testAuditPatterns.test(a.id) ||
  /example-a|example-b|example-admin|siteserve-demo|tenant[12]\.com|127\.0\.0\.1/i.test(a.domain || '') ||
  /^test_/i.test(a.id)
);
const realAudits = allAudits.filter(a => !testAudits.includes(a));

console.log('\n=== AUDITS ===');
console.log('Total:', allAudits.length);
console.log('Likely test audits:', testAudits.length);
console.log('Likely real audits:', realAudits.length);
console.log('Real audits:', JSON.stringify(realAudits.map(a => ({id: a.id.slice(0,8), url: a.url, domain: a.domain, status: a.status, mode: a.audit_mode, created: a.created_at})), null, 2));

// --- Reports ---
const allReports = db.prepare("SELECT id, filename, audit_id, user_id, created_at FROM audit_reports ORDER BY created_at ASC").all();
const testReports = allReports.filter(r =>
  testAuditPatterns.test(r.audit_id || '') ||
  /example-a|example-b|example-admin|siteserve-demo|tenant[12]/i.test(r.filename || '')
);
const realReports = allReports.filter(r => !testReports.includes(r));

console.log('\n=== REPORTS ===');
console.log('Total:', allReports.length);
console.log('Likely test reports:', testReports.length);
console.log('Likely real reports:', realReports.length);
console.log('Real reports:', JSON.stringify(realReports.map(r => ({id: String(r.id || '').slice(0,8), file: r.filename, audit: String(r.audit_id || '').slice(0,8), created: r.created_at})), null, 2));

// --- Null domain check ---
const nullDomains = db.prepare("SELECT id, url, domain, status, created_at FROM audits WHERE domain IS NULL OR domain = ''").all();
console.log('\n=== NULL DOMAIN AUDITS ===');
console.log('Count:', nullDomains.length);
console.log(JSON.stringify(nullDomains, null, 2));

