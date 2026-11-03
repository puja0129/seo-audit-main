const fs = require('fs');
const adminJs = fs.readFileSync('routes/admin.js', 'utf8');
const lines = adminJs.split('\n');
console.log(lines.slice(0, 30).join('\n'));

