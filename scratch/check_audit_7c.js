const axios = require('axios');
const BASE_URL = 'http://127.0.0.1:3000';

(async () => {
  const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
    usernameOrEmail: 'PUJA',
    password: process.env.ADMIN_PASSWORD || ''
  });
  const token = loginRes.data.token;

  const res = await axios.get(`${BASE_URL}/api/audits/7c6e6f0f-7127-44b9-b19e-d0627e797fb6`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  console.log('Audit 7c6e6f0f status:', res.data.audit?.status);
  console.log('Score:', res.data.audit?.overall_score);
  console.log('Issues count:', res.data.issuesCount);

  const checksRes = await axios.get(`${BASE_URL}/api/audits/7c6e6f0f-7127-44b9-b19e-d0627e797fb6/checks`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  console.log('Total checks returned:', checksRes.data.checks?.length);
  const pass = checksRes.data.checks?.filter(c => c.status === 'PASS').length;
  const warn = checksRes.data.checks?.filter(c => c.status === 'WARNING').length;
  const fail = checksRes.data.checks?.filter(c => c.status === 'FAIL').length;
  console.log(`Checks breakdown: ${pass} PASS | ${warn} WARNING | ${fail} FAIL`);
})();
