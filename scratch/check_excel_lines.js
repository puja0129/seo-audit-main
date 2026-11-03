const fs = require('fs');

const rep = fs.readFileSync('services/reportService.js', 'utf8');
const lines = rep.split('\n');
console.log(lines.slice(1245, 1290).join('\n'));

