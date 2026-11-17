const fs = require('fs');

const f = fs.readFileSync('scripts/qa/test_crawl_classification_and_scoring.js', 'utf8');
const lines = f.split('\n');
console.log(lines.slice(25, 75).join('\n'));

