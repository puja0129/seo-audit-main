const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8').split('\n');

const kwLine = html.findIndex(l => l.includes('id="view-keywords-serp"'));
const compLine = html.findIndex(l => l.includes('id="view-competitor"'));

console.log('view-keywords-serp at line', kwLine + 1);
console.log('view-competitor at line', compLine + 1);
