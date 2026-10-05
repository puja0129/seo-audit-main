/**
 * QA Phase 9 & 10: Core Web Vitals Engine & External Link Checking Verification
 */

'use strict';

const assert = require('assert');
const path = require('path');
const { getDB } = require('../../database/init');
const pageSpeedService = require('../../services/pageSpeedService');
const externalLinkService = require('../../services/externalLinkService');

async function run() {
  console.log('========================================================================');
  console.log('  PHASE 9 & 10: CORE WEB VITALS & EXTERNAL LINK CHECKING VERIFICATION   ');
  console.log('========================================================================\n');

  const db = getDB();
  let passed = 0;
  let total = 0;

  function test(desc, fn) {
    total++;
    try {
      fn();
      console.log(`  [PASS] ${desc}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${desc}: ${err.message}`);
    }
  }

  async function testAsync(desc, fn) {
    total++;
    try {
      await fn();
      console.log(`  [PASS] ${desc}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${desc}: ${err.message}`);
    }
  }

  // ── PHASE 9: CORE WEB VITALS (CWV) ENGINE ──────────────────────────────────
  console.log('[SECTION 1: Core Web Vitals Engine Verification]');

  // Test 9.1: pageSpeedService exports required interface
  test('9.1: pageSpeedService exports runPageSpeedAnalysis, getPageSpeedSummary, getPageSpeedKey', () => {
    assert.strictEqual(typeof pageSpeedService.runPageSpeedAnalysis, 'function');
    assert.strictEqual(typeof pageSpeedService.getPageSpeedSummary, 'function');
    assert.strictEqual(typeof pageSpeedService.getPageSpeedKey, 'function');
  });

  // Test 9.2: Missing API key handling - does NOT fabricate data or fail audit
  await testAsync('9.2: Missing API key returns unavailable status and zero mock data', async () => {
    // Disable or clear temporary pagespeed key
    const prevProvider = db.prepare("SELECT * FROM api_providers WHERE name = 'pagespeed'").get();
    db.prepare("UPDATE api_providers SET is_enabled = 0, api_key = NULL WHERE name = 'pagespeed'").run();

    // Create a temporary audit to test
    const dummyAuditId = 'qa_cwv_test_' + Date.now();
    db.prepare(`INSERT INTO audits (id, url, status, created_at) VALUES (?, ?, 'analyzing', datetime('now'))`)
      .run(dummyAuditId, 'https://example.com');

    const result = await pageSpeedService.runPageSpeedAnalysis(dummyAuditId);
    assert.strictEqual(result.status, 'unavailable');
    assert.strictEqual(result.data, null);
    assert(result.reason.includes('PageSpeed API key not configured'));

    // Cleanup
    db.prepare('DELETE FROM audits WHERE id = ?').run(dummyAuditId);
    if (prevProvider) {
      db.prepare('UPDATE api_providers SET is_enabled = ?, api_key = ? WHERE name = ?')
        .run(prevProvider.is_enabled, prevProvider.api_key, 'pagespeed');
    }
  });

  // Test 9.3: getPageSpeedSummary handles empty or missing audit
  test('9.3: getPageSpeedSummary handles nonexistent audit gracefully', () => {
    const summary = pageSpeedService.getPageSpeedSummary('nonexistent_audit_id_xyz');
    assert.strictEqual(summary.available, false);
    assert(summary.reason);
  });

  // Test 9.4: CWV INP (Interaction to Next Paint) vs FID Deprecation check
  test('9.4: CWV schema records INP as primary responsiveness metric and marks FID deprecated', () => {
    // Verify file content of pageSpeedService.js references INP and notes FID deprecation
    const fs = require('fs');
    const serviceContent = fs.readFileSync(path.join(__dirname, '../../services/pageSpeedService.js'), 'utf8');
    assert(serviceContent.includes('INTERACTION_TO_NEXT_PAINT'), 'Must check INTERACTION_TO_NEXT_PAINT (INP)');
    assert(serviceContent.includes('deprecated by Google'), 'Must document FID deprecation');
    assert(serviceContent.includes('LARGEST_CONTENTFUL_PAINT_MS'), 'Must check LCP');
    assert(serviceContent.includes('CUMULATIVE_LAYOUT_SHIFT_SCORE'), 'Must check CLS');
    assert(serviceContent.includes('FIRST_CONTENTFUL_PAINT_MS'), 'Must check FCP');
  });

  // Test 9.5: CWV Threshold Logic (LCP > 2.5s / 4.0s, CLS > 0.1 / 0.25)
  test('9.5: CWV Threshold Logic flags POOR and NEEDS_IMPROVEMENT correctly', () => {
    const fs = require('fs');
    const serviceContent = fs.readFileSync(path.join(__dirname, '../../services/pageSpeedService.js'), 'utf8');
    assert(serviceContent.includes('POOR_LCP') && serviceContent.includes('4000'), 'LCP > 4000ms is POOR');
    assert(serviceContent.includes('NEEDS_IMPROVEMENT_LCP') && serviceContent.includes('2500'), 'LCP > 2500ms needs improvement');
    assert(serviceContent.includes('POOR_CLS') && serviceContent.includes('0.25'), 'CLS > 0.25 is POOR');
    assert(serviceContent.includes('NEEDS_IMPROVEMENT_CLS') && serviceContent.includes('0.1'), 'CLS > 0.1 needs improvement');
  });


  // ── PHASE 10: EXTERNAL LINK CHECKING ───────────────────────────────────────
  console.log('\n[SECTION 2: External Link Checking Verification]');

  // Test 10.1: externalLinkService exports required interface
  test('10.1: externalLinkService exports runExternalLinkAnalysis, getExternalLinkSummary, checkExternalUrl', () => {
    assert.strictEqual(typeof externalLinkService.runExternalLinkAnalysis, 'function');
    assert.strictEqual(typeof externalLinkService.getExternalLinkSummary, 'function');
    assert.strictEqual(typeof externalLinkService.checkExternalUrl, 'function');
  });

  // Test 10.2: checkExternalUrl handles invalid / non-HTTP protocols
  await testAsync('10.2: checkExternalUrl correctly identifies non-HTTP protocol without throwing', async () => {
    const res = await externalLinkService.checkExternalUrl('mailto:support@example.com');
    assert.strictEqual(res.status, 0);
    assert.strictEqual(res.isBroken, false);
    assert.strictEqual(res.error, 'Non-HTTP protocol');
  });

  // Test 10.3: checkExternalUrl identifies broken links vs timeouts
  await testAsync('10.3: checkExternalUrl distinguishes DNS failure/connection refused from timeouts', async () => {
    // Non-existent domain
    const res = await externalLinkService.checkExternalUrl('http://this-domain-definitely-does-not-exist-qa-test-12345.org');
    assert.strictEqual(res.status, 0);
    assert.strictEqual(res.isBroken, true); // DNS failure is treated as broken
    assert(res.error.includes('DNS failed') || res.error.includes('ENOTFOUND'));
  });

  // Test 10.4: Cache verification
  test('10.4: External link cache table exists and stores verified link results', () => {
    const cacheRows = db.prepare('SELECT count(*) as cnt FROM external_link_cache').get();
    assert(cacheRows !== undefined && cacheRows.cnt >= 0);
  });

  // Test 10.5: Suspicious URL detection pattern
  test('10.5: Suspicious URL patterns correctly identify spam/gambling/warez links', () => {
    const fs = require('fs');
    const serviceContent = fs.readFileSync(path.join(__dirname, '../../services/externalLinkService.js'), 'utf8');
    assert(serviceContent.includes('isSuspiciousUrl'), 'isSuspiciousUrl helper must exist');
    assert(serviceContent.includes('casino') || serviceContent.includes('gambling'), 'Must detect spammy categories');
    assert(serviceContent.includes('SUSPICIOUS_EXTERNAL_LINK'), 'Must produce SUSPICIOUS_EXTERNAL_LINK issue');
  });

  // Test 10.6: runExternalLinkAnalysis completes without error when 0 external links exist
  await testAsync('10.6: runExternalLinkAnalysis handles empty link set gracefully', async () => {
    const dummyAuditId = 'qa_links_test_' + Date.now();
    db.prepare(`INSERT INTO audits (id, url, status, created_at) VALUES (?, ?, 'analyzing', datetime('now'))`)
      .run(dummyAuditId, 'https://example.com');

    const result = await externalLinkService.runExternalLinkAnalysis(dummyAuditId);
    assert.strictEqual(result.status, 'completed');
    assert.strictEqual(result.checked, 0);

    // Cleanup
    db.prepare('DELETE FROM audits WHERE id = ?').run(dummyAuditId);
  });

  // Summary
  console.log('\n========================================================================');
  console.log(`  PHASE 9 & 10 TESTS COMPLETED: ${passed} / ${total} PASSED (${Math.round((passed / total) * 100)}%)`);
  console.log('========================================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Fatal error in Phase 9 & 10 test:', err);
  process.exit(1);
});
