const axios = require('axios');
const BASE_URL = 'http://127.0.0.1:3000';

(async () => {
  try {
    const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: 'PUJA',
      password: process.env.ADMIN_PASSWORD || ''
    });
    console.log('Login res:', loginRes.status, loginRes.data);
    const token = loginRes.data.token;
    
    // Check GET /api/auth/me
    const meRes = await axios.get(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log('Me res:', meRes.status, meRes.data);

    // Call POST /api/audits
    const auditRes = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com'
    }, {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log('Audit res:', auditRes.status, auditRes.data);
  } catch (e) {
    if (e.response) {
      console.log('Error status:', e.response.status, e.response.data);
    } else {
      console.log('Error:', e.message);
    }
  }
})();
