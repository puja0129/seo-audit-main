const fs = require('fs');
const lines = fs.readFileSync('routes/content.js', 'utf8').split('\n');
const keywordRouteLine = lines.findIndex(l => l.includes("router.post('/keywords/research/:auditId'"));
console.log(lines.slice(keywordRouteLine - 3, keywordRouteLine + 3).join('\n'));
