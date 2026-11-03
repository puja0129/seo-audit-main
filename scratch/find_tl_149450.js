const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
let idx = src.lastIndexOf('`', 149450);
console.log('Template literal before 149450:', idx);
console.log(src.slice(idx, idx + 100));

