const crypto = require('crypto');
const { getDB } = require('../database/init');
const { calculateAuditScore, getScoreLabel, CATEGORY_CONFIG } = require('../services/scoreEngine');

async function verifyReq5And6() {
  const db = getDB();
  console.log('=== VERIFYING REQUIREMENT 5: PARTIAL CRAWL PROVISIONAL SCORING ===\n');

  const partialAuditId = 'test-partial-' + crypto.randomUUID();
  try {
    // 1. Create a partial crawl audit
    db.prepare(`
      INSERT INTO audits (id, url, domain, status, audit_mode, created_at, pages_discovered, pages_analyzed)
      VALUES (?, ?, ?, 'partial', 'crawler', datetime('now'), 5, 2)
    `).run(partialAuditId, 'https://partial-example.com/', 'partial-example.com');

    // 2 usable pages
    db.prepare(`
      INSERT INTO audit_pages (id, audit_id, url, http_status, status, word_count, response_time, is_indexable, images_count, images_without_alt, schema_types)
      VALUES (?, ?, ?, 200, 'analyzed', 500, 250, 1, 4, 0, '[]')
    `).run(crypto.randomUUID(), partialAuditId, 'https://partial-example.com/');

    db.prepare(`
      INSERT INTO audit_pages (id, audit_id, url, http_status, status, word_count, response_time, is_indexable, images_count, images_without_alt, schema_types)
      VALUES (?, ?, ?, 200, 'analyzed', 600, 320, 1, 2, 1, '[]')
    `).run(crypto.randomUUID(), partialAuditId, 'https://partial-example.com/about');

    // 3 blocked / timed out pages
    db.prepare(`
      INSERT INTO audit_pages (id, audit_id, url, http_status, status, word_count, response_time, is_indexable)
      VALUES (?, ?, ?, null, 'timeout', 0, null, 0)
    `).run(crypto.randomUUID(), partialAuditId, 'https://partial-example.com/team');

    db.prepare(`
      INSERT INTO audit_pages (id, audit_id, url, http_status, status, word_count, response_time, is_indexable)
      VALUES (?, ?, ?, 403, 'error', 0, null, 0)
    `).run(crypto.randomUUID(), partialAuditId, 'https://partial-example.com/pricing');

    db.prepare(`
      INSERT INTO audit_pages (id, audit_id, url, http_status, status, word_count, response_time, is_indexable)
      VALUES (?, ?, ?, null, 'robots_blocked', 0, null, 0)
    `).run(crypto.randomUUID(), partialAuditId, 'https://partial-example.com/admin');

    const partialScore = await calculateAuditScore(partialAuditId);
    console.log('Partial Crawl Score Result:');
    console.log('   - Overall Score:', partialScore.overall);
    console.log('   - Score Status:', partialScore.scoreStatus);
    console.log('   - Confidence:', partialScore.scoreConfidence);
    console.log('   - Breakdown sample size:', partialScore.breakdown._sample_size);
    console.log('   - Breakdown total discovered:', partialScore.breakdown._total_discovered);
    console.log('   - Provisional Note:', partialScore.breakdown._provisional_note);
    console.log('   - Schema Score (with 0 schema found):', partialScore.categoryScores.schema);

    if (partialScore.scoreStatus !== 'provisional') {
      throw new Error(`Expected scoreStatus 'provisional', got '${partialScore.scoreStatus}'`);
    }
    if (partialScore.scoreConfidence !== 'partial') {
      throw new Error(`Expected scoreConfidence 'partial', got '${partialScore.scoreConfidence}'`);
    }
    if (partialScore.breakdown._sample_size !== 2) {
      throw new Error(`Expected sample_size 2, got ${partialScore.breakdown._sample_size}`);
    }
    if (partialScore.breakdown._total_discovered !== 5) {
      throw new Error(`Expected total_discovered 5, got ${partialScore.breakdown._total_discovered}`);
    }
    // Verify schema does NOT default to 100
    if (partialScore.categoryScores.schema !== 0) {
      throw new Error(`Expected schema score 0 when 0 pages have schema, got ${partialScore.categoryScores.schema}`);
    }
    console.log('✅ Partial crawl calculations and provisional labelling verified successfully!\n');
  } finally {
    // Clean up test records
    db.prepare('DELETE FROM audit_pages WHERE audit_id = ?').run(partialAuditId);
    db.prepare('DELETE FROM audits WHERE id = ?').run(partialAuditId);
  }

  console.log('=== VERIFYING REQUIREMENT 6: NORMAL ACCESSIBLE SITE SCORING & FORMULA INTEGRITY ===\n');

  const normalAuditId = 'test-normal-' + crypto.randomUUID();
  try {
    db.prepare(`
      INSERT INTO audits (id, url, domain, status, audit_mode, created_at, pages_discovered, pages_analyzed)
      VALUES (?, ?, ?, 'completed', 'crawler', datetime('now'), 3, 3)
    `).run(normalAuditId, 'https://accessible-site.com/', 'accessible-site.com');

    // 3 healthy pages with schema, good word counts, fast response times
    for (let i = 1; i <= 3; i++) {
      db.prepare(`
        INSERT INTO audit_pages (id, audit_id, url, http_status, status, word_count, response_time, is_indexable, images_count, images_without_alt, schema_types)
        VALUES (?, ?, ?, 200, 'analyzed', 800, 180, 1, 5, 0, '["WebPage"]')
      `).run(crypto.randomUUID(), normalAuditId, `https://accessible-site.com/page${i}`);
    }

    const normalScore = await calculateAuditScore(normalAuditId);
    console.log('Normal Site Score Result:');
    console.log('   - Overall Score:', normalScore.overall);
    console.log('   - Score Status:', normalScore.scoreStatus);
    console.log('   - Confidence:', normalScore.scoreConfidence);
    console.log('   - Formula String:', normalScore.breakdown._formula);
    console.log('   - Category Scores:', JSON.stringify(normalScore.categoryScores, null, 2));

    if (normalScore.scoreStatus !== 'valid') {
      throw new Error(`Expected scoreStatus 'valid', got '${normalScore.scoreStatus}'`);
    }
    if (normalScore.scoreConfidence !== 'high') {
      throw new Error(`Expected scoreConfidence 'high', got '${normalScore.scoreConfidence}'`);
    }
    if (typeof normalScore.overall !== 'number' || normalScore.overall < 80) {
      throw new Error(`Expected high numeric score for healthy site, got ${normalScore.overall}`);
    }

    // Verify weights sum to 100 and formula matches
    let manualSum = 0;
    for (const [cat, cfg] of Object.entries(CATEGORY_CONFIG)) {
      const score = normalScore.categoryScores[cat] || 0;
      manualSum += (score * cfg.weight);
    }
    const expectedOverall = Math.round(manualSum / 100);
    console.log(`   - Manual Formula Weighted Calculation: ${expectedOverall}, Engine Produced: ${normalScore.overall}`);
    if (normalScore.overall !== expectedOverall) {
      throw new Error(`Formula mismatch: manual ${expectedOverall} != engine ${normalScore.overall}`);
    }

    console.log('✅ Normal accessible site scoring, category weights, and formula integrity verified!\n');
  } finally {
    db.prepare('DELETE FROM audit_pages WHERE audit_id = ?').run(normalAuditId);
    db.prepare('DELETE FROM audits WHERE id = ?').run(normalAuditId);
  }
}

verifyReq5And6().catch(err => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});

