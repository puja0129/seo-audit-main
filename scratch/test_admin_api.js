const http = require('http');

async function testAdminOverview() {
  const loginData = JSON.stringify({
    username: 'PUJA',
    password: process.env.ADMIN_PASSWORD || 'Puja@0129'
  });

  // Step 1: Login
  const loginRes = await new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path: '/api/auth/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(loginData)
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) }));
    });
    req.on('error', reject);
    req.write(loginData);
    req.end();
  });

  console.log('Login Status:', loginRes.status);
  console.log('Login Success:', loginRes.body.success);
  console.log('User Role:', loginRes.body.user?.role);

  const token = loginRes.body.token;

  // Step 2: Fetch Admin Overview
  const overviewRes = await new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path: '/api/admin/overview',
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    req.on('error', reject);
    req.end();
  });

  console.log('Admin Overview Status:', overviewRes.status);
  console.log('Admin Overview Metrics:');
  console.log(JSON.stringify(overviewRes.body.metrics, null, 2));

  // Step 3: Fetch Audits List to see active target
  const auditsRes = await new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port: 3000,
      path: '/api/audits',
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
    });
    req.on('error', reject);
    req.end();
  });

  console.log('User Audits Count:', auditsRes.body.audits?.length);
  if (auditsRes.body.audits?.length > 0) {
    const first = auditsRes.body.audits[0];
    console.log('First audit in list:', JSON.stringify({
      id: first.id,
      url: first.url,
      domain: first.domain,
      status: first.status,
      overall_score: first.overall_score
    }));
  }
}

testAdminOverview().catch(err => console.error('Error:', err.message));
