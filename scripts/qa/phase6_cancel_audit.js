const axios = require('axios');
const { getDB, initDatabase } = require('../../database/init');

const BASE_URL = 'http://127.0.0.1:3000';

async function testPhase6Cancel() {
  console.log('========================================================================');
  console.log('            PHASE 6: REAL CANCEL AUDIT VERIFICATION                     ');
  console.log('========================================================================\n');

  initDatabase();
  const db = getDB();

  // 1. Authenticate as admin
  const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
    usernameOrEmail: 'PUJA',
    password: process.env.ADMIN_PASSWORD || ''
  });
  const token = loginRes.data.token;

  // 2. Launch a multi-page crawl audit
  const createRes = await axios.post(`${BASE_URL}/api/audits`, {
    url: 'https://news.ycombinator.com',
    max_pages: 50,
    max_depth: 3
  }, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const auditId = createRes.data.auditId;
  console.log(`[1. LAUNCH] Multi-page audit started -> Audit ID: ${auditId}`);

  // 3. Immediately send cancellation request
  console.log('[2. CANCEL] Dispatching POST /api/audits/:id/cancel...');
  const cancelRes = await axios.post(`${BASE_URL}/api/audits/${auditId}/cancel`, {}, {
    headers: { Authorization: `Bearer ${token}` },
    validateStatus: () => true
  });
  console.log(`   Cancel HTTP Status: ${cancelRes.status}`);
  console.log('   Cancel Response:', cancelRes.data);

  // 4. Wait 1.5 seconds and inspect DB state
  await new Promise(r => setTimeout(r, 1500));
  db.lastLoadedMtime = 0;
  db.load();
  const cancelledAudit = db.prepare('SELECT id, status, current_stage, current_activity, error_message FROM audits WHERE id = ?').get(auditId);
  console.log('[3. DB STATE AFTER CANCEL]:');
  console.log('   Status          :', cancelledAudit?.status);
  console.log('   Current Stage   :', cancelledAudit?.current_stage);
  console.log('   Current Activity:', cancelledAudit?.current_activity);
  console.log('   Error Message   :', cancelledAudit?.error_message);

  const statusValid = cancelledAudit?.status === 'cancelled' || cancelledAudit?.status === 'cancelling';
  console.log(`   [CHECK] Status is cancelled/cancelling: ${statusValid ? 'PASS' : 'FAIL'}`);

  // 5. Verify a new audit can be immediately launched (concurrency lock released)
  console.log('\n[4. LOCK RELEASE VERIFICATION] Launching second audit to verify slot is available...');
  const secondRes = await axios.post(`${BASE_URL}/api/audits`, {
    url: 'https://example.com',
    max_pages: 1
  }, {
    headers: { Authorization: `Bearer ${token}` },
    validateStatus: () => true
  });
  console.log(`   Second Audit Status: ${secondRes.status} (Audit ID: ${secondRes.data?.auditId})`);
  const lockReleased = secondRes.status === 200 && secondRes.data?.success;
  console.log(`   [CHECK] Lock released and subsequent audit permitted: ${lockReleased ? 'PASS' : 'FAIL'}`);

  console.log('\n========================================================================');
  console.log(`PHASE 6 SUMMARY: Cancellation verification ${statusValid && lockReleased ? 'PASSED' : 'FAILED'}`);
  console.log('========================================================================\n');
}

testPhase6Cancel().catch(console.error);
