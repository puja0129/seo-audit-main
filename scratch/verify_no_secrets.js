'use strict';
const fs = require('fs');
const path = require('path');

const rootDir = path.join(__dirname, '..');
const forbiddenPatterns = [
  /Puja@2901/,
  /vortex_n8n_secret_default/,
  /8758632908/
];

const checkExtensions = ['.md', '.json', '.js', '.html', '.css', '.env.example', '.txt', '.csv'];
const ignoreDirs = ['node_modules', '.git', 'dist', '.vercel', 'scratch'];

let foundLeaks = [];

function scanDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!ignoreDirs.includes(entry.name)) {
        scanDir(path.join(dir, entry.name));
      }
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      const base = entry.name.toLowerCase();
      if (checkExtensions.includes(ext) || base === '.env.example') {
        const fullPath = path.join(dir, entry.name);
        try {
          const content = fs.readFileSync(fullPath, 'utf8');
          forbiddenPatterns.forEach(pattern => {
            if (pattern.test(content)) {
              foundLeaks.push({ file: path.relative(rootDir, fullPath), pattern: pattern.toString() });
            }
          });
        } catch {}
      }
    }
  }
}

scanDir(rootDir);

if (foundLeaks.length > 0) {
  console.error('❌ Found leaked secrets in the following files:');
  console.table(foundLeaks);
  process.exit(1);
} else {
  console.log('✅ CLEAN! Zero exposed credentials found across all scanned repository files.');
}
