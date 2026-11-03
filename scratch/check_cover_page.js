const fs = require('fs');

const rep = fs.readFileSync('services/reportService.js', 'utf8');
const lines = rep.split('\n');
console.log(lines.slice(250, 310).join('\n'));

