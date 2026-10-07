require('dotenv').config();
const axios = require('axios');

(async () => {
  const testPrefix = 'dbg_' + Date.now();
  const u = {
    username: testPrefix + '_u',
    phone: '987' + Math.floor(1000000 + Math.random() * 8999999),
    email: testPrefix + '@example.com',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    fullName: 'Test'
  };
  
  console.log('Testing against http://localhost:3000:');
  try {
    const r1 = await axios.post('http://localhost:3000/api/auth/register', u, { validateStatus: () => true });
    console.log('r1 status (3000):', r1.status, r1.data);
    const r2 = await axios.post('http://localhost:3000/api/auth/register', { 
      ...u, 
      email: testPrefix + '_diff@example.com', 
      phone: '987' + Math.floor(1000000 + Math.random() * 8999999) 
    }, { validateStatus: () => true });
    console.log('r2 duplicate username status (3000):', r2.status, r2.data);
  } catch (e) {
    console.error('Error on 3000:', e.message);
  }

  console.log('\nTesting against http://localhost:3005:');
  try {
    const r1_3005 = await axios.post('http://localhost:3005/api/auth/register', u, { validateStatus: () => true });
    console.log('r1 status (3005):', r1_3005.status, r1_3005.data);
    const r2_3005 = await axios.post('http://localhost:3005/api/auth/register', { 
      ...u, 
      email: testPrefix + '_diff@example.com', 
      phone: '987' + Math.floor(1000000 + Math.random() * 8999999) 
    }, { validateStatus: () => true });
    console.log('r2 duplicate username status (3005):', r2_3005.status, r2_3005.data);
  } catch (e) {
    console.error('Error on 3005:', e.message);
  }
})();
