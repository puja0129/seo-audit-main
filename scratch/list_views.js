const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const regex = /<section id="view-([^"]+)"/g;
let match;
const views = [];
while ((match = regex.exec(html)) !== null) {
  views.push(match[1]);
}
console.log('Views found:', views);
