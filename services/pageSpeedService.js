/**
 * PageSpeed Insights Service — Core Web Vitals & Performance
 *
 * Integrates with Google PageSpeed Insights API to collect:
 * LCP, INP, CLS, FCP, TTFB, performance score, resource weights,
 * render-blocking resources, and actionable opportunities.
 *
 * DESIGN RULES:
 * - Never fails the main SEO audit if PageSpeed fails/times out
 * - Only runs on configured pages (QUICK / STANDARD / DEEP modes)
 * - Never fabricates CWV scores — marks data as "UNAVAILABLE" if API is missing
 * - Uses existing performance_results table (extended)
 * - API key read from existing api_providers / settings system
 */

'use strict';

const axios   = require('axios');
const { getDB } = require('../database/init');

// ─── PSI API Endpoint ─────────────────────────────────────────────────────────
const PSI_API = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';

// ─── Get PageSpeed API Key ─────────────────────────────────────────────────────

function getPageSpeedKey() {
  const db = getDB();
  const provider = db.prepare("SELECT api_key, is_enabled FROM api_providers WHERE name = 'pagespeed'").get();
  if (!provider || !provider.is_enabled) return null;
  const envKey = process.env.PAGESPEED_API_KEY || process.env.GOOGLE_API_KEY || '';
  return envKey || provider.api_key || null;
}

// ─── Fetch PSI Data for One URL ────────────────────────────────────────────────

