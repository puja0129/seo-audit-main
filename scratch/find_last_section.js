const fs = require('fs');
const lines = fs.readFileSync('public/index.html', 'utf8').split('\n');

let lastSectionEnd = 0;
lines.forEach((l, i) => {
  if (l.includes('</section>')) {
    lastSectionEnd = i;
  }
});

console.log('Last </section> is at line', lastSectionEnd + 1);
console.log(lines.slice(lastSectionEnd - 5, lastSectionEnd + 5).join('\n'));
