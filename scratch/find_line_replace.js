const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
const lines = src.split('\n');
lines.forEach((l, idx) => {
  if (l.includes("replace(/'/g")) {
    console.log(`Line ${idx+1}: ${l}`);
  }
});

