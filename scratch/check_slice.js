const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
console.log('Between 154380 and 154543:');
console.log(JSON.stringify(src.slice(154380, 154550)));

