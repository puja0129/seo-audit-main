const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
const targetIdx = src.indexOf('Score Transparency Panel');
console.log('Target index:', targetIdx);
console.log('Chars before target:', JSON.stringify(src.slice(targetIdx - 20, targetIdx + 30)));

