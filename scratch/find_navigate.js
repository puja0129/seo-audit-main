const fs = require('fs');
const lines = fs.readFileSync('public/js/app.js', 'utf8').split('\n');

const navLine = lines.findIndex(l => l.includes('function navigate(viewName'));
console.log('navigate line:', navLine + 1);
console.log(lines.slice(navLine, navLine + 20).join('\n'));
