const fs = require('fs');
const css = fs.readFileSync('public/css/app.css', 'utf8');

const lines = css.split('\n');
lines.forEach((l, i) => {
  if (l.includes('auth-page-card') || l.includes('auth-brand') || l.includes('auth-tabs') || l.includes('auth-tab-btn')) {
    console.log((i+1) + ': ' + l.trim());
  }
});
