const assert = require('assert');
const { initDatabase, getDB } = require('./database/init');
const express = require('express');

// Dummy setup
initDatabase();

const app = express();
app.use(express.json());
// Mock auth middleware for test
app.use((req, res, next) => {
  req.user = { id: 'test-user', role: 'admin' };
  next();
});
app.use('/api/growth', require('./routes/growth'));

const server = app.listen(3015);

async function fetchAPI(path, opts = {}) {
  const res = await fetch(`http://localhost:3015${path}`, opts);
  return { status: res.status, body: await res.json() };
}

async function runTests() {
  console.log('🧪 Starting Phase L Feature Verification Suite...');

  
  let passed = 0;
  let failed = 0;

  try {
    // 1. Leads
    const leadRes = await fetchAPI('/api/growth/leads', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test Lead', company: 'Test Corp' })
    });
    assert.strictEqual(leadRes.status, 200, 'POST /leads should return 200');
    assert.ok(leadRes.body.success, 'POST /leads success flag');
    assert.ok(leadRes.body.lead_id, 'POST /leads returns lead_id');

    const getLeads = await fetchAPI('/api/growth/leads');
    assert.strictEqual(getLeads.status, 200, 'GET /leads should return 200');
    assert.ok(getLeads.body.leads.length >= 1, 'GET /leads returns array');
    console.log('  ✅ [PASS] Leads API');
    passed++;
  } catch(e) {
    console.error('  ❌ [FAIL] Leads API:', e.message);
    failed++;
  }

  try {
    // 2. LinkedIn
    const liRes = await fetchAPI('/api/growth/linkedin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test Campaign' })
    });
    assert.strictEqual(liRes.status, 200, 'POST /linkedin should return 200');
    assert.ok(liRes.body.success, 'POST /linkedin success flag');

    const getLi = await fetchAPI('/api/growth/linkedin');
    assert.strictEqual(getLi.status, 200, 'GET /linkedin should return 200');
    assert.ok(getLi.body.campaigns.length >= 1, 'GET /linkedin returns array');
    console.log('  ✅ [PASS] LinkedIn API');
    passed++;
  } catch(e) {
    console.error('  ❌ [FAIL] LinkedIn API:', e.message);
    failed++;
  }

  try {
    // 3. Marketing
    const mkRes = await fetchAPI('/api/growth/marketing', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Promo 2026' })
    });
    assert.strictEqual(mkRes.status, 200, 'POST /marketing should return 200');
    assert.ok(mkRes.body.success, 'POST /marketing success flag');

    const getMk = await fetchAPI('/api/growth/marketing');
    assert.strictEqual(getMk.status, 200, 'GET /marketing should return 200');
    assert.ok(getMk.body.campaigns.length >= 1, 'GET /marketing returns array');
    console.log('  ✅ [PASS] Marketing API');
    passed++;
  } catch(e) {
    console.error('  ❌ [FAIL] Marketing API:', e.message);
    failed++;
  }

  console.log(`\n========================================================================`);
  console.log(`       PHASE L FEATURE VERIFICATION COMPLETED: ${passed}/${passed+failed} PASSED`);
  console.log(`========================================================================`);
  
  server.close();
  if (failed > 0) process.exit(1);
}

runTests();
