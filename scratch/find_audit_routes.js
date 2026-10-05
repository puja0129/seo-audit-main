const fs = require('fs');
const lines = fs.readFileSync('routes/audit.js', 'utf8').split('\n');
const keywordRouteLine = lines.findIndex(l => l.includes("router.get('/:id/keywords'"));
console.log('Keyword route is at line:', keywordRouteLine);
console.log(lines.slice(keywordRouteLine - 2, keywordRouteLine + 10).join('\n'));
