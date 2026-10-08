const fs = require('fs');
const path = require('path');

function checkFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    if (/Puja@2901|vortex_n8n_secret|8758632908/i.test(line)) {
      console.log(`${filePath}:${idx + 1}: ${line.trim()}`);
    }
  });
}

function scanDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === '.env') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) scanDir(full);
    else if (e.isFile() && (e.name.endsWith('.md') || e.name.endsWith('.json') || e.name.endsWith('.js') || e.name.endsWith('.html') || e.name.endsWith('.example'))) {
      checkFile(full);
    }
  }
}

scanDir('d:/seo-audit-main');
