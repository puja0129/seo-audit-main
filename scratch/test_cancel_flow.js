const axios = require('axios');
const BASE_URL = 'http://127.0.0.1:3000';

(async () => {
  console.log('Testing Audit Cancellation...');
  const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
    usernameOrEmail: 'PUJA',
    password: process.env.ADMIN_PASSWORD || ''
  });
  const token = loginRes.data.token;

  // 1. Launch a crawl with 50 pages
  const createRes = await axios.post(`${BASE_URL}/api/audits`, {
    url: 'https://news.ycombinator.com',
    max_pages: 50,
    max_depth: 3
  }, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const auditId = createRes.data.auditId;
  console.log(`[1. LAUNCH] Audit ID: ${auditId}`);

  // 2. Immediately cancel
  const cancelRes = await axios.post(`${BASE_URL}/api/audits/${auditId}/cancel`, {}, {
    headers: { Authorization: `Bearer ${token}` }
  });
  console.log(`[2. CANCEL] Status: ${cancelRes.status}`, cancelRes.data);

  // 3. Wait 1.5 seconds and inspect status
  await new Promise(r => setTimeout(r, 1500));
  const statusRes = await axios.get(`${BASE_URL}/api/audits/${auditId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  console.log(`[3. STATUS] Current Audit Status:`, statusRes.data.audit?.status);
  console.log(`[3. STAGE] Current Stage:`, statusRes.data.audit?.current_stage);
  console.log(`[3. ERROR MSG]`, statusRes.data.audit?.error_message);
})();
