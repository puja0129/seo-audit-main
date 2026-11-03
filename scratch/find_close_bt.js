const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
let closeIdx = src.indexOf('`', 151985);
console.log('Close backtick at:', closeIdx);
console.log('Snippet around close backtick:');
console.log(src.slice(closeIdx - 30, closeIdx + 30));

