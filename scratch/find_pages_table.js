const fs = require('fs');
const js = fs.readFileSync('public/js/app.js', 'utf8');
const lines = js.split('\n');
lines.forEach((l, i) => {
  if (l.includes('renderPagesTable') || l.includes('pagesTableBody') || l.includes('loadPages')) {
    console.log((i+1) + ': ' + l.trim());
  }
});
