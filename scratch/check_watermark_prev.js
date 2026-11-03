const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const targetIdx = appJs.indexOf('watermarkEl.style.backgroundImage');
console.log('Target index:', targetIdx);

// Look backwards for any / in the preceding 500 characters
const prevChunk = appJs.slice(targetIdx - 500, targetIdx);
console.log('Preceding 500 characters:');
console.log(prevChunk);

