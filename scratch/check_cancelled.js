const axios = require('axios');
(async () => {
  const loginRes = await axios.post('http://127.0.0.1:3000/api/auth/login', { usernameOrEmail: 'PUJA', password: process.env.ADMIN_PASSWORD || '' });
  const token = loginRes.data.token;
  const res = await axios.get('http://127.0.0.1:3000/api/audits/5f2a3714-23e2-4d3b-88c4-f42043699e02', { headers: { Authorization: 'Bearer ' + token } });
  console.log('Status now:', res.data.audit?.status, 'Stage:', res.data.audit?.current_stage, 'Error:', res.data.audit?.error_message);
})();
