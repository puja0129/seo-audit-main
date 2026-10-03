const fs = require('fs');
const css = fs.readFileSync('public/css/app.css', 'utf8');
const lines = css.split('\n');
console.log('Total lines:', lines.length);

lines.forEach((l, i) => {
  const trimmed = l.trim();
  if (trimmed.startsWith('/*') && trimmed.length > 5) {
    console.log((i + 1) + ': ' + trimmed.substring(0, 60));
  }
});
