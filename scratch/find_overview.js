const fs = require('fs');
const lines = fs.readFileSync('public/index.html','utf8').split('\n');
const lineIndex = lines.findIndex(l => l.includes('id="view-audit-overview"'));
console.log('Line number (1-indexed):', lineIndex + 1);
console.log(lines[lineIndex - 1]);
console.log(lines[lineIndex]);
console.log(lines[lineIndex + 1]);
