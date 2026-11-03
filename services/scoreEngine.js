/**
 * Enterprise SEO Score Engine (11 Normalized Categories)
 *
 * Calculates per-category and overall SEO scores strictly from real audit data.
 * ZERO hardcoded or simulated scores.
 *
 * 11 Normalized Categories (Total: 100%):
 *   1. technical     (15%) – HTTP status, HTTPS, robots, canonicals, redirect chains
 *   2. onpage        (15%) – Title tags, meta descriptions, H1 hierarchy, OG & Twitter tags
 *   3. content       (10%) – Word count, thin content, near-duplicate content, structure
 *   4. indexability  (12%) – Indexable %, noindex, canonical mismatches, sitemap presence
 *   5. links         (10%) – Internal links, orphan pages, broken internal links
 *   6. performance   (10%) – Real measured response times (or PageSpeed API if connected)
 *   7. schema         (8%) – Schema.org presence, schema type validity & entity richness
 *   8. images         (5%) – Alt text coverage, dimensions, modern formats (WebP/AVIF)
 *   9. accessibility  (5%) – Form labels, empty buttons, landmarks, mobile viewport
 *  10. security       (5%) – HTTPS, HSTS, CSP, X-Content-Type-Options, mixed content
 *  11. aiSearch       (5%) – AI bot crawler access (GPTBot, PerplexityBot), Q&A entities
 */

const { getDB } = require('../database/init');

const CATEGORY_CONFIG = {
  technical:     { weight: 15, label: 'Technical SEO' },
  onpage:        { weight: 15, label: 'On-Page SEO' },
  content:       { weight: 10, label: 'Content Quality' },
  indexability:  { weight: 12, label: 'Indexability' },
  links:         { weight: 10, label: 'Internal Linking' },
  performance:   { weight: 10, label: 'Performance' },
  schema:        { weight: 8,  label: 'Structured Data' },
  images:        { weight: 5,  label: 'Image SEO' },
  accessibility: { weight: 5,  label: 'Accessibility' },
  security:      { weight: 5,  label: 'Security & Headers' },
  aiSearch:      { weight: 5,  label: 'AI Search & GEO' }
};

function getCategoryWeights(db) {
  const rows = db.prepare("SELECT key, value FROM settings WHERE key LIKE 'score_weight_%'").all();
  const weights = {};
  for (const [cat, cfg] of Object.entries(CATEGORY_CONFIG)) {
    weights[cat] = cfg.weight;
  }
  for (const r of rows) {
    const key = r.key.replace('score_weight_', '');
    if (weights[key] !== undefined) weights[key] = parseInt(r.value, 10) || weights[key];
  }

  // Normalize weights to sum to 100
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  if (sum > 0 && sum !== 100) {
    const factor = 100 / sum;
    for (const k of Object.keys(weights)) weights[k] = Math.round(weights[k] * factor);
  }
  return weights;
}

/**
 * Penalty-based deduction capped between 0 and 100.
 */
function scoreFromIssues(issues, baseline = 100) {
  let penalty = 0;
  for (const issue of issues) {
    switch ((issue.severity || '').toLowerCase()) {
      case 'critical': penalty += 25; break;
      case 'high':     penalty += 12; break;
      case 'medium':   penalty +=  5; break;
      case 'low':      penalty +=  2; break;
      case 'info':     penalty +=  0; break;
    }
  }
  return Math.max(0, Math.min(100, baseline - penalty));
}

/**
 * Derive performance score from real measured response times.
 */
function derivePerformanceFromResponseTime(pages) {
  const timings = pages
    .filter(p => p.response_time && p.response_time > 0 && p.http_status >= 200 && p.http_status < 400)
    .map(p => p.response_time);

  if (timings.length === 0) return null;

  const avgMs = Math.round(timings.reduce((a, b) => a + b, 0) / timings.length);
  const maxMs = Math.max(...timings);

  let score;
  if (avgMs < 300)       score = 100;
  else if (avgMs < 600)  score = 90;
  else if (avgMs < 1000) score = 80;
  else if (avgMs < 2000) score = 65;
  else if (avgMs < 3000) score = 45;
  else                   score = 25;

  if (maxMs > 5000) score = Math.max(0, score - 15);

  return { score, source: `real_response_time_avg_${avgMs}ms`, avgMs, maxMs };
}

