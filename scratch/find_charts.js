const fs = require('fs');
const js = fs.readFileSync('public/js/app.js', 'utf8');

const lines = js.split('\n');
lines.forEach((l, i) => {
  if (l.includes('new Chart') || l.includes('Chart(') || l.includes('categoryChartInstance') || l.includes('pieChartInstance') || l.includes('lineChartInstance')) {
    console.log((i+1) + ': ' + l.trim());
  }
});
