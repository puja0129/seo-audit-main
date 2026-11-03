const fs = require('fs');

const adminJs = fs.readFileSync('routes/admin.js', 'utf8');
const lines = adminJs.split('\n');
lines.forEach((l, idx) => {
  if (l.includes('totalWebsites') || l.includes('total_websites') || l.includes('metrics') || l.includes('overview')) {
    console.log(`Line ${idx+1}: ${l}`);
  }
});

