'use strict';
require('dotenv').config();
const axios = require('axios');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

async function testAuthAndWebhookSecurity() {
  console.log('Testing Admin Credential Rotation & Webhook Security...');
  let passCount = 0;
  let totalTests = 0;

  function assert(condition, label) {
    totalTests++;
    if (condition) {
      console.log(`  [PASS] ${label}`);
      passCount++;
    } else {
      console.error(`  [FAIL] ${label}`);
    }
  }

  // 1. Verify old static password is rejected
  try {
    const oldLogin = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: 'PUJA',
      password: 'OldDefaultPasswordTest123!'
    }, { validateStatus: () => true });
    assert((oldLogin.status === 400 || oldLogin.status === 401) && !oldLogin.data?.token, `Old/arbitrary password rejected with HTTP ${oldLogin.status}`);
  } catch (err) {
    assert(false, `Old password test threw error: ${err.message}`);
  }

  // 2. Verify new rotated password succeeds
  try {
    const newLogin = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: 'PUJA',
      password: process.env.ADMIN_PASSWORD
    }, { validateStatus: () => true });
    assert(newLogin.status === 200 && newLogin.data?.token, 'Rotated environment-controlled admin password accepted');
  } catch (err) {
    assert(false, `Rotated admin password test threw error: ${err.message}`);
  }

  // 3. Webhook with valid rotated secret
  try {
    const validWebhook = await axios.post(`${BASE_URL}/api/automation/n8n/webhook`, {
      eventType: 'workflow_callback',
      data: { status: 'success', test: true }
    }, {
      headers: {
        'X-Vortex-Secret': process.env.N8N_WEBHOOK_SECRET,
        'Content-Type': 'application/json'
      },
      validateStatus: () => true
    });
    assert(validWebhook.status === 200 && validWebhook.data?.success === true, 'Rotated webhook secret accepted with 200');
  } catch (err) {
    assert(false, `Valid webhook test threw error: ${err.message}`);
  }

  // 4. Webhook with invalid secret
  try {
    const invalidWebhook = await axios.post(`${BASE_URL}/api/automation/n8n/webhook`, {
      eventType: 'workflow_callback',
      data: { status: 'success' }
    }, {
      headers: {
        'X-Vortex-Secret': 'invalid_test_secret_wrong_123',
        'Content-Type': 'application/json'
      },
      validateStatus: () => true
    });
    assert(invalidWebhook.status === 401, 'Invalid webhook secret rejected with 401');
  } catch (err) {
    assert(false, `Invalid webhook test threw error: ${err.message}`);
  }

  // 5. Webhook with missing secret
  try {
    const missingWebhook = await axios.post(`${BASE_URL}/api/automation/n8n/webhook`, {
      eventType: 'workflow_callback',
      data: { status: 'success' }
    }, {
      headers: {
        'Content-Type': 'application/json'
      },
      validateStatus: () => true
    });
    assert(missingWebhook.status === 401, 'Missing webhook secret rejected with 401');
  } catch (err) {
    assert(false, `Missing webhook test threw error: ${err.message}`);
  }

  console.log(`\nResult: ${passCount}/${totalTests} tests passed.`);
  if (passCount !== totalTests) {
    process.exit(1);
  }
}

testAuthAndWebhookSecurity();
