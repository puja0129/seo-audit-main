const fs = require('fs');

if (fs.existsSync('scripts/qa/test_crawler_and_scoring_fixtures.js')) {
  console.log('test_crawler_and_scoring_fixtures.js exists. Length:', fs.readFileSync('scripts/qa/test_crawler_and_scoring_fixtures.js', 'utf8').length);
  const lines = fs.readFileSync('scripts/qa/test_crawler_and_scoring_fixtures.js', 'utf8').split('\n');
  console.log(lines.slice(0, 50).join('\n'));
} else {
  console.log('test_crawler_and_scoring_fixtures.js does not exist.');
}

