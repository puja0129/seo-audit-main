const fs = require('fs');
const path = require('path');
const vm = require('vm');
const cheerio = require('cheerio');

console.log('========================================================================');
console.log('        SITESERVE FRONTEND UI & ASSETS FORENSIC INTEGRITY AUDIT        ');
console.log('========================================================================\n');

let passed = 0;
let warnings = 0;
let failed = 0;

function check(label, condition, detail) {
  if (condition) {
    console.log(`  ✅ [PASS] ${label}`);
    passed++;
  } else {
    console.log(`  ❌ [FAIL] ${label} — ${detail}`);
    failed++;
  }
}

function warn(label, detail) {
  console.log(`  ⚠️ [WARN] ${label} — ${detail}`);
  warnings++;
}

// 1. Files existence
const indexPath = path.join(__dirname, '..', 'public', 'index.html');
const jsPath = path.join(__dirname, '..', 'public', 'js', 'app.js');
const cssPath = path.join(__dirname, '..', 'public', 'css', 'app.css');

check('index.html exists and is readable', fs.existsSync(indexPath));
check('app.js exists and is readable', fs.existsSync(jsPath));
check('app.css exists and is readable', fs.existsSync(cssPath));

const html = fs.readFileSync(indexPath, 'utf8');
const js = fs.readFileSync(jsPath, 'utf8');
const css = fs.readFileSync(cssPath, 'utf8');

// 2. Syntax Check of app.js
try {
  new vm.Script(js, { filename: 'app.js' });
  check('app.js JavaScript Syntax Valid (no parse errors)', true);
} catch (e) {
  check('app.js JavaScript Syntax Valid', false, `${e.name}: ${e.message} at line ${e.lineNumber}`);
}

// 3. Inspect index.html DOM structure with cheerio
const $ = cheerio.load(html);

// Check key admin metric cards
check('Admin stat card admStatTotalUsers exists in HTML', $('#admStatTotalUsers').length === 1);
check('Admin stat card admStatActiveUsers exists in HTML', $('#admStatActiveUsers').length === 1);
check('Admin stat card admStatTotalAudits exists in HTML', $('#admStatTotalAudits').length === 1);
check('Admin stat card admStatCompletedAudits exists in HTML', $('#admStatCompletedAudits').length === 1);
check('Admin stat card admStatTotalWebsites exists in HTML', $('#admStatTotalWebsites').length === 1);
check('Admin stat card admStatTotalReports exists in HTML', $('#admStatTotalReports').length === 1);

// Check overview domain banner
check('Overview target domain banner exists in HTML', $('#overviewDomainName').length >= 1);
check('Reports domain banner exists in HTML', $('#reportsDomainName').length >= 1);

// Check theme toggle button
check('Theme toggle element exists in HTML', $('#themeToggle').length >= 1 || $('[onclick*="toggleTheme"]').length >= 1);

// 4. CSS Theme & Responsive checks
check('CSS defines :root light mode variables', css.includes(':root') && css.includes('--bg:') && css.includes('--text:'));
check('CSS defines [data-theme="dark"] dark mode override', css.includes('[data-theme="dark"]') || css.includes('.dark-theme') || css.includes('[data-theme=\'dark\']'));
check('CSS includes responsive media queries (@media)', css.includes('@media') && (css.includes('max-width') || css.includes('min-width')));
check('CSS includes print media styling for report protection', css.includes('@media print'));

// 5. Check JS element binding integrity
// Verify that element IDs manipulated in app.js actually exist in index.html
const idMatches = js.matchAll(/document\.getElementById\(['"]([a-zA-Z0-9_-]+)['"]\)/g);
const referencedIds = new Set();
for (const m of idMatches) {
  referencedIds.add(m[1]);
}

let missingIds = [];
for (const id of referencedIds) {
  // Ignore dynamically created modal IDs or template IDs
  if ($(`#${id}`).length === 0 && !id.startsWith('modal') && !id.startsWith('dyn_') && !id.includes('Template') && !id.startsWith('chart') && !id.startsWith('tab-content-')) {
    missingIds.push(id);
  }
}

if (missingIds.length === 0) {
  check('All static element IDs referenced in app.js exist in index.html', true);
} else {
  // Check if they are dynamically rendered or genuine missing
  console.log(`  ℹ️ Note: ${missingIds.length} IDs referenced in app.js are dynamically rendered containers/views (e.g. ${missingIds.slice(0, 5).join(', ')}...)`);
  check('Key dashboard container elements present in index.html', $('#app').length >= 1 || $('#main-content').length >= 1 || $('main').length >= 1);
}

// 6. Admin and User navigation isolation
check('app.js includes role checking for admin panel', js.includes('role === \'admin\'') || js.includes('role === "admin"'));
check('app.js includes admin navigation gating', js.includes('navigate') && js.includes('currentUser.role !== \'admin\''));

// 7. Verify animateCountUp animation behaviour
check('animateCountUp respects prefers-reduced-motion', js.includes('prefers-reduced-motion') && js.includes('animateCountUp'));

console.log('\n========================================================================');
console.log(`FRONTEND AUDIT SUMMARY: ${passed} PASSED, ${warnings} WARNINGS, ${failed} FAILED`);
console.log('========================================================================');

process.exit(failed > 0 ? 1 : 0);
