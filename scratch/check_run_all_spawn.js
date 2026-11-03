const fs = require('fs');

const runAll = fs.readFileSync('scripts/run_all_tests.js', 'utf8');
const lines = runAll.split('\n');
console.log(lines.slice(70, 110).join('\n'));

