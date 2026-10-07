const fs = require('fs');
const path = require('path');

const controlled = JSON.parse(fs.readFileSync(path.join(__dirname, 'controlled_audit_result.json'), 'utf8'));
const issues = controlled.issues || [];

// Ground truth mapping on controlled benchmark site
const groundTruth = [
  { rule: 'MISSING_TITLE', expected: 1, category: 'onpage', severity: 'critical', file: 'services/issueEngine.js', desc: 'Pages lacking a <title> tag' },
  { rule: 'DUPLICATE_PAGE_TITLES', expected: 2, category: 'onpage', severity: 'high', file: 'services/issueEngine.js', desc: 'Multiple pages sharing identical title text' },
  { rule: 'TITLE_TOO_SHORT', expected: 6, category: 'onpage', severity: 'low', file: 'services/issueEngine.js', desc: 'Title length < 30 characters' },
  { rule: 'MISSING_META_DESCRIPTION', expected: 2, category: 'onpage', severity: 'high', file: 'services/issueEngine.js', desc: 'Pages missing meta description tag' },
  { rule: 'DUPLICATE_META_DESCRIPTION', expected: 3, category: 'onpage', severity: 'high', file: 'services/issueEngine.js', desc: 'Multiple pages with identical description' },
  { rule: 'META_DESC_TOO_SHORT', expected: 11, category: 'onpage', severity: 'low', file: 'services/issueEngine.js', desc: 'Description length < 70 characters' },
  { rule: 'MISSING_H1', expected: 1, category: 'onpage', severity: 'high', file: 'services/issueEngine.js', desc: 'Pages without any H1 tag' },
  { rule: 'MULTIPLE_H1', expected: 1, category: 'onpage', severity: 'medium', file: 'services/issueEngine.js', desc: 'Pages with more than one H1 tag' },
  { rule: 'MISSING_CANONICAL', expected: 21, category: 'technical', severity: 'high', file: 'services/issueEngine.js', desc: 'Pages missing rel=canonical tag' },
  { rule: 'PAGE_NOT_FOUND_404', expected: 1, category: 'technical', severity: 'critical', file: 'services/issueEngine.js', desc: 'Internal link pointing to a 404 response' },
  { rule: 'DUPLICATE_CONTENT_EXACT', expected: 1, category: 'content', severity: 'critical', file: 'services/issueEngine.js', desc: 'Pages with identical MD5 body hash' },
  { rule: 'NEAR_DUPLICATE_CONTENT', expected: 8, category: 'content', severity: 'medium', file: 'services/crawler.js', desc: 'Pages with Jaccard word similarity >= 0.8' },
  { rule: 'THIN_CONTENT_CRITICAL', expected: 21, category: 'content', severity: 'critical', file: 'services/issueEngine.js', desc: 'Pages with word count < 100 words' },
  { rule: 'IMAGES_MISSING_ALT', expected: 1, category: 'images', severity: 'medium', file: 'services/issueEngine.js', desc: 'Images lacking alt attribute' },
  { rule: 'CSP_HEADER_MISSING', expected: 21, category: 'security', severity: 'low', file: 'services/issueEngine.js', desc: 'Missing Content-Security-Policy header' },
  { rule: 'MISSING_OPEN_GRAPH', expected: 21, category: 'social', severity: 'low', file: 'services/issueEngine.js', desc: 'Missing og:title or og:image tags' },
  { rule: 'MISSING_LANG_ATTRIBUTE', expected: 3, category: 'international', severity: 'low', file: 'services/issueEngine.js', desc: '<html> tag lacking lang attribute' }
];

const results = groundTruth.map(item => {
  const actualCount = issues.filter(i => i.issue_code === item.rule).length;
  const match = actualCount === item.expected;
  return {
    rule_code: item.rule,
    category: item.category,
    severity: item.severity,
    source_file: item.file,
    description: item.desc,
    expected_count: item.expected,
    actual_detected_count: actualCount,
    true_positives: Math.min(item.expected, actualCount),
    false_positives: Math.max(0, actualCount - item.expected),
    false_negatives: Math.max(0, item.expected - actualCount),
    precision: actualCount > 0 ? (Math.min(item.expected, actualCount) / actualCount) : 1.0,
    recall: item.expected > 0 ? (Math.min(item.expected, actualCount) / item.expected) : 1.0,
    accuracy_status: match ? 'PASS' : (actualCount > 0 ? 'PARTIAL' : 'FAIL'),
    sample_evidence: issues.filter(i => i.issue_code === item.rule).slice(0, 2).map(i => ({
      title: i.title,
      description: i.description,
      current_value: i.current_value,
      recommended_value: i.recommended_value
    }))
  };
});

const dest = path.join(__dirname, '..', 'forensic-verification', 'FORENSIC_RULE_RESULTS.json');
fs.writeFileSync(dest, JSON.stringify(results, null, 2));
console.log(`Generated FORENSIC_RULE_RESULTS.json with ${results.length} evaluated rules.`);
