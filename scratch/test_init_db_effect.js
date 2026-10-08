const axios = require('axios');
const { getDB, initDatabase } = require('../database/init');
const BASE_URL = 'http://127.0.0.1:3000';

(async () => {
  console.log('Calling initDatabase() in test process...');
  initDatabase();
  const db = getDB();
  console.log('initDatabase() finished.');

  const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
    usernameOrEmail: 'PUJA',
    password: process.env.ADMIN_PASSWORD || ''
  });
  console.log('Login status:', loginRes.status, 'Token:', loginRes.data.token);
  const token = loginRes.data.token;

  try {
    const createRes = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://news.ycombinator.com',
      max_pages: 5,
      max_depth: 1
    }, {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log('Audit status:', createRes.status, createRes.data);
  } catch (err) {
    console.log('Audit failed:', err.response?.status, err.response?.data);
  }
})();