async function fetchPageSpeedData(url, strategy = 'mobile', apiKey = null, timeoutMs = 30000) {
  const params = { url, strategy, key: apiKey || undefined };
  const queryStr = Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');

  const response = await axios.get(`${PSI_API}?${queryStr}`, {
    timeout: timeoutMs,
    headers: { 'User-Agent': 'SEOAuditBot/2.0' }
  });

  const data   = response.data;
  const cats   = data.lighthouseResult?.categories || {};
  const audits = data.lighthouseResult?.audits || {};
  const cwv    = data.loadingExperience?.metrics || {};
  const origin = data.originLoadingExperience?.metrics || {};

  // ── Core Web Vitals (field data from CrUX) ──────────────────────────────────
  const getMetric = (key, source = cwv) => {
    const m = source[key];
    if (!m) return null;
    return {
      value: m.percentile || m.median || null,
      category: m.category || null, // FAST / AVERAGE / SLOW
      data_source: 'CrUX'
    };
  };

  // ── Lighthouse scores ────────────────────────────────────────────────────────
  const perfScore = cats.performance?.score != null
    ? Math.round(cats.performance.score * 100) : null;
  const accessScore = cats.accessibility?.score != null
    ? Math.round(cats.accessibility.score * 100) : null;
  const bestPracticesScore = cats['best-practices']?.score != null
    ? Math.round(cats['best-practices'].score * 100) : null;

  // ── Lab metrics (Lighthouse) ──────────────────────────────────────────────────
  const getLabMetric = (key) => {
    const a = audits[key];
    if (!a) return null;
    return { value: a.numericValue, displayValue: a.displayValue, score: a.score };
  };

  // ── Resources & Opportunities ─────────────────────────────────────────────────
  const opportunities = [];
  const opportunityKeys = [
    'render-blocking-resources', 'unused-css-rules', 'unused-javascript',
    'uses-optimized-images', 'uses-webp-images', 'uses-text-compression',
    'uses-long-cache-ttl', 'eliminate-render-blocking-resources',
    'efficient-animated-content', 'uses-responsive-images'
  ];

  for (const key of opportunityKeys) {
    const a = audits[key];
    if (a && a.score != null && a.score < 0.9 && a.details?.items?.length > 0) {
      opportunities.push({
        id: key,
        title: a.title,
        description: a.description,
        score: a.score,
        displayValue: a.displayValue,
        impact: a.score < 0.5 ? 'high' : 'medium'
      });
    }
  }

  // ── Page weight breakdown ─────────────────────────────────────────────────────
  const networkItems = audits['network-requests']?.details?.items || [];
  let totalSizeKb = 0, jsKb = 0, cssKb = 0, imageKb = 0, fontKb = 0;
  for (const item of networkItems) {
    const size = (item.transferSize || 0) / 1024;
    totalSizeKb += size;
    const url2 = (item.url || '').split('?')[0];
    if (/\.(js)(\b|$)/.test(url2))              jsKb    += size;
    if (/\.(css)(\b|$)/.test(url2))             cssKb   += size;
    if (/\.(png|jpg|jpeg|webp|gif|svg|ico)/.test(url2)) imageKb += size;
    if (/\.(woff2?|ttf|eot|otf)/.test(url2))   fontKb  += size;
  }

  const renderBlockingCount = (audits['render-blocking-resources']?.details?.items || []).length;

  return {
    strategy,
    performanceScore:       perfScore,
    accessibilityScore:     accessScore,
    bestPracticesScore,
    // Field Data (CrUX — real user measurements)
    lcp:  getMetric('LARGEST_CONTENTFUL_PAINT_MS'),
    // INP (Interaction to Next Paint) — Google Core Web Vital since March 2024
    inp:  getMetric('INTERACTION_TO_NEXT_PAINT'),
    cls:  getMetric('CUMULATIVE_LAYOUT_SHIFT_SCORE'),
    fcp:  getMetric('FIRST_CONTENTFUL_PAINT_MS'),
    // FID kept for backward compatibility (deprecated by Google, replaced by INP)
    fid:  getMetric('FIRST_INPUT_DELAY_MS'),
    // Lab Data (Lighthouse)
    lcpLab: getLabMetric('largest-contentful-paint'),
    clsLab: getLabMetric('cumulative-layout-shift'),
    fcpLab: getLabMetric('first-contentful-paint'),
    ttfb:  getLabMetric('server-response-time'),
    tbt:   getLabMetric('total-blocking-time'),
    si:    getLabMetric('speed-index'),
    // Resources
    totalSizeKb:         Math.round(totalSizeKb),
    jsSizeKb:            Math.round(jsKb),
    cssSizeKb:           Math.round(cssKb),
    imageSizeKb:         Math.round(imageKb),
    fontSizeKb:          Math.round(fontKb),
    requestCount:        networkItems.length,
    renderBlockingCount,
    // Opportunities
    opportunities:       opportunities.slice(0, 10),
    // Origin-level CWV (all users on domain)
    originLcp: getMetric('LARGEST_CONTENTFUL_PAINT_MS', origin),
    originInp: getMetric('INTERACTION_TO_NEXT_PAINT', origin),
    originCls: getMetric('CUMULATIVE_LAYOUT_SHIFT_SCORE', origin),
    originFcp: getMetric('FIRST_CONTENTFUL_PAINT_MS', origin)
  };
}

// ─── Run PageSpeed for an Audit ───────────────────────────────────────────────

