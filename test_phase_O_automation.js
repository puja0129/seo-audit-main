const assert = require('assert');
const { initDatabase } = require('./database/init');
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
app.use('/api/automation', require('./routes/automation'));

const server = app.listen(3016);

async function fetchAPI(path, opts = {}) {
  const res = await fetch(`http://localhost:3016${path}`, opts);
  return { status: res.status, body: await res.json() };
}

async function runTests() {
  console.log('🧪 Starting Phase O Feature Verification Suite...');
  
  let passed = 0;
  let failed = 0;

  try {
    // 1. Create Workflow
    const wfRes = await fetchAPI('/api/automation/workflows', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Weekly Crawl + AI Drafts',
        description: 'Auto-crawl every Monday and generate AI drafts for low-scoring pages.',
        trigger_type: 'schedule',
        trigger_config: '0 0 * * 1',
        nodes: JSON.stringify([
          { type: 'crawl', config: { target: 'https://example.com', depth: 2 } },
          { type: 'ai_draft', config: { condition: 'score < 60' } }
        ]),
        status: 'active'
      })
    });
    assert.strictEqual(wfRes.status, 201, 'POST /workflows should return 201');
    assert.ok(wfRes.body.success, 'POST /workflows success flag');
    assert.ok(wfRes.body.workflow.id, 'Returns workflow id');

    const wfId = wfRes.body.workflow.id;

    // 2. Get Workflows
    const getWf = await fetchAPI('/api/automation/workflows');
    assert.strictEqual(getWf.status, 200, 'GET /workflows should return 200');
    assert.ok(getWf.body.workflows.length >= 1, 'Returns workflows array');
    console.log('  ✅ [PASS] Automation API (CRUD)');
    passed++;

    // 3. Run Workflow
    const runRes = await fetchAPI(`/api/automation/workflows/${wfId}/run`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ manual: true })
    });
    console.log('runRes body:', runRes.body.success);
    assert.strictEqual(runRes.status, 200, 'POST /run should return 200');
    assert.ok(runRes.body.execution.executionId, 'Returns execution ID');
    console.log('  ✅ [PASS] Automation Execution Trigger');
    passed++;

  } catch(e) {
    console.error('  ❌ [FAIL] Automation API:', e.message);
    failed++;
  }

  console.log(`\n========================================================================`);
  console.log(`       PHASE O FEATURE VERIFICATION COMPLETED: ${passed}/${passed+failed} PASSED`);
  console.log(`========================================================================`);
  
  server.close();
  if (failed > 0) process.exit(1);
}

runTests();
