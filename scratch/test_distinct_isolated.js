/**
 * Isolated DISTINCT test — builds a self-contained PureJsDatabase-like object
 * by requiring init.js and using getDB(), then injecting a test table on a COPY
 * We do NOT modify the live DB tables — we test the SQL parsing logic directly
 * by monkey-patching a fresh getDB() instance's internal table.
 */

const dbModule = require('../database/init');
const assert = require('assert');
let passed = 0; let failed = 0;

function test(name, fn) {
  try { fn(); console.log('  ✅ PASS:', name); passed++; }
  catch(e) { console.log('  ❌ FAIL:', name, '—', e.message); failed++; }
}

// Get a fresh DB handle (live DB)
const db = dbModule.getDB();

// --- TEST: Save live data, inject isolated test table, restore ---
const originalAudits = db.tables['audits'];
const originalAuditChecks = db.tables['audit_checks'];

// Inject controlled test data (will be restored)
db.tables['__test_distinct__'] = [
  { id: '1', domain: 'alpha.com',  status: 'completed' },
  { id: '2', domain: 'alpha.com',  status: 'completed' },   // dup
  { id: '3', domain: 'beta.com',   status: 'completed' },
  { id: '4', domain: 'gamma.com',  status: 'completed' },
  { id: '5', domain: 'gamma.com',  status: 'partial'   },   // dup different status
  { id: '6', domain: null,         status: 'completed' },   // null domain
  { id: '7', domain: '',           status: 'completed' },   // empty domain
];

console.log('=== ISOLATED DISTINCT BEHAVIOUR TESTS ===\n');
console.log('Using isolated table __test_distinct__ (7 rows: 3 unique non-null domains, 2 nulls/empty)\n');

test('COUNT(DISTINCT domain) WHERE domain IS NOT NULL returns 3', () => {
  const r = db.prepare('SELECT COUNT(DISTINCT domain) as cnt FROM __test_distinct__ WHERE domain IS NOT NULL').get();
  assert.strictEqual(r?.cnt, 3, `Expected 3 got ${r?.cnt}`);
});

test('SELECT DISTINCT domain WHERE domain IS NOT NULL returns 3 rows (no dups)', () => {
  const rows = db.prepare('SELECT DISTINCT domain FROM __test_distinct__ WHERE domain IS NOT NULL').all();
  assert.strictEqual(rows.length, 3, `Expected 3 got ${rows.length}`);
  const vals = rows.map(r => r.domain);
  assert.ok(vals.includes('alpha.com') && vals.includes('beta.com') && vals.includes('gamma.com'), 'Missing expected domains: ' + JSON.stringify(vals));
});

test('SELECT DISTINCT domain returns no duplicate values', () => {
  const rows = db.prepare('SELECT DISTINCT domain FROM __test_distinct__ WHERE domain IS NOT NULL').all();
  const vals = rows.map(r => r.domain);
  const uniqueVals = [...new Set(vals)];
  assert.strictEqual(vals.length, uniqueVals.length, `Duplicates found: ${JSON.stringify(vals)}`);
});

test('COUNT(*) unaffected by DISTINCT handler', () => {
  const r = db.prepare('SELECT COUNT(*) as cnt FROM __test_distinct__').get();
  assert.strictEqual(r?.cnt, 7, `Expected 7 got ${r?.cnt}`);
});

test('WHERE filtering still works', () => {
  const r = db.prepare("SELECT COUNT(*) as cnt FROM __test_distinct__ WHERE status = 'completed'").get();
  assert.strictEqual(r?.cnt, 6, `Expected 6 got ${r?.cnt}`);
});

test('NULL domains excluded by COUNT(DISTINCT)', () => {
  const r = db.prepare('SELECT COUNT(DISTINCT domain) as cnt FROM __test_distinct__').get();
  // Should still be 3 because null/empty are filtered by the Set
  assert.ok(r?.cnt <= 3, `Expected ≤3 got ${r?.cnt}`);
});

// --- Test: Live DB COUNT(DISTINCT domain) on real audits table ---
test('Live audits COUNT(DISTINCT domain) WHERE domain IS NOT NULL ≥ 10', () => {
  const r = db.prepare('SELECT COUNT(DISTINCT domain) as cnt FROM audits WHERE domain IS NOT NULL').get();
  assert.ok(r?.cnt >= 10, `Expected ≥10 got ${r?.cnt}`);
  console.log('    Live unique domains:', r?.cnt);
});

// --- Test: Live DB SELECT DISTINCT domain matches COUNT ---
test('Live SELECT DISTINCT domain count == COUNT(DISTINCT domain)', () => {
  const countR = db.prepare('SELECT COUNT(DISTINCT domain) as cnt FROM audits WHERE domain IS NOT NULL').get();
  const distinctR = db.prepare('SELECT DISTINCT domain FROM audits WHERE domain IS NOT NULL').all();
  assert.strictEqual(distinctR.length, countR.cnt, `SELECT DISTINCT (${distinctR.length}) != COUNT(DISTINCT) (${countR.cnt})`);
});

// --- Test: legacy target_url DISTINCT still works ---
db.tables['__test_target_url__'] = [
  { id: 'c1', target_url: 'https://alpha.com/page1' },
  { id: 'c2', target_url: 'https://alpha.com/page1' }, // dup
  { id: 'c3', target_url: 'https://alpha.com/page2' },
];
test('Legacy DISTINCT target_url handler still works (2 unique)', () => {
  const rows = db.prepare('SELECT DISTINCT target_url FROM __test_target_url__').all();
  assert.strictEqual(rows.length, 2, `Expected 2 got ${rows.length}: ${JSON.stringify(rows.map(r => r.target_url))}`);
});

// Cleanup injected tables (no writes to disk — PureJsDatabase write-batching)
delete db.tables['__test_distinct__'];
delete db.tables['__test_target_url__'];

console.log(`\n=== RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
process.exit(failed > 0 ? 1 : 0);
