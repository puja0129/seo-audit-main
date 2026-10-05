const fs = require('fs');
const lines = fs.readFileSync('public/index.html', 'utf8').split('\n');
const startLine = lines.findIndex(l => l.includes('id="view-competitor"'));
const endLine = lines.findIndex((l, i) => i > startLine && l.includes('</section>'));
console.log('Competitor section end line:', endLine + 1);
console.log(lines.slice(endLine - 5, endLine + 1).join('\n'));
