/**
 * QA Phase 11: Issue Lifecycle Verification
 * Tests:
 *  - Issue status updates: open -> resolved, open -> ignored
 *  - Audit openIssuesCount / issues_found synchronization
 *  - Validation: invalid status rejected with 400
 *  - IDOR / Authorization enforcement on issue status changes
 */

'use strict';

const assert = require('assert');
const http = require('http');
const { getDB } = require('../../database/init');

const PORT = process.env.PORT || 3000;
const HOST = '127.0.0.1';

function request(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (body) {
      req.write(typeof body === 'object' ? JSON.stringify(body) : body);
    }
    req.end();
  });
}

async function run() {
  console.log('========================================================================');
  console.log('  PHASE 11: ISSUE LIFECYCLE & RESOLUTION VERIFICATION                  ');
  console.log('========================================================================\n');

  const db = getDB();
  let passed = 0;
  let total = 0;

  function test(desc, fn) {
    total++;
    try {
      fn();
      console.log(`  [PASS] ${desc}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${desc}: ${err.message}`);
    }
  }

  async function testAsync(desc, fn) {
    total++;
    try {
      await fn();
      console.log(`  [PASS] ${desc}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${desc}: ${err.message}`);
    }
  }

  // Setup test users & sessions in database
  const user1 = { id: 'u_lifecycle_user1', username: 'lifecycle_u1', email: 'user1@lifecycle.qa', role: 'user' };
  const user2 = { id: 'u_lifecycle_user2', username: 'lifecycle_u2', email: 'user2@lifecycle.qa', role: 'user' };
  const token1 = 'tok_lifecycle_user1_' + Date.now();
  const token2 = 'tok_lifecycle_user2_' + Date.now();
  const expiresAt = new Date(Date.now() + 86400000).toISOString();

  db.prepare(`INSERT OR REPLACE INTO users (id, username, email, full_name, role, audit_limit, audit_used, audit_status, account_status)
    VALUES (?, ?, ?, 'User One', 'user', 1, 0, 'available', 'active')`).run(user1.id, user1.username, user1.email);
  db.prepare(`INSERT OR REPLACE INTO users (id, username, email, full_name, role, audit_limit, audit_used, audit_status, account_status)
    VALUES (?, ?, ?, 'User Two', 'user', 1, 0, 'available', 'active')`).run(user2.id, user2.username, user2.email);

  db.prepare(`INSERT OR REPLACE INTO sessions (id, user_id, token, expires_at, created_at)
    VALUES (?, ?, ?, ?, datetime('now'))`).run('sess_1_' + Date.now(), user1.id, token1, expiresAt);
  db.prepare(`INSERT OR REPLACE INTO sessions (id, user_id, token, expires_at, created_at)
    VALUES (?, ?, ?, ?, datetime('now'))`).run('sess_2_' + Date.now(), user2.id, token2, expiresAt);

  const testAuditId = 'qa_audit_lifecycle_' + Date.now();
  db.prepare(`INSERT INTO audits (id, user_id, url, status, overall_score, issues_found, created_at)
    VALUES (?, ?, ?, 'completed', 85, 3, datetime('now'))`).run(testAuditId, user1.id, 'https://lifecycle-test.com');

  // Insert 3 test issues for user1's audit
  const issue1Id = 'iss_1_' + Date.now();
  const issue2Id = 'iss_2_' + Date.now();
  const issue3Id = 'iss_3_' + Date.now();

  db.prepare(`INSERT INTO seo_issues (id, audit_id, category, issue_code, title, severity, status)
    VALUES (?, ?, 'meta', 'MISSING_TITLE', 'Title Tag Missing', 'high', 'open')`).run(issue1Id, testAuditId);
  db.prepare(`INSERT INTO seo_issues (id, audit_id, category, issue_code, title, severity, status)
    VALUES (?, ?, 'content', 'THIN_CONTENT', 'Low Word Count', 'medium', 'open')`).run(issue2Id, testAuditId);
  db.prepare(`INSERT INTO seo_issues (id, audit_id, category, issue_code, title, severity, status)
    VALUES (?, ?, 'links', 'BROKEN_EXTERNAL_LINK', 'Dead Link Found', 'low', 'open')`).run(issue3Id, testAuditId);

  // Sync db if needed
  if (db.forceSave) db.forceSave();

  // Test 11.1: Unauthenticated request is rejected (401)
  await testAsync('11.1: Unauthenticated PATCH /api/audits/:id/issues/:issueId returns 401', async () => {
    const res = await request({
      hostname: HOST,
      port: PORT,
      path: `/api/audits/${testAuditId}/issues/${issue1Id}`,
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' }
    }, { status: 'resolved' });

    assert.strictEqual(res.status, 401);
  });

  // Test 11.2: IDOR protection - user2 cannot update user1's issue
  await testAsync('11.2: User2 receives 403 Forbidden attempting to update User1 issue', async () => {
    const res = await request({
      hostname: HOST,
      port: PORT,
      path: `/api/audits/${testAuditId}/issues/${issue1Id}`,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token2}`
      }
    }, { status: 'resolved' });

    assert.strictEqual(res.status, 403);
  });

  // Test 11.3: Validation - invalid status returns 400
  await testAsync('11.3: Invalid status string returns 400 Bad Request', async () => {
    const res = await request({
      hostname: HOST,
      port: PORT,
      path: `/api/audits/${testAuditId}/issues/${issue1Id}`,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token1}`
      }
    }, { status: 'invalid_status_xyz' });

    assert.strictEqual(res.status, 400);
    assert(res.data.error.includes("Must be 'open', 'resolved', or 'ignored'"));
  });

  // Test 11.4: Transition open -> resolved updates status and decrements open count
  await testAsync('11.4: Owner marks issue1 as resolved -> updates status and updates open issues count', async () => {
    const res = await request({
      hostname: HOST,
      port: PORT,
      path: `/api/audits/${testAuditId}/issues/${issue1Id}`,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token1}`
      }
    }, { status: 'resolved' });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.success, true);
    assert.strictEqual(res.data.openIssuesCount, 2);

    // Verify in database
    if (db.reload) { db.lastLoadedMtime = 0; db.load(); }
    const updated = db.prepare('SELECT status FROM seo_issues WHERE id = ?').get(issue1Id);
    assert.strictEqual(updated.status, 'resolved');
    const auditRow = db.prepare('SELECT issues_found FROM audits WHERE id = ?').get(testAuditId);
    assert.strictEqual(auditRow.issues_found, 2);
  });

  // Test 11.5: Transition open -> ignored updates status and decrements open count
  await testAsync('11.5: Owner marks issue2 as ignored -> updates status and updates open issues count', async () => {
    const res = await request({
      hostname: HOST,
      port: PORT,
      path: `/api/audits/${testAuditId}/issues/${issue2Id}`,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token1}`
      }
    }, { status: 'ignored' });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.success, true);
    assert.strictEqual(res.data.openIssuesCount, 1);

    if (db.reload) { db.lastLoadedMtime = 0; db.load(); }
    const updated = db.prepare('SELECT status FROM seo_issues WHERE id = ?').get(issue2Id);
    assert.strictEqual(updated.status, 'ignored');
    const auditRow = db.prepare('SELECT issues_found FROM audits WHERE id = ?').get(testAuditId);
    assert.strictEqual(auditRow.issues_found, 1);
  });

  // Test 11.6: Transition resolved -> open restores open issue
  await testAsync('11.6: Owner reopens issue1 (resolved -> open) -> increments open issues count', async () => {
    const res = await request({
      hostname: HOST,
      port: PORT,
      path: `/api/audits/${testAuditId}/issues/${issue1Id}`,
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token1}`
      }
    }, { status: 'open' });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.success, true);
    assert.strictEqual(res.data.openIssuesCount, 2);

    if (db.reload) { db.lastLoadedMtime = 0; db.load(); }
    const updated = db.prepare('SELECT status FROM seo_issues WHERE id = ?').get(issue1Id);
    assert.strictEqual(updated.status, 'open');
  });

  // Cleanup
  db.prepare('DELETE FROM seo_issues WHERE audit_id = ?').run(testAuditId);
  db.prepare('DELETE FROM audits WHERE id = ?').run(testAuditId);
  if (db.forceSave) db.forceSave();

  console.log('\n========================================================================');
  console.log(`  PHASE 11 TESTS COMPLETED: ${passed} / ${total} PASSED (${Math.round((passed / total) * 100)}%)`);
  console.log('========================================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Fatal error in Phase 11 test:', err);
  process.exit(1);
});
