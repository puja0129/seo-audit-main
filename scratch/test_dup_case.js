const axios = require('axios');
(async () => {
  const ts = Date.now();
  const u1 = 'valid_u1_' + ts;
  const p1 = '98765' + Math.floor(10000 + Math.random() * 90000);
  const e1 = 'user1_' + ts + '@example.com';
  const r1 = await axios.post('http://127.0.0.1:3000/api/auth/register', {
    username: u1, phone: p1, email: e1, password: 'StrongPass123!', confirmPassword: 'StrongPass123!', fullName: 'Tester'
  });
  console.log('r1 status:', r1.status);
  const r2 = await axios.post('http://127.0.0.1:3000/api/auth/register', {
    username: u1.toUpperCase(), phone: '98765' + Math.floor(10000 + Math.random() * 90000), email: 'diff_' + ts + '@example.com', password: 'Password123!', confirmPassword: 'Password123!'
  }, { validateStatus: () => true });
  console.log('r2 status:', r2.status, 'data:', r2.data);
  const r3 = await axios.post('http://127.0.0.1:3000/api/auth/register', {
    username: 'diff_u_' + ts, phone: '98765' + Math.floor(10000 + Math.random() * 90000), email: e1.toUpperCase(), password: 'Password123!', confirmPassword: 'Password123!'
  }, { validateStatus: () => true });
  console.log('r3 email duplicate status:', r3.status, 'data:', r3.data);
  const r4 = await axios.post('http://127.0.0.1:3000/api/auth/register', {
    username: 'diff_u2_' + ts, phone: `+91 ${p1}`, email: 'diff2_' + ts + '@example.com', password: 'Password123!', confirmPassword: 'Password123!'
  }, { validateStatus: () => true });
  console.log('r4 phone duplicate status:', r4.status, 'data:', r4.data);
})();
