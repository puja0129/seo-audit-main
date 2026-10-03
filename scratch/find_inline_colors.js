const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');

const lines = html.split('\n');
const results = [];

lines.forEach((l, i) => {
  const line = l.trim();
  if (line.includes('style=') && 
      (line.includes('#') || line.includes('rgb') || line.includes('background') || line.includes('color:')) &&
      !line.includes('var(--')) {
    results.push({ lineNum: i + 1, content: line });
  }
});

console.log(`Found ${results.length} lines with inline styles containing colors/backgrounds without variables:`);
results.forEach(r => console.log(`${r.lineNum}: ${r.content.substring(0, 100)}`));
