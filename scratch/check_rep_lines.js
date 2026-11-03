const fs = require('fs');

const rep = fs.readFileSync('services/reportService.js', 'utf8');
const lines = rep.split('\n');
console.log(lines.slice(305, 345).join('\n'));

