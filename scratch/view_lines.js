const fs = require('fs');
const content = fs.readFileSync('services/issueEngine.js', 'utf8');
const lines = content.split('\r\n').length > 1 ? content.split('\r\n') : content.split('\n');
console.log('Line ending:', content.includes('\r\n') ? 'CRLF' : 'LF');
lines.slice(102, 117).forEach((l, i) => console.log((i + 103) + ':', JSON.stringify(l)));

