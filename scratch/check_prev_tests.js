const fs = require('fs');

if (fs.existsSync('scripts/qa/test_crawl_classification_and_scoring.js')) {
  console.log('scripts/qa/test_crawl_classification_and_scoring.js:');
  const lines = fs.readFileSync('scripts/qa/test_crawl_classification_and_scoring.js', 'utf8').split('\n');
  console.log(lines.slice(0, 40).join('\n'));
}

if (fs.existsSync('test_security_regression.js')) {
  console.log('test_security_regression.js:');
  const lines = fs.readFileSync('test_security_regression.js', 'utf8').split('\n');
  console.log(lines.slice(0, 40).join('\n'));
}

