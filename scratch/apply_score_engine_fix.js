const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'services', 'scoreEngine.js');
let content = fs.readFileSync(filePath, 'utf8');

// Target 1: Early insufficient data check
const target1 = `  const pages = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ?').all(auditId);
  const validPages = pages.filter(p => p.http_status > 0);
  const totalPages = validPages.length || 1;
  const issues = db.prepare('SELECT category, severity, issue_code FROM seo_issues WHERE audit_id = ?').all(auditId);`;

const replacement1 = `  const pages = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ?').all(auditId);
  const usablePages = pages.filter(p => p.http_status >= 200 && p.http_status < 400 && p.status === 'analyzed');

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
      _reason: \`SEO health score unavailable: 0 usable HTML pages could be crawled and analyzed. Cause: \${reason}.\`,
      _minimum_evidence_required: 'At least 1 successfully analyzed HTML page (HTTP 200 OK) is required for a valid overall SEO health score.',
      _sample_size: 0,
      _total_discovered: pages.length
    };

    db.prepare(\`UPDATE audits SET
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
    \`).run(JSON.stringify(breakdown), auditId);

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
  const issues = db.prepare('SELECT category, severity, issue_code FROM seo_issues WHERE audit_id = ?').all(auditId);`;

// Target 2: score breakdown and update audits
const target2 = `  // Mathematical formula string for complete transparency
  const formulaExplanation = Object.entries(weights)
    .map(([c, w]) => \`(\${c}: \${categoryScores[c]} × \${w}%)\`)
    .join(' + ') + \` / 100 = \${finalOverall}\`;

  breakdown._formula = formulaExplanation;

  // Persist all 11 scores to database
  db.prepare(\`UPDATE audits SET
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
    score_breakdown = ?,
    indexable_pages_count = ?
    WHERE id = ?
  \`).run(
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
    JSON.stringify(breakdown),
    indexableCount,
    auditId
  );`;

const replacement2 = `  // Confidence and provisional status
  const isPartialCrawl = (usablePages.length < pages.length) || (audit.status === 'partial');
  const scoreStatus = isPartialCrawl ? 'provisional' : 'valid';
  const scoreConfidence = isPartialCrawl ? 'partial' : 'high';

  breakdown._score_status = scoreStatus;
  breakdown._confidence = scoreConfidence;
  breakdown._sample_size = usablePages.length;
  breakdown._total_discovered = pages.length;
  if (isPartialCrawl) {
    breakdown._provisional_note = \`Provisional score: calculated from \${usablePages.length} analyzed pages (\${pages.length - usablePages.length} unreached or non-HTML).\`;
  }

  // Mathematical formula string for complete transparency
  const formulaExplanation = Object.entries(weights)
    .map(([c, w]) => \`(\${c}: \${categoryScores[c]} × \${w}%)\`)
    .join(' + ') + \` / 100 = \${finalOverall}\`;

  breakdown._formula = formulaExplanation;

  // Persist all 11 scores to database
  db.prepare(\`UPDATE audits SET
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
  \`).run(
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
  );`;

// Target 3: getScoreLabel
const target3 = `function getScoreLabel(score) {
  if (score === null || score === undefined) return 'Not Measured';`;

const replacement3 = `function getScoreLabel(score) {
  if (score === null || score === undefined) return 'Score Unavailable';`;

// Normalize line endings
const normContent = content.replace(/\r\n/g, '\n');
const normT1 = target1.replace(/\r\n/g, '\n');
const normR1 = replacement1.replace(/\r\n/g, '\n');
const normT2 = target2.replace(/\r\n/g, '\n');
const normR2 = replacement2.replace(/\r\n/g, '\n');
const normT3 = target3.replace(/\r\n/g, '\n');
const normR3 = replacement3.replace(/\r\n/g, '\n');

if (!normContent.includes(normT1)) {
  console.error('Target 1 not found in scoreEngine.js');
  process.exit(1);
}
if (!normContent.includes(normT2)) {
  console.error('Target 2 not found in scoreEngine.js');
  process.exit(1);
}
if (!normContent.includes(normT3)) {
  console.error('Target 3 not found in scoreEngine.js');
  process.exit(1);
}

let updated = normContent.replace(normT1, normR1);
updated = updated.replace(normT2, normR2);
updated = updated.replace(normT3, normR3);

const finalContent = content.includes('\r\n') ? updated.replace(/\n/g, '\r\n') : updated;
fs.writeFileSync(filePath, finalContent, 'utf8');
console.log('Successfully updated services/scoreEngine.js');

