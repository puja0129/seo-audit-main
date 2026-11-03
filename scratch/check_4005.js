const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const lines = appJs.split('\n');

for (let i = 4005; i <= 4017; i++) {
  console.log(`${i}: ${lines[i - 1]}`);
}

