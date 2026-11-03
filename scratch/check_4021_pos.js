const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const lines = appJs.split('\n');

for (let j = 0; j < lines[4020].length; j++) {
  if (lines[4020][j] === '"') {
    console.log(`Double quote at pos ${j} in line 4021!`);
  }
}
console.log('Done checking line 4021');

