const fs = require('fs');

const srv = fs.readFileSync('server.js', 'utf8');
const lines = srv.split('\n');
console.log(lines.slice(-30).join('\n'));

