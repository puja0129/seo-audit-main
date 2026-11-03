const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
let idx = src.lastIndexOf('`', 152280);
console.log('Template literal started at:', idx);
console.log('Snippet:');
console.log(src.slice(idx, idx + 100));

