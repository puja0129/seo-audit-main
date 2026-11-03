const fs = require('fs');

const indexHtml = fs.readFileSync('public/index.html', 'utf8');
const lines = indexHtml.split('\n');
lines.forEach((l, idx) => {
  if (l.toLowerCase().includes('unique domains') || l.toLowerCase().includes('websites audited')) {
    console.log(`Line ${idx+1}: ${l}`);
    // print 5 lines before and after
    for (let i = Math.max(0, idx - 5); i <= Math.min(lines.length - 1, idx + 5); i++) {
      console.log(`  ${i+1}: ${lines[i]}`);
    }
  }
});

