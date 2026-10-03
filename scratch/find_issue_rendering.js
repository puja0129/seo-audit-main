const fs = require('fs');
const js = fs.readFileSync('public/js/app.js', 'utf8');
const lines = js.split('\n');
lines.forEach((l, i) => {
  if (l.includes('renderIssues') || l.includes('issuesContainer') || l.includes('view-issues')) {
    console.log((i+1) + ': ' + l.trim());
  }
});
