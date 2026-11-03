const fs = require('fs');
const init = fs.readFileSync('database/init.js', 'utf8');
const lines = init.split('\n');
console.log('Last 20 lines of database/init.js:');
console.log(lines.slice(-20).join('\n'));

