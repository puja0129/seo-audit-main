const fs = require('fs');

const dbInit = fs.readFileSync('database/init.js', 'utf8');
const lines = dbInit.split('\n');
lines.forEach((l, idx) => {
  if (l.toLowerCase().includes('distinct') || l.toLowerCase().includes('prepare') || l.toLowerCase().includes('count(')) {
    console.log(`Line ${idx+1}: ${l}`);
  }
});

