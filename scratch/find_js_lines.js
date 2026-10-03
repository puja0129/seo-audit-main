const fs = require('fs');
const lines = fs.readFileSync('public/js/app.js', 'utf8').split('\n');

const terms = ['ThemeManager', 'toggleTheme', 'applyTheme'];
terms.forEach(t => {
  lines.forEach((line, idx) => {
    if (line.includes(t)) {
      console.log(`${t} found on line ${idx + 1}: ${line.trim().substring(0, 100)}`);
    }
  });
});
