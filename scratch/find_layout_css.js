const fs = require('fs');
const css = fs.readFileSync('public/css/app.css', 'utf8');
const lines = css.split('\n');
lines.forEach((l, i) => {
  if (l.includes('.main-layout-wrapper') || l.includes('.main-content') || l.includes('.main-layout') || l.includes('.app-container')) {
    console.log((i+1) + ': ' + l.trim());
  }
});
