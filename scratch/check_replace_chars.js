const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
const idx = src.indexOf("replace(/'/g");
console.log('Index:', idx);
for (let j = idx; j < idx + 30; j++) {
  console.log(`j=${j}: ${JSON.stringify(src[j])} (${src.charCodeAt(j)})`);
}

