const fs = require('fs');
const css = fs.readFileSync('public/css/app.css', 'utf8');

const lines = css.split('\n');
const hardcodedDarkTexts = [];

lines.forEach((l, i) => {
  const line = l.trim();
  if (line.includes('color:') && 
      (line.includes('#0') || line.includes('#1') || line.includes('#2') || line.includes('#3') || line.includes('black')) &&
      !line.includes('var(')) {
    hardcodedDarkTexts.push((i+1) + ': ' + line);
  }
});

console.log(`Found ${hardcodedDarkTexts.length} lines with hardcoded dark text:`);
console.log(hardcodedDarkTexts.slice(0, 40).join('\n'));
