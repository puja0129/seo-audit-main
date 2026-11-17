const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// 1. Database Table Discovery
function getDatabaseSchema() {
  const code = fs.readFileSync(path.join(ROOT, 'database', 'init.js'), 'utf8');
  const matches = [...code.matchAll(/CREATE TABLE IF NOT EXISTS ([a-zA-Z0-9_]+)\s*\(([\s\S]*?)\);/gi)];
  const tables = {};
  for (const m of matches) {
    const tableName = m[1];
    const body = m[2];
    const columns = [];
    for (const rawLine of body.split('\n')) {
      const line = rawLine.trim().replace(/,$/, '');
      if (!line || line.startsWith('--') || line.startsWith('FOREIGN') || line.startsWith('PRIMARY') || line.startsWith('UNIQUE') || line.startsWith('CHECK')) continue;
      const parts = line.split(/\s+/);
      const colName = parts[0];
      const colType = parts[1] || 'TEXT';
      columns.push({ name: colName, type: colType, full: line });
    }
    tables[tableName] = columns;
  }
  return tables;
}

// 2. Discover all routes and their exact middleware chains
function getRoutes() {
  const serverCode = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  const mounts = {};
  const mountMatches = [...serverCode.matchAll(/app\.use\(\s*['"]([^'"]+)['"]\s*,\s*require\(\s*['"]\.\/routes\/([^'"]+)['"]\s*\)/g)];
  for (const m of mountMatches) {
    mounts[m[2].endsWith('.js') ? m[2] : m[2] + '.js'] = m[1];
  }

  const routes = [];
  const routeFiles = fs.readdirSync(path.join(ROOT, 'routes')).filter(f => f.endsWith('.js'));
  
  for (const f of routeFiles) {
    const code = fs.readFileSync(path.join(ROOT, 'routes', f), 'utf8');
    const prefix = mounts[f] || ('/api/' + f.replace('.js', ''));
    
    // Check router-level middleware
    const routerUse = [];
    const routerUseMatches = [...code.matchAll(/router\.use\(\s*([^)]+)\s*\)/g)];
    for (const rm of routerUseMatches) {
      routerUse.push(rm[1].trim());
    }

    const routeRegex = /router\.(get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]\s*,\s*([\s\S]*?)(?=\n\s*(?:router\.|module\.exports|\/\*|$))/g;
    let match;
    while ((match = routeRegex.exec(code)) !== null) {
      const method = match[1].toUpperCase();
      const subPath = match[2];
      const rest = match[3];
      
      // Extract handlers
      const parts = rest.split(',').map(s => s.trim().replace(/\s+/g, ' '));
      const routeLevelMiddlewares = parts.slice(0, -1).filter(p => !p.startsWith('async (') && !p.startsWith('('));
      
      const allMiddlewares = [...routerUse, ...routeLevelMiddlewares];
      const fullPath = (prefix === '/' ? '' : prefix) + (subPath === '/' ? '' : subPath);
      
      const hasAuth = allMiddlewares.some(m => /auth|requireAuth|authenticate|requireAdmin/i.test(m));
      const hasAdmin = allMiddlewares.some(m => /requireAdmin|adminOnly/i.test(m));

      routes.push({
        file: `routes/${f}`,
        method,
        fullPath,
        prefix,
        subPath,
        middlewares: allMiddlewares,
        hasAuth,
        hasAdmin
      });
    }
  }
  return routes;
}

// 3. Service Inventory
function getServices() {
  const services = [];
  function scan(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) scan(p);
      else if (ent.isFile() && ent.name.endsWith('.js')) {
        const code = fs.readFileSync(p, 'utf8');
        const exportsList = [];
        const moduleExports = code.match(/module\.exports\s*=\s*\{([\s\S]*?)\}/);
        if (moduleExports) {
          const names = moduleExports[1].split(',').map(s => s.trim().split(':')[0].trim()).filter(Boolean);
          exportsList.push(...names);
        }
        services.push({
          relPath: path.relative(ROOT, p).replace(/\\/g, '/'),
          sizeBytes: fs.statSync(p).size,
          exports: exportsList
        });
      }
    }
  }
  scan(path.join(ROOT, 'services'));
  return services;
}

// 4. Test Suite Inventory
function getTestSuites() {
  const suites = [];
  
  // Root tests
  const rootFiles = fs.readdirSync(ROOT).filter(f => /^test_.*\.js$/.test(f) || f === 'master_qa_audit.js');
  for (const f of rootFiles) {
    suites.push({
      file: f,
      type: 'root',
      path: path.join(ROOT, f)
    });
  }

  // scripts/qa
  const qaDir = path.join(ROOT, 'scripts', 'qa');
  if (fs.existsSync(qaDir)) {
    const qaFiles = fs.readdirSync(qaDir).filter(f => f.endsWith('.js'));
    for (const f of qaFiles) {
      suites.push({
        file: `scripts/qa/${f}`,
        type: 'qa',
        path: path.join(qaDir, f)
      });
    }
  }
  
  return suites;
}

const tables = getDatabaseSchema();
console.log('=== DATABASE TABLES (' + Object.keys(tables).length + ') ===');
for (const [t, cols] of Object.entries(tables)) {
  console.log(`- ${t}: ${cols.length} columns (${cols.map(c => c.name).slice(0, 8).join(', ')}...)`);
}

const routes = getRoutes();
console.log('\n=== ROUTES INVENTORY (' + routes.length + ') ===');
console.log('Sample endpoints:');
for (const r of routes.slice(0, 15)) {
  console.log(`${r.method.padEnd(6)} ${r.fullPath.padEnd(45)} [Auth: ${r.hasAuth}, Admin: ${r.hasAdmin}] (${r.file})`);
}

const services = getServices();
console.log('\n=== SERVICES INVENTORY (' + services.length + ') ===');
for (const s of services) {
  console.log(`- ${s.relPath.padEnd(40)}: ${s.exports.length} exports (${s.exports.slice(0, 5).join(', ')}...)`);
}

const tests = getTestSuites();
console.log('\n=== TEST SUITES INVENTORY (' + tests.length + ') ===');
for (const t of tests) {
  console.log(`- ${t.file}`);
}
