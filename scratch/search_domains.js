const fs = require('fs');
const path = require('path');

function searchFiles(dir, term) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory() && ent.name !== 'node_modules' && ent.name !== '.git') {
      searchFiles(full, term);
    } else if (ent.isFile() && (ent.name.endsWith('.js') || ent.name.endsWith('.html'))) {
      const txt = fs.readFileSync(full, 'utf8');
      if (txt.toLowerCase().includes(term.toLowerCase())) {
        console.log(`Found "${term}" in: ${full}`);
      }
    }
  }
}

searchFiles('public', 'unique domains');
searchFiles('routes', 'websites');
searchFiles('routes', 'domain');
searchFiles('database', 'distinct');

