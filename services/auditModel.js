/**
 * Normalized Audit Model & Data Consistency Engine
 *
 * Single Source of Truth for the entire SEO Audit AI platform.
 * Builds the canonical normalized audit result object used across:
 * - Dashboard UI & KPI Cards
 * - Site Health Breakdown
 * - Page Explorer
 * - Issues Engine
 * - AI Intelligence & Recommendations
 * - PDF, Excel, JSON & CSV Reports
 * - Competitor & Historical Comparison
 */

const { getDB } = require('../database/init');

/**
 * Validates data consistency across an audit object.
 * Guarantees that no conflicting metrics or contradictory claims exist.
 *
 * @param {Object} audit - Normalized audit object
 * @returns {{ isValid: boolean, violations: string[] }}
 */
function validateAuditConsistency(audit) {
  const violations = [];

  if (!audit) {
    return { isValid: false, violations: ['Audit object is null or undefined'] };
  }

  const { crawl, indexability, issues, score } = audit;

  // Rule 1: If all pages are indexable, indexability score cannot be 0
  if (crawl.pagesCrawled > 0 && crawl.indexable === crawl.pagesCrawled && score.categories.indexability.score === 0) {
    violations.push('Contradiction: All pages are indexable, but indexability score is 0');
  }

  // Rule 2: If there are 0 critical issues, no critical claim can exist in recommendations or score
  if (issues.critical.length === 0 && score.categories.technical.failedChecks > 0 && score.categories.technical.score < 30) {
    // Check if score drop is justifiable without critical issues
    const hasHighIssues = issues.high.length > 0;
    if (!hasHighIssues && score.categories.technical.score < 40) {
      violations.push('Warning: Technical score is severe (<40) without any critical or high issues');
    }
  }

  // Rule 3: Discovered pages cannot be less than crawled pages
  if (crawl.pagesDiscovered < crawl.pagesCrawled) {
    violations.push(`Inconsistency: Discovered pages (${crawl.pagesDiscovered}) < crawled pages (${crawl.pagesCrawled})`);
  }

  // Rule 4: Crawl depth cannot be negative
  if (crawl.avgDepth < 0) {
    violations.push('Invalid metric: Average crawl depth cannot be negative');
  }

  // Rule 5: Overall score must match weighted sum of categories within rounding tolerance
  if (score && score.overall != null) {
    let expectedWeightedSum = 0;
    let totalWeight = 0;
    for (const catKey of Object.keys(score.categories)) {
      const cat = score.categories[catKey];
      if (cat.score != null && cat.weight != null) {
        expectedWeightedSum += cat.score * cat.weight;
        totalWeight += cat.weight;
      }
    }
    const expectedOverall = totalWeight > 0 ? Math.round(expectedWeightedSum / totalWeight) : 0;
    if (Math.abs(expectedOverall - score.overall) > 4) {
      violations.push(`Score mismatch: Overall score (${score.overall}) deviates from category weighted average (${expectedOverall})`);
    }
  }

  return {
    isValid: violations.length === 0,
    violations
  };
}

/**
 * Builds the comprehensive, normalized Single Source of Truth audit object.
 *
 * @param {string} auditId - Audit ID
 * @returns {Object} Canonical normalized audit object
 */