async function runPageSpeedAnalysis(auditId) {
  const db = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { status: 'error', reason: 'Audit not found' };

  const apiKey = getPageSpeedKey();
  if (!apiKey) {
    return {
      status: 'unavailable',
      reason: 'PageSpeed API key not configured. Add key in Settings → Providers → Google PageSpeed Insights.',
      data: null
    };
  }

  // Determine which pages to test based on mode
  const settings = Object.fromEntries(
    db.prepare("SELECT key, value FROM settings WHERE key IN ('pagespeed_mode')").all().map(r => [r.key, r.value])
  );
  const mode = settings.pagespeed_mode || 'quick';

  let pageUrls = [];

  if (mode === 'quick') {
    // Homepage only + pages with worst response times
    const homepage = db.prepare("SELECT url FROM audit_pages WHERE audit_id = ? AND page_type = 'homepage' AND http_status = 200 LIMIT 1").get(auditId);
    if (homepage) pageUrls.push(homepage.url);
    if (pageUrls.length === 0) {
      const first = db.prepare('SELECT url FROM audit_pages WHERE audit_id = ? AND http_status = 200 ORDER BY id ASC LIMIT 1').get(auditId);
      if (first) pageUrls.push(first.url);
    }
  } else if (mode === 'standard') {
    // Homepage + top 3 most-linked pages
    const pages = db.prepare(`SELECT ap.url FROM audit_pages ap
      LEFT JOIN (SELECT target_url, COUNT(*) as link_count FROM page_links WHERE audit_id = ? GROUP BY target_url) lc ON lc.target_url = ap.url
      WHERE ap.audit_id = ? AND ap.http_status = 200
      ORDER BY COALESCE(lc.link_count, 0) DESC LIMIT 5`).all(auditId, auditId);
    pageUrls = pages.map(p => p.url).slice(0, 5);
  } else if (mode === 'deep') {
    // All 200 pages (up to 20 to avoid abuse)
    const pages = db.prepare('SELECT url FROM audit_pages WHERE audit_id = ? AND http_status = 200 ORDER BY id ASC LIMIT 20').all(auditId);
    pageUrls = pages.map(p => p.url);
  }

  if (pageUrls.length === 0) {
    return { status: 'skipped', reason: 'No eligible pages found for PageSpeed analysis' };
  }

  const results = [];
  let errorCount = 0;

  for (const url of pageUrls) {
    try {
      db.prepare('UPDATE audits SET current_activity = ? WHERE id = ?')
        .run(`PageSpeed: analyzing ${url}`, auditId);

      const [mobileData, desktopData] = await Promise.all([
        fetchPageSpeedData(url, 'mobile', apiKey, 25000).catch(e => ({ error: e.message })),
        fetchPageSpeedData(url, 'desktop', apiKey, 25000).catch(e => ({ error: e.message }))
      ]);

      const result = {
        audit_id: auditId,
        page_url: url,
        strategy: 'both',
        mobile: mobileData.error ? null : mobileData,
        desktop: desktopData.error ? null : desktopData,
        error: mobileData.error || desktopData.error || null,
        tested_at: new Date().toISOString()
      };
      results.push(result);

      // Store in performance_results table (extended)
      try {
        db.prepare(`INSERT OR REPLACE INTO performance_results
          (audit_id, page_url, mobile_score, desktop_score, lcp_mobile, cls_mobile, fcp_mobile,
           lcp_desktop, cls_desktop, fcp_desktop, total_size_kb, request_count,
           render_blocking_count, opportunities, raw_data, tested_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
          auditId, url,
          mobileData.performanceScore  ?? null,
          desktopData.performanceScore ?? null,
          mobileData.lcp?.value        ?? mobileData.lcpLab?.value ?? null,
          mobileData.cls?.value        ?? mobileData.clsLab?.value ?? null,
          mobileData.fcp?.value        ?? mobileData.fcpLab?.value ?? null,
          desktopData.lcp?.value       ?? desktopData.lcpLab?.value ?? null,
          desktopData.cls?.value       ?? desktopData.clsLab?.value ?? null,
          desktopData.fcp?.value       ?? desktopData.fcpLab?.value ?? null,
          mobileData.totalSizeKb       ?? null,
          mobileData.requestCount      ?? null,
          mobileData.renderBlockingCount ?? null,
          JSON.stringify(mobileData.opportunities || []),
          JSON.stringify(result),
          new Date().toISOString()
        );
      } catch (dbErr) {
        // Table may not have all columns in legacy schema — store what we can
        try {
          db.prepare(`INSERT OR REPLACE INTO performance_results (audit_id, page_url, raw_data, tested_at)
            VALUES (?, ?, ?, ?)`).run(
            auditId, url, JSON.stringify(result), new Date().toISOString()
          );
        } catch {}
      }

      // Generate SEO issues from CWV failures
      generateCWVIssues(db, auditId, url, mobileData);

    } catch (err) {
      errorCount++;
      console.warn(`PageSpeed error for ${url}:`, err.message);
    }

    // Respectful delay between API calls
    await new Promise(r => setTimeout(r, 500));
  }

  return {
    status: errorCount === pageUrls.length ? 'failed' : 'completed',
    pagesAnalyzed: results.length - errorCount,
    pagesErrored: errorCount,
    results
  };
}

// ─── Generate SEO Issues from CWV Results ─────────────────────────────────────

function generateCWVIssues(db, auditId, url, data) {
  if (!data || data.error) return;

  const page = db.prepare('SELECT id FROM audit_pages WHERE audit_id = ? AND url = ?').get(auditId, url);
  const pageId = page ? page.id : null;

  function insertPerfIssue(code, title, description, severity, current, recommended) {
    try {
      db.prepare(`INSERT INTO seo_issues
        (audit_id, page_id, category, issue_code, title, description, severity,
         impact, recommendation, current_value, recommended_value, status)
        VALUES (?, ?, 'performance', ?, ?, ?, ?, ?, ?, ?, ?, 'open')`).run(
        auditId, pageId, code, title, description, severity,
        'Affects Core Web Vitals score, which is a confirmed Google ranking factor.',
        'Fix this performance issue to improve CWV scores and search visibility.',
        current, recommended
      );
    } catch {}
  }

  // LCP Check (Lab data)
  const lcpMs = data.lcpLab?.value || data.lcp?.value;
  if (lcpMs != null) {
    if (lcpMs > 4000) {
      insertPerfIssue('POOR_LCP', `Poor LCP: ${Math.round(lcpMs)}ms (target: <2500ms)`,
        `Largest Contentful Paint is ${Math.round(lcpMs)}ms on mobile. This is classified as POOR (>4000ms).`,
        'high', `${Math.round(lcpMs)}ms`, '<2500ms');
    } else if (lcpMs > 2500) {
      insertPerfIssue('NEEDS_IMPROVEMENT_LCP', `LCP needs improvement: ${Math.round(lcpMs)}ms`,
        `Largest Contentful Paint is ${Math.round(lcpMs)}ms. Target is under 2500ms.`,
        'medium', `${Math.round(lcpMs)}ms`, '<2500ms');
    }
  }

  // CLS Check
  const clsVal = data.clsLab?.value ?? data.cls?.value;
  if (clsVal != null && clsVal > 0.1) {
    insertPerfIssue(clsVal > 0.25 ? 'POOR_CLS' : 'NEEDS_IMPROVEMENT_CLS',
      `CLS ${clsVal > 0.25 ? 'poor' : 'needs improvement'}: ${clsVal.toFixed(3)} (target: <0.1)`,
      `Cumulative Layout Shift is ${clsVal.toFixed(3)}. Causes content to jump during page load.`,
      clsVal > 0.25 ? 'high' : 'medium', clsVal.toFixed(3), '<0.1');
  }

  // Performance score
  if (data.performanceScore != null && data.performanceScore < 50) {
    insertPerfIssue('POOR_PERFORMANCE_SCORE',
      `Low PageSpeed performance score: ${data.performanceScore}/100`,
      `Mobile performance score of ${data.performanceScore} indicates significant load time and resource optimization issues.`,
      'high', `${data.performanceScore}/100`, '>90/100');
  }

  // Render-blocking resources
  if (data.renderBlockingCount > 0) {
    insertPerfIssue('RENDER_BLOCKING_RESOURCES',
      `${data.renderBlockingCount} render-blocking resource(s) detected`,
      `CSS or JavaScript files are blocking initial page render, delaying FCP and LCP.`,
      'medium', `${data.renderBlockingCount} blocking resources`, '0 render-blocking resources');
  }
}

// ─── Get PageSpeed Summary for Audit ──────────────────────────────────────────

function getPageSpeedSummary(auditId) {
  const db = getDB();
  try {
    const results = db.prepare('SELECT * FROM performance_results WHERE audit_id = ? ORDER BY id ASC').all(auditId);
    if (!results || results.length === 0) return { available: false, reason: 'No PageSpeed data collected' };

    const parsed = results.map(r => {
      try { return { ...r, raw_data: JSON.parse(r.raw_data || '{}') }; } catch { return r; }
    });

    const avgMobile  = results.filter(r => r.mobile_score  != null).map(r => r.mobile_score);
    const avgDesktop = results.filter(r => r.desktop_score != null).map(r => r.desktop_score);

    return {
      available: true,
      pagesAnalyzed: results.length,
      avgMobileScore:  avgMobile.length  ? Math.round(avgMobile.reduce((a, b) => a + b) / avgMobile.length)   : null,
      avgDesktopScore: avgDesktop.length ? Math.round(avgDesktop.reduce((a, b) => a + b) / avgDesktop.length)  : null,
      pages: parsed
    };
  } catch {
    return { available: false, reason: 'Could not load PageSpeed data' };
  }
}

// ─── Google Search Console URL Inspection API ────────────────────────────────

const GSC_INSPECT_API = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';

function getGoogleSearchConsoleKey() {
  const db = getDB();
  const provider = db.prepare("SELECT api_key, is_enabled FROM api_providers WHERE name IN ('google_search_console', 'gsc')").get();
  const envKey = process.env.GSC_API_KEY || process.env.GOOGLE_SEARCH_CONSOLE_API_KEY || '';
  if (envKey) return envKey;
  if (provider && provider.is_enabled && provider.api_key) return provider.api_key;
  return null;
}

/**
 * Inspects a URL via Google Search Console URL Inspection API.
 * Never fabricates mock data. Returns UNAVAILABLE if credentials are unset.
 *
 * @param {string} inspectionUrl - Target URL to inspect
 * @param {string} siteUrl - GSC Property URL
 * @returns {Promise<Object>} Inspection result or structured UNAVAILABLE response
 */
async function inspectGoogleIndexStatus(inspectionUrl, siteUrl = null) {
  const apiKey = getGoogleSearchConsoleKey();
  if (!apiKey) {
    return {
      url: inspectionUrl,
      status: 'UNAVAILABLE',
      configured: false,
      reason: 'Google Search Console URL Inspection API credentials not configured in Settings → Providers or process.env (GSC_API_KEY).',
      dataSource: 'Google Search Console URL Inspection API',
      dataSourceLabel: 'UNAVAILABLE - CREDENTIALS NOT CONFIGURED',
      inspectionResult: null
    };
  }

  const effectiveSiteUrl = siteUrl || inspectionUrl;
  try {
    const resp = await axios.post(
      `${GSC_INSPECT_API}?key=${encodeURIComponent(apiKey)}`,
      {
        inspectionUrl,
        siteUrl: effectiveSiteUrl
      },
      {
        timeout: 15000,
        headers: { 'Content-Type': 'application/json' }
      }
    );

    const result = resp.data?.inspectionResult || {};
    const indexStatusResult = result.indexStatusResult || {};

    return {
      url: inspectionUrl,
      status: 'COMPLETED',
      configured: true,
      verdict: indexStatusResult.verdict || 'VERDICT_UNSPECIFIED',
      coverageState: indexStatusResult.coverageState || null,
      indexingState: indexStatusResult.indexingState || null,
      lastCrawlTime: indexStatusResult.lastCrawlTime || null,
      pageFetchState: indexStatusResult.pageFetchState || null,
      robotsTxtState: indexStatusResult.robotsTxtState || null,
      raw: result,
      dataSource: 'Google Search Console URL Inspection API',
      dataSourceLabel: 'FACT'
    };
  } catch (err) {
    return {
      url: inspectionUrl,
      status: 'ERROR',
      configured: true,
      error: err.response?.data?.error?.message || err.message,
      statusCode: err.response?.status || null,
      dataSource: 'Google Search Console URL Inspection API',
      dataSourceLabel: 'ERROR'
    };
  }
}

module.exports = {
  runPageSpeedAnalysis,
  getPageSpeedSummary,
  getPageSpeedKey,
  inspectGoogleIndexStatus,
  getGoogleSearchConsoleKey
};
