const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const IGNORE = new Set(['node_modules', '.git', 'dist']);

function walk(dir) {
  let files = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORE.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(walk(fullPath));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

const allFiles = walk(ROOT);
console.log('Total non-ignored files:', allFiles.length);

const grouped = {
  server: [],
  routes: [],
  services: [],
  database: [],
  public: [],
  scripts: [],
  tests_root: [],
  tests_qa: [],
  docs: [],
  storage: [],
  scratch: [],
  other: []
};

for (const f of allFiles) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  if (rel === 'server.js') grouped.server.push(rel);
  else if (rel.startsWith('routes/')) grouped.routes.push(rel);
  else if (rel.startsWith('services/')) grouped.services.push(rel);
  else if (rel.startsWith('database/')) grouped.database.push(rel);
  else if (rel.startsWith('public/')) grouped.public.push(rel);
  else if (rel.startsWith('scripts/qa/')) grouped.tests_qa.push(rel);
  else if (rel.startsWith('scripts/')) grouped.scripts.push(rel);
  else if (/^test_.*\.js$/.test(rel) || rel === 'master_qa_audit.js') grouped.tests_root.push(rel);
  else if (rel.startsWith('forensic-verification/') || rel.startsWith('reports/') || rel.endsWith('.md')) grouped.docs.push(rel);
  else if (rel.startsWith('storage/')) grouped.storage.push(rel);
  else if (rel.startsWith('scratch/')) grouped.scratch.push(rel);
  else grouped.other.push(rel);
}

for (const [k, v] of Object.entries(grouped)) {
  console.log(`=== ${k.toUpperCase()} (${v.length}) ===`);
  if (v.length <= 25) {
    console.log(v.join('\n'));
  } else {
    console.log(v.slice(0, 15).join('\n') + `\n... and ${v.length - 15} more`);
  }
}
