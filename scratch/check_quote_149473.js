const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
console.log('Snippet from 149450 to 149550:');
console.log(src.slice(149450, 149550));

