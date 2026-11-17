const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// 1. Env vars
function findEnvVars() {
  const envVars = new Set();
  function scan(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', 'storage', 'reports', 'dist'].includes(ent.name)) continue;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) scan(p);
      else if (ent.isFile() && (ent.name.endsWith('.js') || ent.name.endsWith('.json') || ent.name.endsWith('.html'))) {
        const content = fs.readFileSync(p, 'utf8');
        const matches = content.matchAll(/process\.env\.([A-Z0-9_]+)/g);
        for (const m of matches) envVars.add(m[1]);
      }
    }
  }
  scan(ROOT);
  return Array.from(envVars).sort();
}

// 2. Discover routes from routes/*.js and server.js
function findRoutes() {
  const routes = [];
  const routeFiles = fs.readdirSync(path.join(ROOT, 'routes')).filter(f => f.endsWith('.js'));
  
  // Also check server.js mounts
  const serverCode = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  const mounts = {};
  const mountMatches = serverCode.matchAll(/app\.use\(\s*['"]([^'"]+)['"]\s*,\s*require\(\s*['"]\.\/routes\/([^'"]+)['"]\s*\)/g);
  for (const m of mountMatches) {
    mounts[m[2].endsWith('.js') ? m[2] : m[2] + '.js'] = m[1];
  }

  for (const f of routeFiles) {
    const filePath = path.join(ROOT, 'routes', f);
    const content = fs.readFileSync(filePath, 'utf8');
    const prefix = mounts[f] || ('/api/' + f.replace('.js', ''));

    // Find router.get, router.post, router.put, router.delete, router.patch
    const routeRegex = /router\.(get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]\s*,\s*([^;]+)\)/g;
    let match;
    while ((match = routeRegex.exec(content)) !== null) {
      const method = match[1].toUpperCase();
      const subPath = match[2];
      const handlerChain = match[3].replace(/\s+/g, ' ').trim();
      
      // Determine middlewares
      const parts = handlerChain.split(',').map(s => s.trim());
      const middlewares = parts.slice(0, -1);
      const isAuth = middlewares.some(m => m.includes('requireAuth') || m.includes('requireAdmin') || m.includes('authMiddleware'));
      const isAdminOnly = middlewares.some(m => m.includes('requireAdmin'));

      routes.push({
        file: `routes/${f}`,
        method,
        fullPath: (prefix === '/' ? '' : prefix) + (subPath === '/' ? '' : subPath),
        prefix,
        subPath,
        middlewares: middlewares.join(', ') || 'none',
        isAuth,
        isAdminOnly
      });
    }
  }
  return routes;
}

// 3. Database schema from database/init.js
function findDbTables() {
  const initCode = fs.readFileSync(path.join(ROOT, 'database', 'init.js'), 'utf8');
  const tableMatches = initCode.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?([a-zA-Z0-9_]+)\s*\(([\s\S]*?)\);/g);
  const tables = [];
  for (const m of tableMatches) {
    const name = m[1];
    const def = m[2];
    const columns = def.split('\n')
      .map(l => l.trim().replace(/,$/, ''))
      .filter(l => l && !l.startsWith('FOREIGN KEY') && !l.startsWith('PRIMARY KEY') && !l.startsWith('UNIQUE'));
    tables.push({ name, columns, rawDef: def });
  }
  return tables;
}

// 4. Placeholders, TODOs, mock data
function findCodeSmells() {
  const results = [];
  function scan(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', 'storage', 'reports', 'dist', 'scratch'].includes(ent.name)) continue;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) scan(p);
      else if (ent.isFile() && ent.name.endsWith('.js')) {
        const content = fs.readFileSync(p, 'utf8');
        const lines = content.split('\n');
        lines.forEach((l, i) => {
          if (/TODO|FIXME|PLACEHOLDER|MOCK_DATA|DUMMY|FAKE|HARDCODED/i.test(l)) {
            // Exclude false positives like comments explaining "no mock data"
            results.push({
              file: path.relative(ROOT, p).replace(/\\/g, '/'),
              line: i + 1,
              text: l.trim()
            });
          }
        });
      }
    }
  }
  scan(ROOT);
  return results;
}

console.log('=== ENVIRONMENT VARIABLES ===');
const envs = findEnvVars();
console.log(envs);

console.log('\n=== ROUTES DISCOVERED ===');
const routes = findRoutes();
console.log(`Total Routes Discovered: ${routes.length}`);
console.log(routes.slice(0, 10));

console.log('\n=== DATABASE TABLES ===');
const tables = findDbTables();
console.log(`Total Tables in init.js: ${tables.length}`);
console.log(tables.map(t => `${t.name} (${t.columns.length} columns)`));

console.log('\n=== CODE SMELLS (TODO, MOCK, PLACEHOLDER) ===');
const smells = findCodeSmells();
console.log(`Total Code Smells Found: ${smells.length}`);
console.log(smells.slice(0, 15));
