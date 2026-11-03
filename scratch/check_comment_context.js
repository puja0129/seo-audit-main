const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const idx = appJs.indexOf('Score Transparency Panel');
console.log('Context around Score Transparency Panel in app.js:');
console.log(appJs.slice(Math.max(0, idx - 200), idx + 100));

