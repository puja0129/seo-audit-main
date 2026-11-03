const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
const lines = src.split('\n');
console.log(lines.slice(1890, 1920).join('\n'));

