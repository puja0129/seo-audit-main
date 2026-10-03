const axios = require('axios');

async function debug() {
  const ts = Date.now();
  const u1 = {
    username: 'dbg_' + ts,
    phone: '91' + Math.floor(10000000 + Math.random() * 90000000),
    email: 'dbg_' + ts + '@example.com',
    password: 'Password123!',
    confirmPassword: 'Password123!'
  };

  const r1 = await axios.post('http://127.0.0.1:3000/api/auth/register', u1, { validateStatus: () => true });
  console.log('R1 status:', r1.status);
  const cookie = r1.headers['set-cookie'];
  console.log('Cookie received:', cookie);

  const l1 = await axios.post('http://127.0.0.1:3000/api/auth/login', {
    usernameOrEmail: u1.username,
    password: u1.password
  }, {
    headers: cookie ? { Cookie: cookie.join('; ') } : {},
    validateStatus: () => true
  });
  console.log('Login with username status:', l1.status, 'data:', l1.data);

  // Now login WITHOUT cookie (device 2)
  const l2 = await axios.post('http://127.0.0.1:3000/api/auth/login', {
    usernameOrEmail: u1.username,
    password: u1.password
  }, {
    validateStatus: () => true
  });
  console.log('Login without cookie (device 2) status:', l2.status, 'data:', l2.data);
}

debug();
