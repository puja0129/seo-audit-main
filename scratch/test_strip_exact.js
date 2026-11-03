const fs = require('fs');

const bld = require('../scripts/build_production.js');
// let's test stripJsComments directly
const src = fs.readFileSync('public/js/app.js', 'utf8');
const idx = src.indexOf('Score Transparency Panel');
console.log('Index:', idx);
console.log('char at idx-7 to idx+1:', JSON.stringify(src.slice(idx - 10, idx + 5)));

