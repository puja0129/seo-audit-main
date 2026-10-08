const axios = require('axios');

async function runPhaseCAudit() {
  const url = 'https://example.com';
  console.log(`Starting Phase C Real Audit for ${url}`);
  
  try {
    // 0. Authenticate
    console.log('Authenticating as admin...');
    const authRes = await axios.post('http://localhost:3000/api/auth/login', {
      usernameOrEmail: 'lakumpooja808@gmail.com',
      password: process.env.ADMIN_PASSWORD || ''
    });
    
    // Check if token exists or if it's set in cookies
    const token = authRes.data.token;
    console.log('Authenticated successfully.');
    
    // Prepare headers
    const headers = {
      Authorization: `Bearer ${token}`
    };
    
    const cookies = authRes.headers['set-cookie'];
    if (cookies) {
      headers.Cookie = cookies.join('; ');
    }

    // 1. Trigger Audit
    console.log('POST /api/audits...');
    const createRes = await axios.post('http://localhost:3000/api/audits', { url }, { headers });
    const auditId = createRes.data.auditId;
    console.log(`Audit Created! ID: ${auditId}`);
    
    // 2. Poll for Completion
    let status = 'pending';
    let attempts = 0;
    while (status !== 'completed' && status !== 'failed' && attempts < 45) {
      await new Promise(r => setTimeout(r, 2000));
      const statusRes = await axios.get(`http://localhost:3000/api/audits/${auditId}`, { headers });
      status = statusRes.data.status;
      process.stdout.write(`.` + status + `.`);
      attempts++;
    }
    console.log('\nAudit finished with status:', status);
    
    // 3. Verify Detailed Checks
    const checksRes = await axios.get(`http://localhost:3000/api/audits/${auditId}/checks`, { headers });
    const checks = checksRes.data.checks;
    
    console.log(`\n--- PHASE C VERIFICATION ---`);
    console.log(`Total Detailed Checks Evaluated: ${checks.length}`);
    
    const categories = [...new Set(checks.map(c => c.category))];
    console.log(`Categories Covered (${categories.length}):\n`, categories.join(', '));
    
    const passCount = checks.filter(c => c.status === 'PASS').length;
    const warnCount = checks.filter(c => c.status === 'WARNING').length;
    const failCount = checks.filter(c => c.status === 'FAIL').length;
    console.log(`\nResults: ${passCount} PASS | ${warnCount} WARNING | ${failCount} FAIL`);
    
    if (checks.length > 40 && categories.length > 10) {
      console.log('\n✅ PHASE C: Detailed Check Engine Verified Successfully.');
    } else {
      console.log('\n❌ PHASE C: Detailed Check Engine did not run or return enough checks.');
    }
    
  } catch (error) {
    console.error('Error running audit:', error.response?.data || error.message);
  }
}

runPhaseCAudit();
