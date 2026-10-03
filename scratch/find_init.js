const fs = require('fs');
const js = fs.readFileSync('public/js/app.js', 'utf8');
const lines = js.split('\n');
lines.forEach((l, i) => {
  if (l.includes('DOMContentLoaded') || l.includes('window.onload') || l.includes('function initApp') || l.includes('function init(') || l.includes('window.addEventListener(')) {
    console.log((i+1) + ': ' + l.trim());
  }
});
