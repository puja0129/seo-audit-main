const axios = require('axios');
(async () => {
  try {
    const loginRes = await axios.post('http://127.0.0.1:3000/api/auth/login', {
      usernameOrEmail: 'PUJA',
      password: process.env.ADMIN_PASSWORD || ''
    }, { timeout: 5000 });
    const token = loginRes.data.token;
    console.log('Token acquired');

    const listRes = await axios.get('http://127.0.0.1:3000/api/audits', {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 5000
    });
    console.log('Recent audits count:', listRes.data.audits?.length);
    const latest = listRes.data.audits?.[0];
    console.log('Latest audit:', {
      id: latest?.id,
      url: latest?.url,
      status: latest?.status,
      pages_analyzed: latest?.pages_analyzed,
      pages_discovered: latest?.pages_discovered,
      issues_found: latest?.issues_found
    });

    if (latest) {
      const getRes = await axios.get(`http://127.0.0.1:3000/api/audits/${latest.id}`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 5000
      });
      console.log('Get single audit success:', getRes.status, 'status:', getRes.data.audit?.status, 'stage:', getRes.data.audit?.current_stage);
    }
  } catch (e) {
    console.error('Error:', e.message, e.response?.status, e.response?.data);
  }
})();
