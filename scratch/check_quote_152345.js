const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
console.log('Snippet from 152330 to 152420:');
console.log(src.slice(152330, 152420));

