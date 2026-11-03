const express = require('express');
const http = require('http');
const fs = require('fs');
const { getDB } = require('../database/init');

async function testApiAndUI() {
  console.log('=== VERIFYING API RESPONSE & UI RENDERING FOR BLOCKED AUDIT ===\n');

  // 1. Inspect app.js rendering logic
  const appJs = fs.readFileSync('public/js/app.js', 'utf8');
  
  const hasUnavailableBadge = appJs.includes('badge-warning') && appJs.includes('Provisional');
  const hasScoreLabel = appJs.includes('formatOverallScore') || appJs.includes('getScoreBadge');
  console.log('1. app.js inspection:');
  console.log('   - Has Provisional/Unavailable badge handling:', hasUnavailableBadge);
  
  // Find lines in app.js that format the overall score
  const lines = appJs.split('\n');
  lines.forEach((l, idx) => {
    if (l.includes('score_status') || l.includes('Provisional') || (l.includes('overall_score') && l.includes('null'))) {
      console.log(`   [app.js:${idx+1}] ${l.trim().slice(0, 100)}`);
    }
  });

  // 2. Test GET /api/audit/:id using an ephemeral HTTP server
  const auditRouter = require('../routes/audit');
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.user = { id: 'admin-id', role: 'admin' };
    next();
  });
  app.use('/api/audit', auditRouter);

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    const resData = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/api/audit/96a45c37-2356-49a2-90da-a28d18b5ad88`, (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          resolve({ statusCode: res.statusCode, body: JSON.parse(body) });
        });
      }).on('error', reject);
    });

    console.log('\n2. Live API GET /api/audit/:id (LinkedIn blocked audit):');
    console.log('   - HTTP Status:', resData.statusCode);
    const audit = resData.body.audit || resData.body;
    console.log('   - ID:', audit.id);
    console.log('   - URL:', audit.url);
    console.log('   - status:', audit.status);
    console.log('   - overall_score:', audit.overall_score);
    console.log('   - score_status:', audit.score_status);
    console.log('   - pages_analyzed:', audit.pages_analyzed);
    console.log('   - pages_discovered:', audit.pages_discovered);

    if (audit.overall_score !== null) {
      throw new Error(`Expected audit.overall_score to be null, got ${audit.overall_score}`);
    }
    if (audit.score_status !== 'unavailable') {
      throw new Error(`Expected audit.score_status to be 'unavailable', got ${audit.score_status}`);
    }
    if (audit.status !== 'blocked') {
      throw new Error(`Expected audit.status to be 'blocked', got ${audit.status}`);
    }
    console.log('\n✅ API endpoint returns verified null score and unavailable score_status!');
  } finally {
    server.close();
  }
}

testApiAndUI().catch(err => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
