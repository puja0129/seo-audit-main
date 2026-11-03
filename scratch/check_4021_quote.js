const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const lines = appJs.split('\n');
console.log('Line 4021:', JSON.stringify(lines[4020]));
console.log('Line 4024:', JSON.stringify(lines[4023]));

