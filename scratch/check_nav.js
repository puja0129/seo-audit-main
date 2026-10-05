const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const matches = html.match(/class="nav-item"[^>]*>.*?<\/a>/g);
if (matches) {
  matches.forEach(m => console.log(m.replace(/<[^>]+>/g, '').trim()));
}
