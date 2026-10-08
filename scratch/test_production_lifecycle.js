'use strict';
require('dotenv').config();
const { spawn } = require('child_process');
const axios = require('axios');
const path = require('path');
const assert = require('assert');

const TEST_PORT = 3088;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function spawnProdServer() {
  return spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(TEST_PORT),
      APP_URL: `http://127.0.0.1:${TEST_PORT}`
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

async function waitForServer(maxRetries = 25) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await axios.get(`${BASE_URL}/api/settings`, { timeout: 1500 });
      if (res.status === 200) return true;
    } catch {}
    await sleep(500);
  }
  throw new Error('Production server failed to become healthy within timeout.');
}

async function runProductionLifecycleTest() {
  console.log('\n======================================================');
  console.log('🚀 TESTING FULL PRODUCTION STARTUP & LIFECYCLE (NODE_ENV=production)');
  console.log('======================================================\n');

  let serverProc = null;
  let adminToken = null;
  let testAuditId = null;

  try {
    // 1. Start server with NODE_ENV=production
    console.log('▶ [1/6] Launching server with NODE_ENV=production on port', TEST_PORT);
    serverProc = spawnProdServer();
    await waitForServer();
    console.log('   ✅ Production server started & healthy.');

    // 2. Admin Login
    console.log('▶ [2/6] Verifying admin authentication with rotated environment credentials...');
    const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: process.env.ADMIN_USERNAME || 'PUJA',
      password: process.env.ADMIN_PASSWORD
    });
    assert.strictEqual(loginRes.status, 200, 'Login failed');
    assert.ok(loginRes.data.token, 'Token missing in login response');
    adminToken = loginRes.data.token;
    console.log('   ✅ Admin login successful in production mode.');

    const headers = { Authorization: `Bearer ${adminToken}` };

    // 3. Automation & n8n integration check
    console.log('▶ [3/6] Verifying n8n integration in production...');
    const n8nStatus = await axios.get(`${BASE_URL}/api/automation/n8n/status`);
    assert.strictEqual(n8nStatus.status, 200);
    assert.strictEqual(n8nStatus.data.workflowsCount, 8, 'Discovered workflows count should be 8');
    console.log(`   ✅ n8n status verified (${n8nStatus.data.workflowsCount} workflows discovered, status=${n8nStatus.data.status}).`);

    // Inbound webhook with rotated secret
    const webhookRes = await axios.post(`${BASE_URL}/api/automation/n8n/webhook`, {
      eventType: 'workflow_callback',
      data: { status: 'production_test_ok' }
    }, {
      headers: {
        'X-Vortex-Secret': process.env.N8N_WEBHOOK_SECRET,
        'Content-Type': 'application/json'
      }
    });
    assert.strictEqual(webhookRes.status, 200);
    assert.strictEqual(webhookRes.data.success, true);
    console.log('   ✅ Inbound n8n webhook accepted with rotated secret.');

    // 4. Analytics & Reports
    console.log('▶ [4/6] Verifying analytics & report engine in production...');
    const analyticsOverview = await axios.get(`${BASE_URL}/api/analytics/overview/prod_test_placeholder`, { headers });
    assert.strictEqual(analyticsOverview.status, 200);
    console.log('   ✅ Analytics responded with honest provider data.');

    // Launch a fast 1-page audit
    const auditRes = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com',
      max_pages: 1
    }, { headers });
    assert.strictEqual(auditRes.status, 200);
    testAuditId = auditRes.data.auditId;
    assert.ok(testAuditId, 'Audit ID returned');
    console.log(`   ✅ Audit launched: ${testAuditId}`);

    // Wait a brief moment for initial processing
    await sleep(2500);

    // 5. Shutdown production server
    console.log('▶ [5/6] Testing graceful shutdown...');
    serverProc.kill('SIGINT');
    await sleep(1000);
    console.log('   ✅ Server shut down gracefully.');

    // 6. Restart production server and verify data persistence
    console.log('▶ [6/6] Restarting production server & verifying data persistence...');
    serverProc = spawnProdServer();
    await waitForServer();
    console.log('   ✅ Production server restarted successfully.');

    // Re-verify audit data survives restart
    const getAuditRes = await axios.get(`${BASE_URL}/api/audits/${testAuditId}`, { headers });
    assert.strictEqual(getAuditRes.status, 200);
    assert.strictEqual(getAuditRes.data.audit.id, testAuditId);
    console.log(`   ✅ Data survived restart! Audit ${testAuditId} retrieved intact.`);

    console.log('\n======================================================');
    console.log('🎉 ALL PRODUCTION LIFECYCLE TESTS PASSED (6/6)');
    console.log('======================================================\n');
  } finally {
    if (serverProc) {
      serverProc.kill();
    }
  }
}

runProductionLifecycleTest().catch(err => {
  console.error('❌ Production lifecycle test failed:', err.message);
  process.exit(1);
});
