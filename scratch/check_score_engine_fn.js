const fs = require('fs');

const scoreEngine = fs.readFileSync('services/scoreEngine.js', 'utf8');
const lines = scoreEngine.split('\n');
lines.forEach((l, idx) => {
  if (l.includes('calculateAuditScore') || l.includes('exports.')) {
    console.log(`Line ${idx+1}: ${l}`);
  }
});

