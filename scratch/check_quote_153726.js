const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
console.log('Snippet from 153700 to 153780:');
console.log(src.slice(153700, 153780));

