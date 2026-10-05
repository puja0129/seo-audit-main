const fs = require('fs');
const css = fs.readFileSync('public/css/app.css', 'utf8');
const lines = css.split('\n');
lines.forEach((l, idx) => {
  if (l.includes('badge')) {
    console.log(`Line ${idx+1}: ${l.trim()}`);
  }
});
