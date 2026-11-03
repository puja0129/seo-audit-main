const fs = require('fs');

if (fs.existsSync('scripts/qa/test_score_validity_fixtures.js')) {
  console.log('test_score_validity_fixtures.js exists.');
} else {
  console.log('test_score_validity_fixtures.js does not exist.');
}

