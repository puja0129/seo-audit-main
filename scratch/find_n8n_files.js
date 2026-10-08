const fs = require('fs');
const path = require('path');

function search(dir, maxDepth = 4, depth = 0) {
  if (depth > maxDepth) return;
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const full = path.join(dir, e.name);
      if (e.isFile() && (e.name.endsWith('.n8n') || e.name.endsWith('.thorenv') || e.name.toLowerCase().includes('n8n'))) {
        console.log('Found:', full);
      } else if (e.isDirectory()) {
        search(full, maxDepth, depth + 1);
      }
    }
  } catch {}
}

console.log('Searching d:/seo-audit-main ...');
search('d:/seo-audit-main');
console.log('Searching C:/Users/lakum/.antigravity-ide ...');
search('C:/Users/lakum/.antigravity-ide', 3);
