const fs = require('fs');

const file = 'scripts/qa/test_source_code_and_security_hardening.js';
const content = fs.readFileSync(file, 'utf8');
const lines = content.split('\n');
console.log(lines.slice(75, 115).join('\n'));

