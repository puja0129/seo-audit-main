/**
 * Competitor SEO Audit & Comparative Benchmarking Service
 *
 * Compares target website audit against one or more competitor audits.
 * Generates an executive side-by-side benchmarking matrix across all 11
 * normalized SEO dimensions with automated gap analysis and actionable wins.
 */

const { getDB } = require('../database/init');
const { buildNormalizedAudit } = require('./auditModel');

/**
 * Compares a primary audit with a competitor audit.
 * @param {string} targetAuditId - Primary audit ID
 * @param {string} competitorAuditId - Competitor audit ID
 * @returns {Object} Comparative competitor matrix & gap analysis
 */
function compareWithCompetitor(targetAuditId, competitorAuditId) {
  const target = buildNormalizedAudit(targetAuditId);
  const competitor = buildNormalizedAudit(competitorAuditId);

  // 1. High-level metric comparisons
  const summary = {
    target: {
      id: target.crawl.auditId,
      url: target.crawl.targetUrl,
      domain: target.crawl.targetDomain,
      overallScore: target.score.overall,
      pagesCrawled: target.crawl.pagesCrawled,
      totalIssues: target.issues.totalCount || 0,
      criticalIssues: (target.issues.critical || target.issues.bySeverity?.critical || []).length,
      avgResponseTimeMs: target.performance.avgResponseTimeMs,
      avgWordCount: target.content.avgWordCount,
      schemaCoveragePercent: target.schema.coveragePercent
    },
    competitor: {
      id: competitor.crawl.auditId,
      url: competitor.crawl.targetUrl,
      domain: competitor.crawl.targetDomain,
      overallScore: competitor.score.overall,
      pagesCrawled: competitor.crawl.pagesCrawled,
      totalIssues: competitor.issues.totalCount || 0,
      criticalIssues: (competitor.issues.critical || competitor.issues.bySeverity?.critical || []).length,
      avgResponseTimeMs: competitor.performance.avgResponseTimeMs,
      avgWordCount: competitor.content.avgWordCount,
      schemaCoveragePercent: competitor.schema.coveragePercent
    },
    winner: target.score.overall >= competitor.score.overall ? 'target' : 'competitor',
    scoreDelta: target.score.overall - competitor.score.overall
  };

  // 2. 11-Category Matrix
  const matrix = [];
  const targetWins = [];
  const competitorWins = [];
  const ties = [];

  for (const [catKey, targetCat] of Object.entries(target.score.categories)) {
    const compCat = competitor.score.categories[catKey] || { score: 0, label: catKey };
    const diff = targetCat.score - compCat.score;

    let leader = 'tie';
    if (diff > 0) {
      leader = 'target';
      targetWins.push({
        category: targetCat.label || catKey,
        targetScore: targetCat.score,
        competitorScore: compCat.score,
        advantage: diff
      });
    } else if (diff < 0) {
      leader = 'competitor';
      competitorWins.push({
        category: targetCat.label || catKey,
        targetScore: targetCat.score,
        competitorScore: compCat.score,
        deficit: Math.abs(diff)
      });
    } else {
      ties.push(targetCat.label || catKey);
    }

    matrix.push({
      key: catKey,
      label: targetCat.label || catKey,
      weight: targetCat.weight,
      targetScore: targetCat.score,
      competitorScore: compCat.score,
      difference: diff,
      leader
    });
  }

  // 3. Strategic Actionable Insights
  const recommendations = [];

  if (target.content.avgWordCount < competitor.content.avgWordCount) {
    recommendations.push({
      priority: 'high',
      area: 'Content Depth',
      insight: `Competitor averages ${competitor.content.avgWordCount} words/page vs your ${target.content.avgWordCount} words/page.`,
      action: 'Expand thin pages with comprehensive topical coverage, FAQs, and multimedia to match competitor content volume.'
    });
  }

  if (target.performance.avgResponseTimeMs > competitor.performance.avgResponseTimeMs) {
    const diffMs = target.performance.avgResponseTimeMs - competitor.performance.avgResponseTimeMs;
    recommendations.push({
      priority: 'high',
      area: 'Page Speed',
      insight: `Competitor responds ${diffMs}ms faster (${competitor.performance.avgResponseTimeMs}ms vs your ${target.performance.avgResponseTimeMs}ms).`,
      action: 'Optimize TTFB through server caching, CDN deployment, and asset compression to avoid speed-based ranking loss.'
    });
  }

  if (target.schema.coveragePercent < competitor.schema.coveragePercent) {
    recommendations.push({
      priority: 'medium',
      area: 'Structured Data',
      insight: `Competitor has schema on ${competitor.schema.coveragePercent}% of pages vs your ${target.schema.coveragePercent}%.`,
      action: 'Implement JSON-LD Organization, BreadcrumbList, and Article schema to secure rich SERP features.'
    });
  }

  if (target.images.altCoveragePercent < competitor.images.altCoveragePercent) {
    recommendations.push({
      priority: 'medium',
      area: 'Image Optimization',
      insight: `Competitor has ${competitor.images.altCoveragePercent}% image alt coverage vs your ${target.images.altCoveragePercent}%.`,
      action: 'Add descriptive alt text to all missing images across priority landing pages.'
    });
  }

  return {
    summary,
    matrix,
    insights: {
      targetAdvantageCount: targetWins.length,
      competitorAdvantageCount: competitorWins.length,
      tieCount: ties.length,
      targetWins,
      competitorWins,
      recommendations
    }
  };
}

module.exports = { compareWithCompetitor };
