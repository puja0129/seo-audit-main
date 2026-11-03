const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const lines = appJs.split('\n');
lines.forEach((l, idx) => {
  if (l.includes('admStatTotalWebsites') || l.includes('totalWebsites') || l.includes('total_websites')) {
    console.log(`Line ${idx+1}: ${l}`);
    for (let i = Math.max(0, idx - 5); i <= Math.min(lines.length - 1, idx + 5); i++) {
      console.log(`  ${i+1}: ${lines[i]}`);
    }
  }
});

