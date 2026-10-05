const fs = require('fs');
const code = fs.readFileSync('routes/content.js', 'utf8');
const matches = [...code.matchAll(/router\.(get|post|put|delete)\(['"]([^'"]+)['"]/g)];
matches.forEach(m => console.log(m[1].toUpperCase() + ' ' + m[2]));
