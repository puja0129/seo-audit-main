const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const lines = appJs.split('\n');

console.log('--- Lines 4015 - 4030 ---');
for (let i = 4015; i <= 4030; i++) {
  console.log(`${i}: ${lines[i - 1]}`);
}

console.log('\n--- Lines 5170 - 5185 ---');
for (let i = 5170; i <= 5185; i++) {
  console.log(`${i}: ${lines[i - 1]}`);
}