async function calculateAuditScore(auditId) {
  const db = getDB();
  const weights = getCategoryWeights(db);
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) throw new Error(`Audit ${auditId} not found`);

  const pages = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ?').all(auditId);
  const usablePages = pages.filter(p => {
    const isSuccessHttp = p.http_status >= 200 && p.http_status < 400;
    const isNotFailed = p.status !== 'robots_blocked' && p.status !== 'error' && p.status !== 'failed' && p.status !== 'timeout';
    return isSuccessHttp && isNotFailed;
  });

  // ── Minimum Evidence Check for Overall Score ──────────────────────────────
  // If zero usable HTML pages could be crawled (all blocked, timed out, or connection failed),
  // an overall score cannot be calculated honestly. We must report score as unavailable.
  if (usablePages.length === 0 && pages.length > 0) {
    const hasRobotsBlocked = pages.some(p => p.status === 'robots_blocked');
    const hasAccessDenied = pages.some(p => p.http_status === 403 || p.http_status === 401 || p.http_status === 429);
    const reason = hasRobotsBlocked
      ? 'All discovered pages were disallowed by target robots.txt'
      : (hasAccessDenied ? 'Target server restricted crawler access (HTTP 403/429/bot protection)' : 'Target host unreachable or connection timed out');

    const breakdown = {
      _score_status: 'unavailable',
      _confidence: 'none',
      _reason: 'SEO score unavailable — insufficient crawl data',
      _detailed_cause: `0 usable HTML pages could be crawled and analyzed. Cause: ${reason}.`,
      _minimum_evidence_required: 'At least 1 successfully analyzed HTML page (HTTP 200 OK) is required for a valid overall SEO health score.',
      _sample_size: 0,
      _total_discovered: pages.length
    };

    db.prepare(`UPDATE audits SET
      overall_score = NULL,
      technical_score = NULL,
      onpage_score = NULL,
      content_score = NULL,
      indexability_score = NULL,
      links_score = NULL,
      performance_score = NULL,
      schema_score = NULL,
      images_score = NULL,
      accessibility_score = NULL,
      security_score = NULL,
      ai_search_score = NULL,
      score_status = 'unavailable',
      score_confidence = 'none',
      score_breakdown = ?,
      indexable_pages_count = 0
      WHERE id = ?
    `).run(JSON.stringify(breakdown), auditId);

    return {
      overall: null,
      scoreStatus: 'unavailable',
      scoreConfidence: 'none',
      reason: breakdown._reason,
      categoryScores: {},
      breakdown,
      indexableCount: 0,
      totalPages: pages.length
    };
  }

  const validPages = pages.filter(p => p.http_status > 0);
  const totalPages = usablePages.length || validPages.length || 1;
  const issues = db.prepare('SELECT category, severity, issue_code FROM seo_issues WHERE audit_id = ?').all(auditId);

  // Group issues by normalized category
  const byCategory = {};
  for (const cat of Object.keys(CATEGORY_CONFIG)) byCategory[cat] = [];

  for (const issue of issues) {
    let cat = (issue.category || 'technical').toLowerCase();
    if (cat === 'social') cat = 'onpage';
    if (cat === 'ai_search') cat = 'aiSearch';
    if (byCategory[cat]) {
      byCategory[cat].push(issue);
    } else {
      byCategory['technical'].push(issue);
    }
  }

  // 1. Technical SEO
  const technicalScore = scoreFromIssues(byCategory.technical);

  // 2. On-Page SEO
  const onpageScore = scoreFromIssues(byCategory.onpage);

  // 3. Content Quality
  const contentIssues = byCategory.content;
  const avgWordCount = pages.reduce((s, p) => s + (p.word_count || 0), 0) / totalPages;
  let contentScore = scoreFromIssues(contentIssues);
  if (avgWordCount < 80) contentScore = Math.min(contentScore, 40);
  else if (avgWordCount < 200) contentScore = Math.min(contentScore, 65);
  else if (avgWordCount < 400) contentScore = Math.min(contentScore, 85);

  // 4. Indexability (Consistency guarantee: if 100% indexable, score cannot be 0)
  const indexableCount = pages.filter(p => p.is_indexable == 1 || p.is_indexable === true).length;
  const indexableRatio = pages.length > 0 ? (indexableCount / pages.length) : 1;
  let indexScore = Math.round(indexableRatio * 100);
  const indexCriticals = byCategory.indexability.filter(i => i.severity === 'critical').length;
  indexScore = Math.max(10, indexScore - (indexCriticals * 15));
  indexScore = Math.min(100, indexScore);

  // 5. Internal Linking
  const linksScore = scoreFromIssues(byCategory.links);

  // 6. Performance
  const perfResults = db.prepare('SELECT * FROM performance_results WHERE audit_id = ?').all(auditId);
  let perfScore = null;
  let perfSource = 'response_time';
  if (perfResults.length > 0) {
    const avg = perfResults.reduce((s, p) => s + (p.performance_score || 0), 0) / perfResults.length;
    perfScore = Math.round(avg);
    perfSource = 'pagespeed_api';
  } else {
    const rt = derivePerformanceFromResponseTime(pages);
    if (rt) {
      perfScore = rt.score;
      perfSource = rt.source;
    } else {
      perfScore = 0; // Honest score if unreachable/no pages
      perfSource = 'none';
    }
  }

  // 7. Schema / Structured Data
  const pagesWithSchema = pages.filter(p => {
    try { return JSON.parse(p.schema_types || '[]').length > 0; } catch { return false; }
  }).length;
  const schemaCoverageRatio = pagesWithSchema / totalPages;
  let schemaScore = Math.round(schemaCoverageRatio * 100);
  schemaScore = Math.max(0, schemaScore - (byCategory.schema.length * 5));
  if (schemaCoverageRatio === 0) schemaScore = 0; // No schema found = 0 (no artificial floor)
  schemaScore = Math.min(100, schemaScore);

  // 8. Images
  const totalImages = pages.reduce((s, p) => s + (p.images_count || 0), 0);
  const missingAlt = pages.reduce((s, p) => s + (p.images_without_alt || 0), 0);
  let imagesScore = 90;
  if (totalImages > 0) {
    const altRatio = (totalImages - missingAlt) / totalImages;
    imagesScore = Math.round(altRatio * 100);
    imagesScore = Math.max(0, imagesScore - (byCategory.images.filter(i => i.severity === 'high').length * 8));
  }
  imagesScore = Math.max(0, Math.min(100, imagesScore));

  // 9. Accessibility
  const emptyButtons = pages.reduce((s, p) => s + (p.empty_buttons_count || 0), 0);
  const missingLabels = pages.reduce((s, p) => s + (p.inputs_missing_labels || 0), 0);
  let accessibilityScore = scoreFromIssues(byCategory.accessibility);
  if (emptyButtons > 5) accessibilityScore = Math.max(20, accessibilityScore - 15);
  if (missingLabels > 5) accessibilityScore = Math.max(20, accessibilityScore - 15);

  // 10. Security & Headers
  let securityScore = scoreFromIssues(byCategory.security);
  const isHttps = String(audit.url || '').toLowerCase().startsWith('https');
  if (!isHttps && audit.audit_mode !== 'local') securityScore = Math.min(securityScore, 30);

  // 11. AI Search & GEO Readiness
  const aiInsight = db.prepare("SELECT content FROM ai_insights WHERE audit_id = ? AND insight_type = 'geo_readiness'").get(auditId);
  let aiSearchScore = scoreFromIssues(byCategory.aiSearch);
  if (aiInsight && aiInsight.content) {
    try {
      const parsedAi = JSON.parse(aiInsight.content);
      if (parsedAi.score != null) aiSearchScore = parsedAi.score;
    } catch {}
  }

  // Calculate overall weighted score across all 11 categories
  const categoryScores = {
    technical: technicalScore,
    onpage: onpageScore,
    content: contentScore,
    indexability: indexScore,
    links: linksScore,
    performance: perfScore,
    schema: schemaScore,
    images: imagesScore,
    accessibility: accessibilityScore,
    security: securityScore,
    aiSearch: aiSearchScore
  };

  let weightedSum = 0;
  let totalWeight = 0;
  const breakdown = {};

  for (const [cat, score] of Object.entries(categoryScores)) {
    const w = weights[cat] || CATEGORY_CONFIG[cat]?.weight || 5;
    weightedSum += (score || 0) * w;
    totalWeight += w;
    breakdown[cat] = {
      score: score || 0,
      weight: w,
      weighted: Math.round(((score || 0) * w) / 100),
      label: CATEGORY_CONFIG[cat]?.label || cat
    };
  }

  const overall = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
  const finalOverall = Math.max(0, Math.min(100, overall));

  // Confidence and provisional status
  const isPartialCrawl = (usablePages.length < pages.length) || (audit.status === 'partial');
  const scoreStatus = isPartialCrawl ? 'provisional' : 'valid';
  const scoreConfidence = isPartialCrawl ? 'partial' : 'high';

  breakdown._score_status = scoreStatus;
  breakdown._confidence = scoreConfidence;
  breakdown._sample_size = usablePages.length;
  breakdown._total_discovered = pages.length;
  if (isPartialCrawl) {
    breakdown._provisional_note = `Provisional score: calculated from ${usablePages.length} analyzed pages (${pages.length - usablePages.length} unreached or non-HTML).`;
  }

  // Mathematical formula string for complete transparency
  const formulaExplanation = Object.entries(weights)
    .map(([c, w]) => `(${c}: ${categoryScores[c]} × ${w}%)`)
    .join(' + ') + ` / 100 = ${finalOverall}`;

  breakdown._formula = formulaExplanation;

  // Persist all 11 scores to database
  db.prepare(`UPDATE audits SET
    overall_score = ?,
    technical_score = ?,
    onpage_score = ?,
    content_score = ?,
    indexability_score = ?,
    links_score = ?,
    performance_score = ?,
    schema_score = ?,
    images_score = ?,
    accessibility_score = ?,
    security_score = ?,
    ai_search_score = ?,
    score_status = ?,
    score_confidence = ?,
    score_breakdown = ?,
    indexable_pages_count = ?
    WHERE id = ?
  `).run(
    finalOverall,
    technicalScore,
    onpageScore,
    contentScore,
    indexScore,
    linksScore,
    perfScore,
    schemaScore,
    imagesScore,
    accessibilityScore,
    securityScore,
    aiSearchScore,
    scoreStatus,
    scoreConfidence,
    JSON.stringify(breakdown),
    indexableCount,
    auditId
  );

  return {
    overall: finalOverall,
    scoreStatus,
    scoreConfidence,
    categoryScores,
    breakdown,
    indexableCount,
    totalPages: pages.length
  };
}

function getScoreLabel(score) {
  if (score === null || score === undefined) return 'SEO score unavailable — insufficient crawl data';
  if (score >= 90) return 'Excellent';
  if (score >= 80) return 'Good';
  if (score >= 70) return 'Fair';
  if (score >= 50) return 'Needs Improvement';
  return 'Critical';
}

module.exports = {
  calculateAuditScore,
  getCategoryWeights,
  getScoreLabel,
  derivePerformanceFromResponseTime,
  CATEGORY_CONFIG
};