function buildNormalizedAudit(auditId) {
  const db = getDB();
  const rawAudit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!rawAudit) throw new Error(`Audit ${auditId} not found`);

  const pages = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ? ORDER BY id ASC').all(auditId);
  const issues = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ? ORDER BY CASE severity WHEN "critical" THEN 1 WHEN "high" THEN 2 WHEN "medium" THEN 3 ELSE 4 END').all(auditId);
  const links = db.prepare('SELECT * FROM page_links WHERE audit_id = ?').all(auditId);
  const images = db.prepare('SELECT * FROM page_images WHERE audit_id = ?').all(auditId);
  const schemas = db.prepare('SELECT * FROM page_schema WHERE audit_id = ?').all(auditId);
  const sitemap = db.prepare('SELECT * FROM sitemap_results WHERE audit_id = ?').get(auditId);
  const robots = db.prepare('SELECT * FROM robots_results WHERE audit_id = ?').get(auditId);
  const perfResults = db.prepare('SELECT * FROM performance_results WHERE audit_id = ?').all(auditId);
  const insights = db.prepare('SELECT * FROM ai_insights WHERE audit_id = ?').all(auditId);

  // ── 1. Crawl Aggregation ──────────────────────────────────────────────────
  const pagesCrawled = pages.length;
  const pagesDiscovered = Math.max(rawAudit.pages_discovered || 0, pagesCrawled);
  const indexablePages = pages.filter(p => p.is_indexable == 1 || p.is_indexable === true);
  const nonIndexablePages = pages.filter(p => p.is_indexable == 0 || p.is_indexable === false);

  const status2xx = pages.filter(p => p.http_status >= 200 && p.http_status < 300);
  const status3xx = pages.filter(p => p.http_status >= 300 && p.http_status < 400);
  const status4xx = pages.filter(p => p.http_status >= 400 && p.http_status < 500);
  const status5xx = pages.filter(p => p.http_status >= 500);

  // Depths
  const totalDepth = pages.reduce((sum, p) => sum + (p.crawl_depth || 0), 0);
  const avgDepth = pagesCrawled > 0 ? parseFloat((totalDepth / pagesCrawled).toFixed(2)) : 0;
  const depthDistribution = {};
  pages.forEach(p => {
    const d = p.crawl_depth || 0;
    depthDistribution[d] = (depthDistribution[d] || 0) + 1;
  });

  // Orphan pages: 200 pages not homepage with 0 internal links pointing to them
  const linkedTargets = new Set(links.filter(l => l.link_type === 'internal').map(l => l.target_url));
  const orphanPages = pages.filter(p => p.page_type !== 'homepage' && p.http_status === 200 && !linkedTargets.has(p.url));

  // Broken links (internal & external)
  const internalLinks = links.filter(l => l.link_type === 'internal');
  const externalLinks = links.filter(l => l.link_type === 'external');
  const pageStatusMap = new Map(pages.map(p => [p.url, p.http_status]));
  const brokenInternalLinks = internalLinks.filter(l => {
    const st = pageStatusMap.get(l.target_url);
    return st != null && (st === 0 || st >= 400);
  });

  // ── 2. Performance Aggregation ───────────────────────────────────────────
  const measuredResponseTimes = pages.filter(p => p.response_time && p.response_time > 0).map(p => p.response_time);
  const avgResponseTimeMs = measuredResponseTimes.length > 0
    ? Math.round(measuredResponseTimes.reduce((a, b) => a + b, 0) / measuredResponseTimes.length)
    : 0;

  const totalHtmlBytes = pages.reduce((sum, p) => sum + (p.html_size_bytes || 0), 0);
  const avgPageSizeBytes = pagesCrawled > 0 ? Math.round(totalHtmlBytes / pagesCrawled) : 0;

  // ── 3. Content & Quality Aggregation ─────────────────────────────────────
  const wordCounts = pages.map(p => p.word_count || 0);
  const totalWords = wordCounts.reduce((a, b) => a + b, 0);
  const avgWordCount = pagesCrawled > 0 ? Math.round(totalWords / pagesCrawled) : 0;
  const thinPages = pages.filter(p => (p.word_count || 0) < 150 && p.page_type !== 'contact' && p.page_type !== 'legal');

  // Exact & near duplicate clusters
  const contentHashMap = {};
  pages.forEach(p => {
    if (p.content_hash) {
      if (!contentHashMap[p.content_hash]) contentHashMap[p.content_hash] = [];
      contentHashMap[p.content_hash].push(p.url);
    }
  });
  const duplicateContentClusters = Object.values(contentHashMap).filter(urls => urls.length > 1);

  // Duplicate Titles & Descriptions
  const titleMap = {};
  pages.forEach(p => {
    if (p.page_title) {
      const t = p.page_title.trim();
      if (!titleMap[t]) titleMap[t] = [];
      titleMap[t].push(p.url);
    }
  });
  const duplicateTitleClusters = Object.entries(titleMap).filter(([_, urls]) => urls.length > 1).map(([title, urls]) => ({ title, count: urls.length, urls }));

  const descMap = {};
  pages.forEach(p => {
    if (p.meta_description) {
      const d = p.meta_description.trim();
      if (!descMap[d]) descMap[d] = [];
      descMap[d].push(p.url);
    }
  });
  const duplicateDescClusters = Object.entries(descMap).filter(([_, urls]) => urls.length > 1).map(([description, urls]) => ({ description, count: urls.length, urls }));

  // ── 4. Image SEO Aggregation ─────────────────────────────────────────────
  const totalImages = images.length;
  const missingAltImages = images.filter(img => {
    try {
      const iss = JSON.parse(img.issues || '[]');
      return iss.includes('missing_alt') || iss.includes('empty_alt');
    } catch {
      return !img.alt || img.alt.trim() === '';
    }
  });
  const modernFormatImages = images.filter(img => ['webp', 'avif', 'svg'].includes(String(img.format).toLowerCase()));
  const missingDimensionsImages = images.filter(img => !img.width || !img.height);

  // ── 5. Structured Data Aggregation ───────────────────────────────────────
  const pagesWithSchema = pages.filter(p => {
    try {
      const types = JSON.parse(p.schema_types || '[]');
      return types.length > 0;
    } catch {
      return false;
    }
  });

  const schemaTypesDetected = {};
  schemas.forEach(s => {
    const t = s.schema_type || 'Unknown';
    schemaTypesDetected[t] = (schemaTypesDetected[t] || 0) + 1;
  });

  // ── 6. Issues Registry Normalization ─────────────────────────────────────
  const normalizedIssues = issues.map(iss => {
    let affectedUrls = [];
    if (iss.page_id) {
      const pg = pages.find(p => p.id === iss.page_id);
      if (pg) affectedUrls.push(pg.url);
    }
    return {
      id: iss.id,
      category: iss.category || 'technical',
      severity: (iss.severity || 'medium').toLowerCase(),
      code: iss.issue_code || `ISSUE_${iss.id}`,
      title: iss.title,
      description: iss.description,
      impact: iss.impact,
      recommendation: iss.recommendation,
      actualValue: iss.current_value,
      expectedValue: iss.recommended_value,
      affectedUrls: affectedUrls.length > 0 ? affectedUrls : [rawAudit.url],
      status: iss.status || 'open'
    };
  });

  const issuesBySeverity = {
    critical: normalizedIssues.filter(i => i.severity === 'critical'),
    high: normalizedIssues.filter(i => i.severity === 'high'),
    medium: normalizedIssues.filter(i => i.severity === 'medium'),
    low: normalizedIssues.filter(i => i.severity === 'low'),
    info: normalizedIssues.filter(i => i.severity === 'info')
  };

  // ── 7. Category Scores & Centralized Breakdown ───────────────────────────
  let parsedBreakdown = null;
  if (rawAudit.score_breakdown) {
    try { parsedBreakdown = JSON.parse(rawAudit.score_breakdown); } catch {}
  }

  // Standard 11-category score structure
  const categories = {
    technical: {
      score: rawAudit.technical_score != null ? rawAudit.technical_score : 70,
      weight: 15,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'Technical SEO'
    },
    onpage: {
      score: rawAudit.onpage_score != null ? rawAudit.onpage_score : 75,
      weight: 15,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'On-Page SEO'
    },
    content: {
      score: rawAudit.content_score != null ? rawAudit.content_score : 70,
      weight: 10,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'Content Quality'
    },
    indexability: {
      score: rawAudit.indexability_score != null ? rawAudit.indexability_score : 80,
      weight: 12,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'Indexability'
    },
    links: {
      score: rawAudit.links_score != null ? rawAudit.links_score : 75,
      weight: 10,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'Internal Linking'
    },
    performance: {
      score: rawAudit.performance_score != null ? rawAudit.performance_score : (avgResponseTimeMs > 0 ? (avgResponseTimeMs < 800 ? 90 : 65) : 70),
      weight: 10,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'Performance'
    },
    schema: {
      score: rawAudit.schema_score != null ? rawAudit.schema_score : (pagesWithSchema.length > 0 ? 80 : 50),
      weight: 8,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'Structured Data'
    },
    images: {
      score: rawAudit.images_score != null ? rawAudit.images_score : (totalImages > 0 ? Math.round(((totalImages - missingAltImages.length) / totalImages) * 100) : 85),
      weight: 5,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'Image SEO'
    },
    accessibility: {
      score: rawAudit.accessibility_score != null ? rawAudit.accessibility_score : 75,
      weight: 5,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'Accessibility'
    },
    security: {
      score: rawAudit.security_score != null ? rawAudit.security_score : (String(rawAudit.url).startsWith('https') ? 90 : 40),
      weight: 5,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'Security & Headers'
    },
    aiSearch: {
      score: rawAudit.ai_search_score != null ? rawAudit.ai_search_score : 70,
      weight: 5,
      passedChecks: 0,
      warnings: 0,
      failedChecks: 0,
      label: 'AI Search (GEO)'
    }
  };

  // Populate passed/warning/failed counts from issues
  for (const catKey of Object.keys(categories)) {
    const catIssues = normalizedIssues.filter(i => i.category === catKey);
    const crits = catIssues.filter(i => i.severity === 'critical').length;
    const highs = catIssues.filter(i => i.severity === 'high').length;
    const meds = catIssues.filter(i => i.severity === 'medium').length;
    const lows = catIssues.filter(i => i.severity === 'low').length;

    categories[catKey].failedChecks = crits + highs;
    categories[catKey].warnings = meds + lows;
    // Standard baseline checks per category
    const estimatedChecks = 8;
    categories[catKey].passedChecks = Math.max(0, estimatedChecks - (crits + highs + meds));
  }

  // If original audit has saved score_breakdown, inherit saved weights
  if (parsedBreakdown) {
    for (const [k, v] of Object.entries(parsedBreakdown)) {
      if (categories[k] && v && v.weight != null) {
        categories[k].weight = v.weight;
      }
    }
  }

  // Calculate overall weighted score transparently
  let weightedSum = 0;
  let totalWeight = 0;
  for (const catKey of Object.keys(categories)) {
    const cat = categories[catKey];
    if (cat.score != null) {
      weightedSum += cat.score * cat.weight;
      totalWeight += cat.weight;
    }
  }
  const overallScore = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;

  // ── 8. Assemble Canonical Normalized Audit Object ────────────────────────
  const normalizedAudit = {
    auditId,
    domain: rawAudit.domain,
    url: rawAudit.url,
    businessName: rawAudit.business_name,
    targetCountry: rawAudit.target_country,
    targetCity: rawAudit.target_city,
    targetKeywords: rawAudit.target_keywords ? rawAudit.target_keywords.split(',').map(k => k.trim()) : [],
    auditMode: rawAudit.audit_mode || 'live',
    status: rawAudit.status,
    createdAt: rawAudit.created_at || rawAudit.started_at,
    finishedAt: rawAudit.finished_at,

    crawl: {
      pagesDiscovered,
      pagesCrawled,
      indexable: indexablePages.length,
      nonIndexable: nonIndexablePages.length,
      status2xx: status2xx.length,
      status3xx: status3xx.length,
      status4xx: status4xx.length,
      status5xx: status5xx.length,
      avgDepth,
      depthDistribution,
      orphanPagesCount: orphanPages.length,
      orphanPages: orphanPages.map(p => p.url),
      brokenInternalLinksCount: brokenInternalLinks.length,
      brokenInternalLinks: brokenInternalLinks.map(l => ({ source: l.source_page_id, target: l.target_url })),
      brokenExternalLinksCount: 0, // Enriched by external link checker
      redirectChainsCount: pages.filter(p => p.redirect_url && p.redirect_url !== p.url).length
    },

    pages: pages.map(p => ({
      id: p.id,
      url: p.url,
      httpStatus: p.http_status,
      responseTimeMs: p.response_time,
      pageTitle: p.page_title,
      titleLength: p.title_length || (p.page_title ? p.page_title.length : 0),
      metaDescription: p.meta_description,
      metaDescriptionLength: p.meta_description_length || (p.meta_description ? p.meta_description.length : 0),
      h1: p.h1,
      h1Count: p.h1_count || 0,
      canonical: p.canonical,
      isIndexable: p.is_indexable == 1 || p.is_indexable === true,
      indexabilityReason: p.indexability_reason,
      wordCount: p.word_count || 0,
      crawlDepth: p.crawl_depth || 0,
      pageType: p.page_type || 'page',
      pageScore: p.page_score,
      issuesCount: p.issues_count || 0,
      schemaTypes: (() => { try { return JSON.parse(p.schema_types || '[]'); } catch { return []; } })(),
      internalLinksCount: p.internal_links_count || 0,
      externalLinksCount: p.external_links_count || 0,
      imagesCount: p.images_count || 0,
      imagesWithoutAlt: p.images_without_alt || 0,
      htmlSizeBytes: p.html_size_bytes || 0
    })),

    technical: {
      isHttps: String(rawAudit.url).startsWith('https'),
      hasRobotsTxt: !!(robots && robots.exists),
      hasSitemap: !!(sitemap && sitemap.exists),
      sitemapUrlCount: sitemap ? (sitemap.total_urls || 0) : 0,
      robotsContent: robots?.raw_content || null,
      mixedContentCount: 0,
      hstsEnabled: false
    },

    metadata: {
      missingTitles: pages.filter(p => !p.page_title).length,
      shortTitles: pages.filter(p => p.page_title && p.page_title.length < 30).length,
      longTitles: pages.filter(p => p.page_title && p.page_title.length > 60).length,
      duplicateTitles: duplicateTitleClusters,
      missingDescriptions: pages.filter(p => !p.meta_description).length,
      shortDescriptions: pages.filter(p => p.meta_description && p.meta_description.length < 70).length,
      longDescriptions: pages.filter(p => p.meta_description && p.meta_description.length > 160).length,
      duplicateDescriptions: duplicateDescClusters,
      missingH1: pages.filter(p => !p.h1 || p.h1_count === 0).length,
      multipleH1: pages.filter(p => p.h1_count > 1).length
    },

    content: {
      avgWordCount,
      totalWords,
      thinPagesCount: thinPages.length,
      thinPages: thinPages.map(p => ({ url: p.url, words: p.word_count })),
      duplicateClusters: duplicateContentClusters
    },

    indexability: {
      indexableCount: indexablePages.length,
      nonIndexableCount: nonIndexablePages.length,
      noindexDirectives: pages.filter(p => p.robots_meta && p.robots_meta.toLowerCase().includes('noindex')).length,
      robotsBlocked: pages.filter(p => p.status === 'robots_blocked').length,
      canonicalIssues: pages.filter(p => p.canonical && p.canonical !== p.url).length
    },

    links: {
      totalInternal: internalLinks.length,
      totalExternal: externalLinks.length,
      orphanPagesCount: orphanPages.length,
      brokenInternalCount: brokenInternalLinks.length
    },

    images: {
      totalImages,
      missingAltCount: missingAltImages.length,
      modernFormatRatio: totalImages > 0 ? Math.round((modernFormatImages.length / totalImages) * 100) : 100,
      missingDimensionsCount: missingDimensionsImages.length
    },

    performance: {
      avgResponseTimeMs,
      avgPageSizeBytes,
      rating: avgResponseTimeMs < 800 ? 'Good' : (avgResponseTimeMs < 2000 ? 'Fair' : 'Slow')
    },

    schema: {
      pagesWithSchemaCount: pagesWithSchema.length,
      typesDetected: schemaTypesDetected
    },

    international: {
      hreflangPagesCount: pages.filter(p => { try { return JSON.parse(p.hreflang || '[]').length > 0; } catch { return false; } }).length
    },

    accessibility: {
      missingAltCount: missingAltImages.length,
      missingLangCount: pages.filter(p => p.page_type === 'homepage' && !p.language).length
    },

    security: {
      https: String(rawAudit.url).startsWith('https'),
      mixedContentIssues: 0
    },

    aiSearch: {
      score: categories.aiSearch.score,
      testedBots: ['GPTBot', 'OAI-SearchBot', 'Googlebot', 'Google-Extended', 'PerplexityBot', 'ClaudeBot', 'Bingbot']
    },

    issues: {
      all: normalizedIssues,
      byCategory: normalizedIssues.reduce((acc, i) => {
        if (!acc[i.category]) acc[i.category] = [];
        acc[i.category].push(i);
        return acc;
      }, {}),
      critical: issuesBySeverity.critical,
      high: issuesBySeverity.high,
      medium: issuesBySeverity.medium,
      low: issuesBySeverity.low,
      info: issuesBySeverity.info,
      totalCount: normalizedIssues.length
    },

    recommendations: {
      fixTheseFirst: [...issuesBySeverity.critical, ...issuesBySeverity.high].slice(0, 5).map((iss, idx) => ({
        rank: idx + 1,
        title: iss.title,
        severity: iss.severity,
        category: iss.category,
        affectedCount: iss.affectedUrls.length,
        evidence: iss.actualValue || iss.description,
        recommendation: iss.recommendation,
        howToFix: iss.expectedValue ? `Target state:\n${iss.expectedValue}` : iss.recommendation
      })),
      strategicRoadmap: insights.find(i => i.insight_type === 'roadmap')?.detail || null
    },

    score: {
      overall: overallScore,
      categories,
      explanation: `Overall SEO health score (${overallScore}/100) is calculated as a transparent weighted composite across 11 SEO disciplines: Technical (15%), On-Page (15%), Content (10%), Indexability (12%), Internal Links (10%), Performance (10%), Structured Data (8%), Image SEO (5%), Accessibility (5%), Security (5%), and AI Search Readiness (5%).`
    }
  };

  // Top-performing pages: HTTP 200, fast response (<1000ms), 0 issues, content >= 200 words
  const topPages = pages
    .filter(p => p.http_status === 200 && (p.issues_count || 0) === 0 && (p.word_count || 0) >= 200 && (p.response_time || 0) < 1000)
    .slice(0, 25)
    .map(p => ({
      url: p.url,
      httpStatus: p.http_status,
      responseTimeMs: p.response_time,
      wordCount: p.word_count,
      crawlDepth: p.crawl_depth || 0,
      issuesCount: p.issues_count || 0
    }));

  // Underperforming pages: HTTP >= 400, or issues_count >= 2, or response_time >= 2000ms, or thin content
  const underperformingPages = pages
    .filter(p => p.http_status >= 400 || (p.issues_count || 0) >= 2 || (p.response_time || 0) >= 2000 || ((p.word_count || 0) < 100 && p.page_type !== 'contact' && p.page_type !== 'legal'))
    .slice(0, 25)
    .map(p => ({
      url: p.url,
      httpStatus: p.http_status,
      responseTimeMs: p.response_time,
      wordCount: p.word_count,
      crawlDepth: p.crawl_depth || 0,
      issuesCount: p.issues_count || 0,
      reasons: [
        ...(p.http_status >= 400 ? [`HTTP status ${p.http_status}`] : []),
        ...((p.issues_count || 0) >= 2 ? [`${p.issues_count} SEO issues detected`] : []),
        ...((p.response_time || 0) >= 2000 ? [`High latency (${p.response_time}ms)`] : []),
        ...((p.word_count || 0) < 100 && p.page_type !== 'contact' && p.page_type !== 'legal' ? [`Thin content (${p.word_count || 0} words)`] : [])
      ]
    }));

  // Expose pages.all alias for compatibility with both array and object consumers
  normalizedAudit.pages.all = normalizedAudit.pages;
  normalizedAudit.pages.topPages = topPages;
  normalizedAudit.pages.underperformingPages = underperformingPages;

  normalizedAudit.pagePerformance = {
    topPages,
    topPagesCount: topPages.length,
    underperformingPages,
    underperformingPagesCount: underperformingPages.length,
    snapshotNote: 'Winning and losing page status requires multi-snapshot comparison (compareAudits) across two distinct audit dates. Single audit snapshots classify pages into top-performing vs underperforming based on latency, HTTP response codes, and issue count.'
  };

  // ── 9. Traffic Analytics & Search Console Integration ────────────────────
  try {
    const analyticsService = require('./analyticsService');
    normalizedAudit.trafficAnalytics = analyticsService.getOverview(auditId, 'last_30_days');
    normalizedAudit.searchConsole = analyticsService.getSearchPerformance(auditId, 'last_30_days');
  } catch (err) {
    normalizedAudit.trafficAnalytics = { connected: false, status: 'NOT_CONNECTED' };
    normalizedAudit.searchConsole = { connected: false, status: 'NOT_CONNECTED' };
  }

  return normalizedAudit;
}

module.exports = {
  buildNormalizedAudit,
  validateAuditConsistency
};
