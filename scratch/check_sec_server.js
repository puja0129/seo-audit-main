const fs = require('fs');

const sec = fs.readFileSync('scripts/qa/test_source_code_and_security_hardening.js', 'utf8');
const lines = sec.split('\n');
console.log(lines.slice(35, 90).join('\n'));

