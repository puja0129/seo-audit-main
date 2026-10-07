'use strict';

const { getDB } = require('../database/init');
const { compareAudits } = require('../services/historyService');

// Test the winning/losing pages logic by creating 3 controlled audits in DB
function testWinningLosing() {
  const db = getDB();

  const auditAId = 'test_audit_winner_a';
  const auditBId = 'test_audit_winner_b';
  const auditCId = 'test_audit_loser_c';

  // Clean up
  [auditAId, auditBId, auditCId].forEach(id => {
    db.prepare('DELETE FROM audits WHERE id = ?').run(id);
    db.prepare('DELETE FROM audit_pages WHERE audit_id = ?').run(id);
    db.prepare('DELETE FROM seo_issues WHERE audit_id = ?').run(id);
  });

  const now = new Date().toISOString();

  // Insert Audits
  db.prepare(`INSERT INTO audits (id, url, domain, status, created_at, finished_at, score) VALUES (?, ?, ?, 'completed', ?, ?, 80)`).run(auditAId, 'http://testsite.com', 'testsite.com', now, now);
  db.prepare(`INSERT INTO audits (id, url, domain, status, created_at, finished_at, score) VALUES (?, ?, ?, 'completed', ?, ?, 90)`).run(auditBId, 'http://testsite.com', 'testsite.com', now, now);
  db.prepare(`INSERT INTO audits (id, url, domain, status, created_at, finished_at, score) VALUES (?, ?, ?, 'completed', ?, ?, 70)`).run(auditCId, 'http://testsite.com', 'testsite.com', now, now);

  // Insert Page records
  // Page in Audit A: 500ms, 5 issues
  db.prepare(`INSERT INTO audit_pages (id, audit_id, url, http_status, response_time) VALUES (90001, ?, 'http://testsite.com/target', 200, 500)`).run(auditAId);
  for (let i = 1; i <= 5; i++) {
    db.prepare(`INSERT INTO seo_issues (audit_id, page_id, issue_code, severity, title) VALUES (?, 90001, ?, 'medium', ?)`).run(auditAId, `ISSUE_${i}`, `Issue ${i}`);
  }

  // Page in Audit B: 300ms, 2 issues
  db.prepare(`INSERT INTO audit_pages (id, audit_id, url, http_status, response_time) VALUES (90002, ?, 'http://testsite.com/target', 200, 300)`).run(auditBId);
  for (let i = 1; i <= 2; i++) {
    db.prepare(`INSERT INTO seo_issues (audit_id, page_id, issue_code, severity, title) VALUES (?, 90002, ?, 'medium', ?)`).run(auditBId, `ISSUE_${i}`, `Issue ${i}`);
  }

  // Page in Audit C: 900ms, 8 issues
  db.prepare(`INSERT INTO audit_pages (id, audit_id, url, http_status, response_time) VALUES (90003, ?, 'http://testsite.com/target', 200, 900)`).run(auditCId);
  for (let i = 1; i <= 8; i++) {
    db.prepare(`INSERT INTO seo_issues (audit_id, page_id, issue_code, severity, title) VALUES (?, 90003, ?, 'medium', ?)`).run(auditCId, `ISSUE_${i}`, `Issue ${i}`);
  }

  // Test 1: Compare A to B (B is improved -> should be in winningPages)
  const compAB = compareAudits(auditAId, auditBId);
  console.log('--- A -> B Comparison (Improvement) ---');
  console.log('Winning Pages Count:', compAB.pages.winningPagesCount);
  console.log('Winning Pages:', JSON.stringify(compAB.pages.winningPages, null, 2));
  console.log('Losing Pages Count:', compAB.pages.losingPagesCount);

  // Test 2: Compare B to C (C is degraded -> should be in losingPages)
  const compBC = compareAudits(auditBId, auditCId);
  console.log('\n--- B -> C Comparison (Degradation) ---');
  console.log('Winning Pages Count:', compBC.pages.winningPagesCount);
  console.log('Losing Pages Count:', compBC.pages.losingPagesCount);
  console.log('Losing Pages:', JSON.stringify(compBC.pages.losingPages, null, 2));

  // Clean up
  [auditAId, auditBId, auditCId].forEach(id => {
    db.prepare('DELETE FROM audits WHERE id = ?').run(id);
    db.prepare('DELETE FROM audit_pages WHERE audit_id = ?').run(id);
    db.prepare('DELETE FROM seo_issues WHERE audit_id = ?').run(id);
  });

  const test1Ok = compAB.pages.winningPagesCount === 1 && compAB.pages.winningPages[0].url === 'http://testsite.com/target';
  const test2Ok = compBC.pages.losingPagesCount === 1 && compBC.pages.losingPages[0].url === 'http://testsite.com/target';

  if (test1Ok && test2Ok) {
    console.log('\nWINNING & LOSING PAGES FULLY VERIFIED END-TO-END!');
  } else {
    console.error('\nFAILED verification!');
    process.exit(1);
  }
}

testWinningLosing();
