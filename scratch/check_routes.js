const fs = require('fs');
const r = fs.readFileSync('routes/audit.js', 'utf8');
console.log('Routes has gap:', r.toLowerCase().includes('gap'));
console.log('Routes has cannibal:', r.toLowerCase().includes('cannibal'));
