const fs = require('fs');

if (fs.existsSync('scratch/check_distinct_bug.js')) {
  console.log(fs.readFileSync('scratch/check_distinct_bug.js', 'utf8'));
} else {
  console.log('not found');
}

