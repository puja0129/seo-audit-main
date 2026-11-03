const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
console.log('Snippet from 152280 to 152370:');
console.log(src.slice(152280, 152370));

