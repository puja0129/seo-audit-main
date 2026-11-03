const fs = require('fs');

const mqa = fs.readFileSync('master_qa_audit.js', 'utf8');
const lines = mqa.split('\n');
console.log(lines.slice(0, 50).join('\n'));

