const axios = require('axios');
const BASE_URL = 'http://localhost:3000';

(async () => {
  const testPrefix = 'dbg2_' + Date.now();
  const testUser1 = {
    username: `${testPrefix}_u1`,
    phone: '987654' + Math.floor(1000 + Math.random() * 9000),
    email: `${testPrefix}_u1@example.com`,
    password: 'Password123!',
    confirmPassword: 'Password123!',
    fullName: 'Test User 1'
  };

  const reg1 = await axios.post(`${BASE_URL}/api/auth/register`, testUser1);
  console.log('Reg1:', reg1.status, reg1.data.user.id);

  const reg2 = await axios.post(`${BASE_URL}/api/auth/register`, {
    username: testUser1.username,
    phone: '987' + Math.floor(1000000 + Math.random() * 8999999),
    email: `${testPrefix}_diff@example.com`,
    password: 'Password123!',
    confirmPassword: 'Password123!'
  }, { validateStatus: () => true });

  console.log('Reg2 duplicate username:', reg2.status, reg2.data);
})();
