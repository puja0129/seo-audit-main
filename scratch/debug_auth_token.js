const axios = require('axios');
const { getDB, initDatabase } = require('../database/init');

async function test() {
  initDatabase();
  const db = getDB();

  const loginRes = await axios.post('http://127.0.0.1:3000/api/auth/login', {
    usernameOrEmail: 'PUJA',
    password: process.env.ADMIN_PASSWORD || ''
  });

  const token = loginRes.data.token;
  console.log('Login token:', token);

  const authHeaders = { Authorization: `Bearer ${token}` };

  const res1 = await axios.post('http://127.0.0.1:3000/api/audits', { url: '' }, { headers: authHeaders, validateStatus: () => true });
  console.log('Test 1.1 Empty URL:', res1.status, res1.data);

  const res2 = await axios.post('http://127.0.0.1:3000/api/audits', { url: 'http://::invalid::url' }, { headers: authHeaders, validateStatus: () => true });
  console.log('Test 1.2 Malformed:', res2.status, res2.data);

  const res3 = await axios.post('http://127.0.0.1:3000/api/audits', { url: 'example.com', max_pages: 1 }, { headers: authHeaders, validateStatus: () => true });
  console.log('Test 1.3 example.com:', res3.status, res3.data.url);

  const res4 = await axios.post('http://127.0.0.1:3000/api/audits', { url: 'http://127.0.0.1:3000', audit_mode: 'live' }, { headers: authHeaders, validateStatus: () => true });
  console.log('Test 2.1 127.0.0.1:', res4.status, res4.data);

  const res5 = await axios.post('http://127.0.0.1:3000/api/audits', { url: 'http://192.168.1.1', audit_mode: 'live' }, { headers: authHeaders, validateStatus: () => true });
  console.log('Test 2.2 192.168.1.1:', res5.status, res5.data);

  const res6 = await axios.post('http://127.0.0.1:3000/api/audits', { url: 'http://2130706433:3000', audit_mode: 'live' }, { headers: authHeaders, validateStatus: () => true });
  console.log('Test 2.3 2130706433:', res6.status, res6.data);
}

test().catch(console.error);
