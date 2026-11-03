const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');

console.log('--- Context around index 196611 ---');
console.log(appJs.slice(196500, 196650));

console.log('\n--- Context around index 272511 ---');
console.log(appJs.slice(272450, 272550));

