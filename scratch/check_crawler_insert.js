const fs = require('fs');

const f = fs.readFileSync('services/crawler.js', 'utf8');
const lines = f.split('\n');
lines.forEach((l, idx) => {
  if (l.includes('INSERT INTO audit_pages') || l.includes('UPDATE audit_pages')) {
    console.log(`Line ${idx+1}: ${l}`);
    for (let k = idx; k <= Math.min(lines.length - 1, idx + 10); k++) {
      console.log(`  ${k+1}: ${lines[k]}`);
    }
  }
});

