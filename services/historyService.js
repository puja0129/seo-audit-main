/**
 * Historical Audit Comparison & Regression Service
 *
 * Compares two audit snapshots (baseline audit vs current audit)
 * to provide a comprehensive delta analysis:
 * - Score changes across all 11 SEO categories
 * - Resolved issues vs newly introduced issues vs regressions
 * - Page inventory changes (new, removed, modified pages)
 * - Response time and Core Web Vitals progression
 */

const { getDB } = require('../database/init');
const { buildNormalizedAudit } = require('./auditModel');

/**
 * Compares two audits by ID.
 * @param {string} auditId1 - Baseline audit ID (older)
 * @param {string} auditId2 - Comparison audit ID (newer)
 * @returns {Object} Comparative analysis report
 */
function compareAudits(auditId1, auditId2) {
  const norm1 = buildNormalizedAudit(auditId1);
  const norm2 = buildNormalizedAudit(auditId2);

  // 1. Overall & Category Score Deltas
  const scoreComparison = {
    overall: {
      baseline: norm1.score.overall,
      current: norm2.score.overall,
      delta: norm2.score.overall - norm1.score.overall,
      status: (norm2.score.overall - norm1.score.overall) > 0 ? 'improved' : ((norm2.score.overall - norm1.score.overall) < 0 ? 'declined' : 'unchanged')
    },
    categories: {}
  };

  for (const [cat, data1] of Object.entries(norm1.score.categories)) {
    const data2 = norm2.score.categories[cat] || { score: 0 };
    const delta = data2.score - data1.score;
    scoreComparison.categories[cat] = {
      label: data1.label || cat,
      baselineScore: data1.score,
      currentScore: data2.score,
      delta,
      status: delta > 0 ? 'improved' : (delta < 0 ? 'declined' : 'unchanged')
    };
  }

  // 2. Issue Lifecycle Analysis
  // Map issues by (category + code + title)
  const keyFn = iss => `${iss.category || ''}::${iss.code || ''}::${iss.title || ''}`;
  const issues1Map = new Map();
  const issList1 = Array.isArray(norm1.issues) ? norm1.issues : (norm1.issues?.all || []);
  issList1.forEach(i => issues1Map.set(keyFn(i), i));

  const issues2Map = new Map();
  const issList2 = Array.isArray(norm2.issues) ? norm2.issues : (norm2.issues?.all || []);
  issList2.forEach(i => issues2Map.set(keyFn(i), i));

  const resolvedIssues = [];
  const newIssues = [];
  const persistingIssues = [];
  const regressions = [];

  // Check resolved vs persisting
  for (const [key, iss1] of issues1Map.entries()) {
    if (!issues2Map.has(key)) {
      resolvedIssues.push(iss1);
    } else {
      const iss2 = issues2Map.get(key);
      const sevRank = { critical: 4, high: 3, medium: 2, low: 1, info: 0 };
      const rank1 = sevRank[iss1.severity] || 0;
      const rank2 = sevRank[iss2.severity] || 0;
      if (rank2 > rank1) {
        regressions.push({
          previous: iss1,
          current: iss2,
          reason: `Severity escalated from ${iss1.severity} to ${iss2.severity}`
        });
      } else {
        persistingIssues.push(iss2);
      }
    }
  }

  // Check new issues
  for (const [key, iss2] of issues2Map.entries()) {
    if (!issues1Map.has(key)) {
      newIssues.push(iss2);
    }
  }

  // 3. Page Inventory Progression
  const pList1 = Array.isArray(norm1.pages) ? norm1.pages : (norm1.pages?.all || []);
  const pList2 = Array.isArray(norm2.pages) ? norm2.pages : (norm2.pages?.all || []);
  const pages1Map = new Map(pList1.map(p => [p.url, p]));
  const pages2Map = new Map(pList2.map(p => [p.url, p]));

  const addedPages = [];
  const removedPages = [];
  const commonPages = [];

  for (const [url, p2] of pages2Map.entries()) {
    if (!pages1Map.has(url)) {
      addedPages.push({ url, status: p2.http_status, depth: p2.crawl_depth });
    } else {
      const p1 = pages1Map.get(url);
      commonPages.push({
        url,
        baselineStatus: p1.http_status,
        currentStatus: p2.http_status,
        baselineResponseTime: p1.response_time,
        currentResponseTime: p2.response_time,
        responseTimeDelta: (p2.response_time || 0) - (p1.response_time || 0)
      });
    }
  }

  for (const [url, p1] of pages1Map.entries()) {
    if (!pages2Map.has(url)) {
      removedPages.push({ url, status: p1.http_status });
    }
  }

  // 4. Executive Summary
  const trajectory = scoreComparison.overall.delta > 2
    ? 'Positive Growth — Overall site SEO health has measurably improved.'
    : (scoreComparison.overall.delta < -2
        ? 'Regression Detected — SEO health declined; review newly introduced issues.'
        : 'Stable — SEO performance remained within steady parameters.');

  return {
    baseline: {
      id: norm1.crawl.auditId,
      url: norm1.crawl.targetUrl,
      crawledAt: norm1.crawl.crawledAt,
      pagesCount: norm1.crawl.pagesCrawled,
      overallScore: norm1.score.overall
    },
    comparison: {
      id: norm2.crawl.auditId,
      url: norm2.crawl.targetUrl,
      crawledAt: norm2.crawl.crawledAt,
      pagesCount: norm2.crawl.pagesCrawled,
      overallScore: norm2.score.overall
    },
    trajectory,
    scores: scoreComparison,
    issues: {
      resolvedCount: resolvedIssues.length,
      newCount: newIssues.length,
      persistingCount: persistingIssues.length,
      regressionCount: regressions.length,
      resolved: resolvedIssues.slice(0, 50),
      new: newIssues.slice(0, 50),
      regressions: regressions.slice(0, 50)
    },
    pages: {
      addedCount: addedPages.length,
      removedCount: removedPages.length,
      commonCount: commonPages.length,
      added: addedPages.slice(0, 50),
      removed: removedPages.slice(0, 50)
    }
  };
}

module.exports = { compareAudits };
