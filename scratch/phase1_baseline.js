const http = require('http');
const axios = require('axios');

async function testBaseline() {
  console.log('=== PHASE 1: BASELINE VERIFICATION ===');
  
  // 1. GET /api/status
  try {
    const statusRes = await axios.get('http://127.0.0.1:3000/api/status');
    console.log('✅ GET /api/status:');
    console.log('   Response Code:', statusRes.status);
    console.log('   Body:', statusRes.data);
  } catch (e) {
    console.error('❌ GET /api/status failed:', e.message);
  }

  // 2. GET http://localhost:3000 (Frontend HTML)
  try {
    const indexRes = await axios.get('http://127.0.0.1:3000/');
    console.log('✅ GET http://localhost:3000:');
    console.log('   Response Code:', indexRes.status);
    console.log('   Content Length:', indexRes.data.length, 'bytes');
    console.log('   Title Match:', /<title>(.*?)<\/title>/i.test(indexRes.data) ? indexRes.data.match(/<title>(.*?)<\/title>/i)[1] : 'No title');
    console.log('   Vortex Aziel Branding:', indexRes.data.includes('Vortex Aziel') ? 'Found' : 'Missing');
    console.log('   Footer 2026 Copyright:', indexRes.data.includes('2026') ? 'Found' : 'Missing');
  } catch (e) {
    console.error('❌ GET http://localhost:3000 failed:', e.message);
  }
}

testBaseline();
