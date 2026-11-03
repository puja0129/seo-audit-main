const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');

// Find all backticks between 152675 and 154000
let idx = 152675;
while (idx !== -1 && idx < 154000) {
  console.log(`Backtick at ${idx}:`, JSON.stringify(src.slice(idx - 10, idx + 10)));
  idx = src.indexOf('`', idx + 1);
}

