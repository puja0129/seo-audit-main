const fs = require('fs');

const bld = fs.readFileSync('scripts/build_production.js', 'utf8');
const lines = bld.split('\n');
console.log(lines.slice(0, 60).join('\n'));

