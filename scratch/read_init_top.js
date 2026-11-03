const fs = require('fs');

const init = fs.readFileSync('database/init.js', 'utf8');
const lines = init.split('\n');
console.log(lines.slice(0, 100).join('\n'));

