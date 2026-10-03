const fs = require('fs');
const css = fs.readFileSync('public/css/app.css', 'utf8');
const lines = css.split('\n');
lines.forEach((l, i) => {
  if (l.includes('.issue-') || l.includes('issue-card') || l.includes('issue-item')) {
    console.log((i+1) + ': ' + l.trim());
  }
});
