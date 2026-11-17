const fs = require('fs');

const f = fs.readFileSync('services/scoreEngine.js', 'utf8');
const lines = f.split('\n');
console.log(lines.slice(100, 115).join('\n'));

