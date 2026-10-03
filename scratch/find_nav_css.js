const fs = require('fs');
const css = fs.readFileSync('public/css/app.css', 'utf8');
const lines = css.split('\n');
lines.forEach((l, i) => {
  if (l.includes('.nav-item') || l.includes('.nav-link') || l.includes('.sidebar-nav') || l.includes('.nav-section-title') || l.includes('sidebar-footer') || l.includes('sidebar-header')) {
    console.log((i+1) + ': ' + l.trim());
  }
});
