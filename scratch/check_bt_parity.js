const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');

// Find all backticks between 150000 and 247704
let idx = 150000;
let count = 0;
while (idx < 247704) {
  idx = appJs.indexOf('`', idx);
  if (idx === -1 || idx >= 247704) break;
  count++;
  idx++;
}
console.log('Total backticks between 150000 and 247704:', count);
console.log('Is count even?', count % 2 === 0);

