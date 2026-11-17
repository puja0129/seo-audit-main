const fs = require('fs');

const f = fs.readFileSync('scripts/qa/test_crawler_and_scoring_fixtures.js', 'utf8');
const lines = f.split('\n');
console.log(lines.slice(190, 225).join('\n'));

