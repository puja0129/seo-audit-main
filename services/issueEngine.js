/**
 * Enterprise SEO Issue Detection Engine
 *
 * Runs after crawl completes. Inspects all crawled pages and generates
 * standardized, evidence-backed SEO issues.
 * ZERO hardcoded or generic placeholder recommendations.
 *
 * 11 Standard Categories:
 *   technical, onpage, content, indexability, links, performance,
 *   schema, images, accessibility, security, ai_search
 */

const { getDB } = require('../database/init');
const { URL } = require('url');

function createIssue(db, auditId, pageId, data) {
  try {
    if (!db._insertIssueStmt) {
      db._insertIssueStmt = db.prepare(`INSERT INTO seo_issues
        (audit_id, page_id, category, issue_code, title, description, severity, impact, recommendation, current_value, recommended_value, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`);
    }
    db._insertIssueStmt.run(
      auditId, pageId || null,
      data.category || 'technical',
      data.code || 'SEO_ISSUE',
      data.title || 'SEO Issue',
      data.description || '',
      data.severity || 'medium',
      data.impact || '',
      data.recommendation || '',
      data.current || data.current_value || null,
      data.recommended || data.recommended_value || null
    );
  } catch (e) {
    console.warn('Issue insert error:', e.message);
  }
}

/**
 * Calculates Jaccard word similarity between two text snippets (0.0 to 1.0)
 */
function calculateWordSimilarity(textA, textB) {
  if (!textA || !textB) return 0;
  const wordsA = new Set(textA.toLowerCase().split(/\W+/).filter(w => w.length > 3));
  const wordsB = new Set(textB.toLowerCase().split(/\W+/).filter(w => w.length > 3));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  let intersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) intersection++;
  }
  const union = new Set([...wordsA, ...wordsB]).size;
  return union > 0 ? intersection / union : 0;
}

async function runIssueEngine(auditId) {
  const db = getDB();
  const runBatch = db.transaction(() => {
    _runIssueEngineInternal(db, auditId);
  });
  runBatch();
}

function _runIssueEngineInternal(db, auditId) {
  // Snapshot existing non-open manual statuses (e.g. 'resolved', 'ignored') to preserve user triage
  const preservedStatuses = new Map();
  try {
    const prior = db.prepare('SELECT issue_code, page_id, status FROM seo_issues WHERE audit_id = ?').all(auditId);
    for (const p of prior) {
      if (p.status && p.status !== 'open') {
        const key = `${p.issue_code || ''}::${p.page_id || ''}`;
        preservedStatuses.set(key, p.status);
      }
    }
  } catch {}

  db.prepare('DELETE FROM seo_issues WHERE audit_id = ?').run(auditId);

  const pages = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ?').all(auditId);
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) return;

  const isLocalAudit = audit.audit_mode === 'local' ||
    /^(localhost|127\.0\.0\.1|::1|192\.168\.|10\.|0\.0\.0\.0)/i.test(audit.domain || '');

  // Tracking maps for duplicate detection & cannibalization
  const titlesMap = new Map();
  const descsMap = new Map();
  const h1sMap = new Map();
  const hashesMap = new Map();
  const urlDomains = new Set();

  for (const page of pages) {
    const pid = page.id;
    const url = page.url;

    // Track domain
    try {
      urlDomains.add(new URL(url).hostname);
    } catch {}

    // ── 1. HTTP Status & Crawl Diagnostic Classification ─────────────────────

    // 1.A Robots.txt Disallowed (crawler respected robots.txt)
    if (page.status === 'robots_blocked' || page.indexability_reason === 'Blocked by robots.txt' || page.indexability_reason === 'Disallowed by robots.txt') {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'ROBOTS_TXT_DISALLOWED',
        title: 'Page disallowed by robots.txt',
        description: `Page crawl omitted in compliance with robots.txt directive: ${url}`,
        severity: 'info',
        impact: 'Search engine crawlers respecting robots.txt will skip crawling this page. If this page is intended for indexing, update robots.txt rules.',
        recommendation: 'Verify if this page is meant to be hidden from search engines. If public and important, adjust robots.txt Disallow directives.',
        current: 'Disallowed by robots.txt',
        recommended: 'Allow in robots.txt if indexing is intended'
      });
      continue;
    }

    // 1.B Pages not attempted or discovered but not crawled (budget/queue cap reached)
    if (page.status === 'pending' || page.status === 'queued' || page.status === 'discovered') {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'PAGE_NOT_ATTEMPTED',
        title: 'Discovered URL not crawled',
        description: `URL was discovered in link graph but was not crawled before the crawl budget limit or stopping point: ${url}`,
        severity: 'info',
        impact: 'Crawl diagnostic: this page was not analyzed during this audit run.',
        recommendation: 'Increase max crawl pages if comprehensive site-wide coverage is required.',
        current: 'Not crawled (queue limit reached)',
        recommended: 'Crawl with higher page quota'
      });
      continue;
    }

    // 1.C Access Denied / Access Controls / Bot Challenge (401, 403, 429)
    if (page.http_status === 403 || page.http_status === 401) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: `ACCESS_DENIED_HTTP_${page.http_status}`,
        title: `Access restricted (HTTP ${page.http_status})`,
        description: `Server returned HTTP ${page.http_status} on: ${url}. Access was denied by authorization rules or bot/firewall policy.`,
        severity: 'high',
        impact: 'Search crawlers and users without credentials cannot access this page. May lead to de-indexing.',
        recommendation: 'Ensure public pages do not require authentication and that automated crawlers are not mistakenly firewalled.',
        current: `HTTP ${page.http_status}`,
        recommended: 'HTTP 200 OK for public pages'
      });
      continue;
    }

    if (page.http_status === 429) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'RATE_LIMITED_429',
        title: 'Crawler rate limited (HTTP 429)',
        description: `Target server responded with HTTP 429 Too Many Requests on: ${url}.`,
        severity: 'medium',
        impact: 'Aggressive crawling triggered rate limiting. Search engines encountering 429 may reduce crawl speed.',
        recommendation: 'Configure appropriate crawl-delay in robots.txt and reduce concurrent crawler requests.',
        current: 'HTTP 429 Too Many Requests',
        recommended: 'HTTP 200 OK with adequate rate limits'
      });
      continue;
    }

    // 1.D Timeouts (HTTP 408 or explicit timeout status)
    if (page.http_status === 408 || page.status === 'timeout' || (page.indexability_reason && /timeout/i.test(page.indexability_reason))) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'CRAWL_TIMEOUT',
        title: 'Request timed out (HTTP 408 / Timeout)',
        description: `Connection timed out while fetching: ${url}. Server took too long to respond.`,
        severity: 'medium',
        impact: 'Slow response times can cause search engines to abandon page fetching and deplete crawl budget.',
        recommendation: 'Investigate slow database queries, backend latency, CDN caching, and server load.',
        current: 'Timeout (>10000ms)',
        recommended: 'Response under 1000ms'
      });
      continue;
    }

    // 1.E Confirmed Server Errors (5xx)
    if (page.http_status >= 500) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'SERVER_ERROR_5XX',
        title: `Server Error (HTTP ${page.http_status})`,
        description: `Server responded with ${page.http_status} on: ${url}`,
        severity: 'critical',
        impact: 'Persistent 5xx errors drain crawl budget and lead search engines to de-index affected URLs.',
        recommendation: 'Inspect backend error logs (Node/PHP/Nginx/Apache), verify database connectivity and memory limits.',
        current: `HTTP ${page.http_status}`,
        recommended: 'HTTP 200 OK'
      });
      continue;
    }

    // 1.F Confirmed Broken Page (404 / 410)
    if (page.http_status === 404 || page.http_status === 410) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: page.http_status === 410 ? 'PAGE_GONE_410' : 'PAGE_NOT_FOUND_404',
        title: `Page returns HTTP ${page.http_status} (${page.http_status === 410 ? 'Gone' : 'Not Found'})`,
        description: `Broken URL linked internally or crawled: ${url}`,
        severity: 'high',
        impact: 'Broken pages erode crawl budget, harm user trust, and waste internal link equity.',
        recommendation: 'Restore the page content, implement a 301 permanent redirect to a relevant page, or update internal links.',
        current: `HTTP ${page.http_status}`,
        recommended: 'HTTP 200 OK or 301 Redirect'
      });
      continue;
    }

    // 1.G Other Client Errors (4xx)
    if (page.http_status >= 400) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'CLIENT_ERROR_4XX',
        title: `Client Error (HTTP ${page.http_status})`,
        description: `HTTP ${page.http_status} error on: ${url}`,
        severity: 'medium',
        impact: 'Client errors prevent indexing and degrade crawler efficiency.',
        recommendation: 'Verify the URL structure and server configuration for this path.',
        current: `HTTP ${page.http_status}`,
        recommended: 'HTTP 200 OK'
      });
      continue;
    }

    // 1.H Genuine Connection / Network Failures (Status 0 with confirmed network failure)
    if (page.http_status === 0 || page.status === 'connection_error') {
      const isSeed = (page.crawl_depth === 0);
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'CONNECTION_FAILED',
        title: isSeed ? 'Target host connection failed (Status 0)' : 'Page connection failed (Status 0)',
        description: `Could not establish network connection to: ${url}. ${page.indexability_reason || 'DNS failure, connection refused, or SSL handshake error.'}`,
        severity: isSeed ? 'critical' : 'high',
        impact: 'Search engines and users cannot establish a connection to this host.',
        recommendation: 'Verify DNS A/AAAA records, server port availability, firewall ingress, and SSL certificate validity.',
        current: 'Status 0 (Network error)',
        recommended: 'HTTP 200 OK'
      });
      continue;
    }

    // 1.I Unverified / Incomplete crawl status (http_status is null without confirmed error)
    if (page.http_status === null || page.http_status === undefined) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'CRAWL_STATUS_UNVERIFIED',
        title: 'Crawl status unverified',
        description: `HTTP status could not be verified for: ${url}. Fetch was incomplete or dropped by target.`,
        severity: 'low',
        impact: 'Crawl diagnostic: this page could not be fully verified during the audit.',
        recommendation: 'Check server logs for dropped connections or run a targeted single-page re-audit.',
        current: 'Status: Unverified (null)',
        recommended: 'HTTP 200 OK'
      });
      continue;
    }

    // ── 2. Redirect Loop & Multi-Hop Chains ─────────────────────────────────
    if (page.is_redirect_loop == 1) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'REDIRECT_LOOP',
        title: 'Redirect loop detected',
        description: `URL creates an infinite redirect cycle: ${url}`,
        severity: 'critical',
        impact: 'CRAWLER CRITICAL: Neither users nor Googlebot can reach the final destination page.',
        recommendation: 'Review web server redirect rules (.htaccess, nginx.conf, or Next.js middleware) and break the circular redirect.',
        current: 'Circular redirect detected',
        recommended: 'Direct 200 OK or single 301 hop'
      });
    }

    if (page.redirect_hops && page.redirect_hops > 2) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'MULTI_HOP_REDIRECT_CHAIN',
        title: `Redirect chain with ${page.redirect_hops} hops`,
        description: `URL passes through ${page.redirect_hops} intermediate redirects before reaching its destination: ${url}`,
        severity: 'medium',
        impact: 'Redirect chains slow down page loading, degrade mobile user experience, and risk link equity loss.',
        recommendation: 'Update internal links to point directly to the final destination URL, bypassing intermediate hops.',
        current: `${page.redirect_hops} redirect hops`,
        recommended: '0 hops (direct link) or maximum 1 hop'
      });
    }

    // ── 3. Performance / Response Time ──────────────────────────────────────
    if (page.response_time && page.response_time > 3000) {
      createIssue(db, auditId, pid, {
        category: 'performance', code: 'SLOW_RESPONSE_TIME',
        title: `Very slow server response time (${page.response_time}ms)`,
        description: `Initial HTML response took ${page.response_time}ms for: ${url}`,
        severity: 'high',
        impact: 'Time to First Byte (TTFB) > 3s violates Google Core Web Vitals thresholds and significantly increases bounce rates.',
        recommendation: 'Implement server caching (Redis/Fastly/Varnish), optimize database queries, or upgrade server resources.',
        current: `${page.response_time}ms`,
        recommended: '< 600ms'
      });
    } else if (page.response_time && page.response_time > 1500) {
      createIssue(db, auditId, pid, {
        category: 'performance', code: 'MODERATE_RESPONSE_TIME',
        title: `Moderate response time (${page.response_time}ms)`,
        description: `Server response time of ${page.response_time}ms on: ${url}`,
        severity: 'low',
        impact: 'Page responsiveness is slightly sluggish. May negatively affect mobile rankings.',
        recommendation: 'Enable gzip/brotli compression and leverage browser caching.',
        current: `${page.response_time}ms`,
        recommended: '< 800ms'
      });
    }

    // ── 4. Title Tag Issues ─────────────────────────────────────────────────
    const title = page.page_title || page.title || '';
    if (!title || title.trim() === '') {
      createIssue(db, auditId, pid, {
        category: 'onpage', code: 'MISSING_TITLE',
        title: 'Missing <title> tag',
        description: `Page has no title tag: ${url}`,
        severity: 'critical',
        impact: 'The title tag is the single most important on-page SEO element. Google cannot display a relevant headline in SERPs.',
        recommendation: 'Add a concise, keyword-rich <title> tag (50–60 characters) accurately summarizing the page.',
        current: 'No title tag',
        recommended: 'Descriptive title between 50 and 60 characters'
      });
    } else {
      const len = title.length;
      if (len < 30) {
        createIssue(db, auditId, pid, {
          category: 'onpage', code: 'TITLE_TOO_SHORT',
          title: `Title tag too short (${len} chars)`,
          description: `Title "${title}" is under 30 characters on: ${url}`,
          severity: 'medium',
          impact: 'Under-utilized title tags fail to capture long-tail search intent and miss ranking opportunities.',
          recommendation: 'Expand title to 50–60 characters with primary keyword and brand name.',
          current: `"${title}" (${len} chars)`,
          recommended: '50–60 characters'
        });
      } else if (len > 65) {
        createIssue(db, auditId, pid, {
          category: 'onpage', code: 'TITLE_TOO_LONG',
          title: `Title tag too long (${len} chars)`,
          description: `Title "${title}" exceeds 65 characters on: ${url}`,
          severity: 'low',
          impact: 'Google will truncate titles over ~600px (~60-65 chars) in SERPs with ellipsis (...).',
          recommendation: 'Shorten title to under 60 characters while keeping primary keyword near the beginning.',
          current: `"${title}" (${len} chars)`,
          recommended: '50–60 characters'
        });
      }

      // Track duplicate titles
      if (!titlesMap.has(title)) titlesMap.set(title, []);
      titlesMap.get(title).push(url);
    }

    // ── 5. Meta Description Issues ──────────────────────────────────────────
    const metaDesc = page.meta_description || '';
    if (!metaDesc || metaDesc.trim() === '') {
      createIssue(db, auditId, pid, {
        category: 'onpage', code: 'MISSING_META_DESCRIPTION',
        title: 'Missing meta description',
        description: `No meta description found on: ${url}`,
        severity: 'medium',
        impact: 'Without a meta description, search engines auto-generate snippets from body text, reducing CTR.',
        recommendation: 'Add a compelling meta description (120–160 characters) with a clear call-to-action.',
        current: 'No meta description',
        recommended: '120–160 characters with CTA'
      });
    } else {
      const len = metaDesc.length;
      if (len < 70) {
        createIssue(db, auditId, pid, {
          category: 'onpage', code: 'META_DESC_TOO_SHORT',
          title: `Meta description too short (${len} chars)`,
          description: `Description on ${url} is only ${len} characters.`,
          severity: 'low',
          impact: 'Short descriptions provide insufficient context to convince searchers to click.',
          recommendation: 'Expand description to 120–160 characters including secondary keywords.',
          current: `${len} chars`,
          recommended: '120–160 characters'
        });
      } else if (len > 165) {
        createIssue(db, auditId, pid, {
          category: 'onpage', code: 'META_DESC_TOO_LONG',
          title: `Meta description too long (${len} chars)`,
          description: `Description on ${url} exceeds 165 characters.`,
          severity: 'low',
          impact: 'Search engines will truncate the snippet on desktop and mobile SERPs.',
          recommendation: 'Condense description to under 160 characters.',
          current: `${len} chars`,
          recommended: '120–160 characters'
        });
      }

      // Track duplicate descriptions
      if (!descsMap.has(metaDesc)) descsMap.set(metaDesc, []);
      descsMap.get(metaDesc).push(url);
    }

    // ── 6. Heading Hierarchy (H1-H6) ────────────────────────────────────────
    const h1Count = page.h1_count || 0;
    const h1 = (page.h1 || '').trim();
    if (h1Count === 0 || h1 === '') {
      createIssue(db, auditId, pid, {
        category: 'onpage', code: 'MISSING_H1',
        title: h1Count === 0 ? 'Missing <h1> heading' : 'Empty <h1> heading tag',
        description: h1Count === 0 ? `Page has no <h1> heading: ${url}` : `Page has an empty or whitespace-only <h1> heading: ${url}`,
        severity: 'high',
        impact: 'Search engines use H1 headings to understand page topic and relevance.',
        recommendation: 'Add exactly one descriptive <h1> tag matching the main page topic.',
        current: h1Count === 0 ? '0 <h1> tags' : 'Empty <h1></h1>',
        recommended: '1 descriptive <h1> heading'
      });
    } else if (h1Count > 1) {
      createIssue(db, auditId, pid, {
        category: 'onpage', code: 'MULTIPLE_H1',
        title: `Multiple <h1> headings (${h1Count} found)`,
        description: `Found ${h1Count} separate <h1> tags on: ${url}`,
        severity: 'medium',
        impact: 'Multiple H1s dilute primary topic focus and create ambiguous document hierarchy.',
        recommendation: 'Retain one primary <h1> and convert secondary headings to <h2> or <h3>.',
        current: `${h1Count} <h1> headings`,
        recommended: 'Single <h1> heading'
      });
    }

    if (h1) {
      if (!h1sMap.has(h1)) h1sMap.set(h1, []);
      h1sMap.get(h1).push(url);
    }

    // ── 7. Content Quality & Thin Content ───────────────────────────────────
    const words = page.word_count || 0;
    if (words < 100 && page.page_type !== 'contact' && page.page_type !== 'legal') {
      createIssue(db, auditId, pid, {
        category: 'content', code: 'THIN_CONTENT_CRITICAL',
        title: `Thin content (${words} words)`,
        description: `Page has only ${words} words of body text: ${url}`,
        severity: 'high',
        impact: 'Google Panda / Helpful Content system penalizes thin, low-value pages that fail to satisfy search intent.',
        recommendation: 'Expand page content to at least 300+ words of original, comprehensive information.',
        current: `${words} words`,
        recommended: '300+ words'
      });
    } else if (words < 250 && page.page_type !== 'contact') {
      createIssue(db, auditId, pid, {
        category: 'content', code: 'LOW_WORD_COUNT',
        title: `Low word count (${words} words)`,
        description: `Page contains ${words} words on: ${url}`,
        severity: 'low',
        impact: 'May struggle to compete against in-depth competitor content for non-branded queries.',
        recommendation: 'Add relevant sections, FAQs, or case studies to enrich page depth.',
        current: `${words} words`,
        recommended: '500+ words'
      });
    }

    // Track content hash
    if (page.content_hash) {
      if (!hashesMap.has(page.content_hash)) hashesMap.set(page.content_hash, []);
      hashesMap.get(page.content_hash).push(url);
    }

    // ── 8. Canonical & Indexability Checks ──────────────────────────────────
    if (!page.canonical_url) {
      createIssue(db, auditId, pid, {
        category: 'indexability', code: 'MISSING_CANONICAL',
        title: 'Missing canonical tag (rel="canonical")',
        description: `No canonical link tag found on: ${url}`,
        severity: 'medium',
        impact: 'Without canonical tags, query string variations or tracking URLs can cause duplicate content penalties.',
        recommendation: `Add <link rel="canonical" href="${url}"> pointing to the preferred URL version.`,
        current: 'No canonical tag',
        recommended: `<link rel="canonical" href="${url}">`
      });
    }

    // Check noindex on important pages
    if (page.is_indexable == 0 || page.is_indexable === false) {
      const importantTypes = ['homepage', 'about', 'service_detail', 'product_detail', 'blog_post'];
      if (importantTypes.includes(page.page_type)) {
        createIssue(db, auditId, pid, {
          category: 'indexability', code: 'NOINDEX_IMPORTANT_PAGE',
          title: 'Important page is blocked from indexing (noindex)',
          description: `${url} is marked non-indexable: ${page.indexability_reason || 'noindex directive'}`,
          severity: 'critical',
          impact: 'This page will NOT be indexed or ranked by Google.',
          recommendation: 'Remove the noindex meta tag or header unless this exclusion is intentional.',
          current: page.indexability_reason || 'noindex',
          recommended: 'index, follow'
        });
      }
    }

    // ── 9. Image SEO ────────────────────────────────────────────────────────
    if (page.images_without_alt && page.images_without_alt > 0) {
      createIssue(db, auditId, pid, {
        category: 'images', code: 'IMAGES_MISSING_ALT',
        title: `${page.images_without_alt} images missing alt text`,
        description: `Found ${page.images_without_alt} images without alt attributes on: ${url}`,
        severity: 'medium',
        impact: 'Alt text is vital for image search ranking, screen reader accessibility, and contextual relevancy.',
        recommendation: 'Add descriptive alt attributes describing the content or function of each image.',
        current: `${page.images_without_alt} images missing alt`,
        recommended: 'Descriptive alt on all images'
      });
    }

    // ── 10. Security & HTTPS Checks ─────────────────────────────────────────
    const isHttps = url.toLowerCase().startsWith('https://');
    if (!isHttps && !isLocalAudit) {
      createIssue(db, auditId, pid, {
        category: 'security', code: 'HTTP_INSECURE_PAGE',
        title: 'Page served over insecure HTTP',
        description: `Page is accessible via unencrypted HTTP: ${url}`,
        severity: 'critical',
        impact: 'Browsers display "Not Secure" warnings, reducing conversion and harming Google ranking signals.',
        recommendation: 'Enforce HTTPS sitewide using 301 permanent redirects and valid SSL/TLS certificates.',
        current: 'http://',
        recommended: 'https://'
      });
    }

    // HSTS header check (for HTTPS pages)
    if (isHttps && !page.hsts_header) {
      createIssue(db, auditId, pid, {
        category: 'security', code: 'HSTS_HEADER_MISSING',
        title: 'Strict-Transport-Security (HSTS) header missing',
        description: `HTTPS page lacks HSTS header: ${url}`,
        severity: 'low',
        impact: 'Without HSTS, initial visits can be vulnerable to SSL stripping man-in-the-middle attacks.',
        recommendation: 'Add "Strict-Transport-Security: max-age=31536000; includeSubDomains; preload" response header.',
        current: 'HSTS missing',
        recommended: 'max-age=31536000; includeSubDomains'
      });
    }

    // CSP header check
    if (!page.csp_header) {
      createIssue(db, auditId, pid, {
        category: 'security', code: 'CSP_HEADER_MISSING',
        title: 'Content-Security-Policy (CSP) header missing',
        description: `No Content-Security-Policy header returned on: ${url}`,
        severity: 'low',
        impact: 'Lack of CSP increases vulnerability to Cross-Site Scripting (XSS) and data injection.',
        recommendation: 'Configure a Content-Security-Policy header restricting script and resource execution.',
        current: 'CSP header missing',
        recommended: "default-src 'self'"
      });
    }

    // Mixed content check
    if (page.mixed_content_count && page.mixed_content_count > 0) {
      createIssue(db, auditId, pid, {
        category: 'security', code: 'MIXED_CONTENT',
        title: `Mixed content (${page.mixed_content_count} HTTP resources on HTTPS page)`,
        description: `Page loads ${page.mixed_content_count} insecure HTTP resources: ${url}`,
        severity: 'high',
        impact: 'Modern browsers block mixed content scripts, stylesheets, and images, breaking page functionality.',
        recommendation: 'Update all resource URLs to use HTTPS protocol.',
        current: `${page.mixed_content_count} insecure resources`,
        recommended: '0 HTTP resources'
      });
    }

    // ── 11. Accessibility Checks ────────────────────────────────────────────
    if (page.has_viewport === null || page.has_viewport === 0) {
      createIssue(db, auditId, pid, {
        category: 'accessibility', code: 'MISSING_VIEWPORT',
        title: 'Missing mobile viewport meta tag',
        description: `No <meta name="viewport"> tag on: ${url}`,
        severity: 'high',
        impact: 'Fails Google mobile-friendly test. Mobile browsers will render page at desktop width.',
        recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> inside <head>.',
        current: 'No viewport meta tag',
        recommended: 'width=device-width, initial-scale=1.0'
      });
    }

    if (page.empty_buttons_count && page.empty_buttons_count > 0) {
      createIssue(db, auditId, pid, {
        category: 'accessibility', code: 'EMPTY_BUTTONS',
        title: `${page.empty_buttons_count} button(s) lack accessible text or labels`,
        description: `Buttons missing inner text, aria-label, or title on: ${url}`,
        severity: 'low',
        impact: 'Screen readers cannot describe the button action to visually impaired users (WCAG 2.1 AA violation).',
        recommendation: 'Add descriptive inner text, aria-label, or title attribute to all <button> elements.',
        current: `${page.empty_buttons_count} empty buttons`,
        recommended: 'All buttons have accessible names'
      });
    }

    if (page.inputs_missing_labels && page.inputs_missing_labels > 0) {
      createIssue(db, auditId, pid, {
        category: 'accessibility', code: 'INPUTS_MISSING_LABELS',
        title: `${page.inputs_missing_labels} form input(s) missing labels`,
        description: `Form fields lack associated <label> or aria-label attributes on: ${url}`,
        severity: 'low',
        impact: 'Decreases usability on touch devices and prevents screen reader accessibility.',
        recommendation: 'Associate an explicit <label for="id"> with every form control.',
        current: `${page.inputs_missing_labels} unlabeled inputs`,
        recommended: 'Explicit labels on all inputs'
      });
    }

    // ── 12. Language Attribute ──────────────────────────────────────────────
    if (!page.language || page.language.trim() === '') {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'MISSING_LANG_ATTRIBUTE',
        title: 'Missing <html lang=""> attribute',
        description: `Page HTML tag has no lang attribute: ${url}`,
        severity: 'low',
        impact: 'Screen readers and search engines use the lang attribute to determine document language.',
        recommendation: 'Add lang="en" (or appropriate language code) to the <html> tag.',
        current: 'No lang attribute',
        recommended: '<html lang="en">'
      });
    }

    // ── 13. Open Graph Tags ─────────────────────────────────────────────────
    let ogData = {};
    try { ogData = JSON.parse(page.open_graph || '{}'); } catch {}
    if (!ogData.title && !ogData.image) {
      createIssue(db, auditId, pid, {
        category: 'onpage', code: 'MISSING_OPEN_GRAPH',
        title: 'Missing Open Graph meta tags',
        description: `Page lacks og:title and og:image meta tags: ${url}`,
        severity: 'low',
        impact: 'Social media previews (Facebook, LinkedIn, WhatsApp) will show unformatted link previews without OG tags.',
        recommendation: 'Add og:title, og:description, og:image, and og:url meta tags in <head>.',
        current: 'No Open Graph tags',
        recommended: '<meta property="og:title" content="Page Title">'
      });
    }

    // ── 14. Heading Hierarchy Check ─────────────────────────────────────────
    // Detect H3 used before H2 (heading hierarchy violation)
    if (page.h1_count > 0) {
      let h2s = []; let h3s = [];
      try { h2s = JSON.parse(page.h2_tags || '[]'); } catch {}
      try { h3s = JSON.parse(page.h3_tags || '[]'); } catch {}
      if (h3s.length > 0 && h2s.length === 0) {
        createIssue(db, auditId, pid, {
          category: 'onpage', code: 'HEADING_HIERARCHY_SKIP',
          title: 'Heading hierarchy skips H2 (H3 used without H2)',
          description: `Page has ${h3s.length} H3 heading(s) but no H2 headings: ${url}`,
          severity: 'low',
          impact: 'Improper heading hierarchy reduces semantic document structure and screen reader navigation.',
          recommendation: 'Use H2 for main sections before using H3 for subsections.',
          current: `H3 without H2 (${h3s.length} H3s, 0 H2s)`,
          recommended: 'H1 → H2 → H3 hierarchy'
        });
      }
    }

    // Update issue count for this page
    const count = db.prepare('SELECT COUNT(*) as cnt FROM seo_issues WHERE page_id = ?').get(pid)?.cnt || 0;
    db.prepare('UPDATE audit_pages SET issues_count = ? WHERE id = ?').run(count, pid);
  }

  // ── 12. Site-Wide Cross-Page & Cluster Issues ──────────────────────────────

  // Duplicate Titles Across Pages
  for (const [titleText, urls] of titlesMap.entries()) {
    if (urls.length > 1) {
      createIssue(db, auditId, null, {
        category: 'onpage', code: 'DUPLICATE_PAGE_TITLES',
        title: `Duplicate <title> tag shared across ${urls.length} pages`,
        description: `Title "${titleText}" is identically used on ${urls.length} pages: ${urls.slice(0, 3).join(', ')}`,
        severity: 'high',
        impact: 'Search engines struggle to discern which URL is the authoritative answer for targeted search queries.',
        recommendation: 'Assign unique, targeted title tags tailored to the distinct intent of each page.',
        current: `"${titleText}" (${urls.length} pages)`,
        recommended: 'Unique title per page'
      });
    }
  }

  // Duplicate Meta Descriptions Across Pages
  for (const [descText, urls] of descsMap.entries()) {
    if (urls.length > 1) {
      createIssue(db, auditId, null, {
        category: 'onpage', code: 'DUPLICATE_META_DESCRIPTION',
        title: `Duplicate meta description shared across ${urls.length} pages`,
        description: `Description "${descText.slice(0, 80)}..." is identically used on ${urls.length} pages: ${urls.slice(0, 3).join(', ')}`,
        severity: 'medium',
        impact: 'Search engines display identical snippets for multiple URLs, lowering click-through rates and differentiating signals.',
        recommendation: 'Write unique, compelling meta descriptions reflecting each page’s individual value proposition.',
        current: `"${descText.slice(0, 50)}..." (${urls.length} pages)`,
        recommended: 'Unique meta description per page'
      });
    }
  }

  // Duplicate Content Hashes (Exact duplicate content)
  for (const [hashVal, urls] of hashesMap.entries()) {
    if (urls.length > 1) {
      createIssue(db, auditId, null, {
        category: 'content', code: 'DUPLICATE_CONTENT_EXACT',
        title: `Identical content detected across ${urls.length} pages`,
        description: `Pages share identical body content: ${urls.slice(0, 3).join(', ')}`,
        severity: 'high',
        impact: 'Exact duplicate pages cause internal ranking competition and split backlinks.',
        recommendation: 'Consolidate duplicate pages via 301 redirect or implement rel="canonical" pointing to primary version.',
        current: `${urls.length} identical pages`,
        recommended: 'Canonical consolidation'
      });
    }
  }

  // Keyword Cannibalization Detection (Shared H1 across different URLs)
  for (const [h1Text, urls] of h1sMap.entries()) {
    if (urls.length > 1) {
      createIssue(db, auditId, null, {
        category: 'content', code: 'KEYWORD_CANNIBALIZATION_H1',
        title: `Potential Keyword Cannibalization: "${h1Text}"`,
        description: `Multiple pages target the identical H1 heading: ${urls.slice(0, 3).join(', ')}`,
        severity: 'medium',
        impact: 'Competing pages split CTR, impressions, and ranking potential in Google SERPs.',
        recommendation: 'Differentiate page content and target distinct sub-topics or search intent variations.',
        current: `Shared H1: "${h1Text}"`,
        recommended: 'Distinct H1 per page'
      });
    }
  }

  // Orphan Pages (200 OK pages with 0 internal links pointing to them)
  const allPages200 = db.prepare('SELECT id, url, page_type, is_in_sitemap, word_count, is_indexable, crawl_depth FROM audit_pages WHERE audit_id = ? AND http_status = 200').all(auditId);
  const linkedTargets = new Set(
    db.prepare('SELECT DISTINCT target_url FROM page_links WHERE audit_id = ?').all(auditId).map(r => r.target_url)
  );

  for (const p of allPages200) {
    if (p.page_type !== 'homepage' && !linkedTargets.has(p.url)) {
      const isSitemapOnly = p.is_in_sitemap === 1;
      const isHighValue = (p.is_indexable === 1 || p.is_indexable === null) && (p.word_count || 0) > 250;
      const severity = isHighValue ? 'high' : 'medium';
      const code = isSitemapOnly ? 'ORPHAN_SITEMAP_PAGE' : 'ORPHAN_PAGE';
      const title = isSitemapOnly
        ? 'Orphan page declared in XML sitemap with 0 inbound internal links'
        : 'Orphan page — no internal links pointing to it';
      const description = isSitemapOnly
        ? `${p.url} is listed in the XML sitemap but has 0 internal links pointing to it from any crawled page. Search engines may consider this a neglected or disconnected page.`
        : `${p.url} was discovered but has 0 internal links from other crawled pages (crawl depth ${p.crawl_depth || 0}).`;

      createIssue(db, auditId, p.id, {
        category: 'links', code,
        title,
        description,
        severity,
        impact: isHighValue
          ? 'High-value indexable content is orphaned from internal navigation, preventing search bots from discovering updates and severely diluting PageRank equity.'
          : 'Orphan pages receive zero internal PageRank equity and may be dropped from search engine indexes.',
        recommendation: 'Add internal links from relevant contextual pages, category hubs, or main navigation menus.',
        current: '0 internal links',
        recommended: 'At least 2-5 internal contextual links'
      });
    }
  }

  // ── Near-Duplicate Content Detection ────────────────────────────────────────
  // Uses existing calculateWordSimilarity (Jaccard) — wired here for the first time
  // Configurable threshold (default 0.80). Human-review warning only — no auto-action.
  try {
    const ndSetting = db.prepare("SELECT value FROM settings WHERE key = 'near_duplicate_threshold'").get();
    const ndThreshold = parseFloat(ndSetting?.value || '0.80');

    // Only compare pages with sufficient body text (>100 words) and successful responses
    const ndPages = db.prepare(`SELECT id, url, word_count, body_text_hash, page_title,
      COALESCE(h1, '') as h1
      FROM audit_pages WHERE audit_id = ? AND http_status = 200 AND word_count > 100`).all(auditId);

    // Use page title + H1 as a fast pre-filter before full body text comparison
    // This avoids O(n²) full-text comparisons for large sites
    const MAX_ND_PAIRS = 200; // cap on comparisons
    const ndPairsChecked = new Set();
    let ndIssuesCreated = 0;
    const MAX_ND_ISSUES = 15;

    for (let i = 0; i < ndPages.length && ndIssuesCreated < MAX_ND_ISSUES; i++) {
      for (let j = i + 1; j < ndPages.length && ndIssuesCreated < MAX_ND_ISSUES; j++) {
        const pairKey = `${ndPages[i].id}__${ndPages[j].id}`;
        if (ndPairsChecked.has(pairKey)) continue;
        if (ndPairsChecked.size >= MAX_ND_PAIRS) break;
        ndPairsChecked.add(pairKey);

        const pageA = ndPages[i];
        const pageB = ndPages[j];

        // Fast pre-filter: skip if word counts differ by more than 50%
        const wA = pageA.word_count || 0;
        const wB = pageB.word_count || 0;
        if (wA > 0 && wB > 0) {
          const ratio = Math.min(wA, wB) / Math.max(wA, wB);
          if (ratio < 0.5) continue; // very different lengths — skip
        }

        // Fast title/H1 similarity pre-check
        const titleSim = calculateWordSimilarity(
          `${pageA.page_title || ''} ${pageA.h1 || ''}`,
          `${pageB.page_title || ''} ${pageB.h1 || ''}`
        );

        // Only do full comparison if title/H1 are already somewhat similar
        if (titleSim < 0.3 && wA > 0 && wB > 0) {
          // Quick Jaccard on titles was very low — skip unless they have same exact hash
          if (pageA.body_text_hash && pageA.body_text_hash === pageB.body_text_hash) {
            // Already caught by DUPLICATE_CONTENT_EXACT — skip
          }
          continue;
        }

        // Full body text comparison using the existing calculateWordSimilarity
        // We use page_title + H1 + meta as proxy for body text (body text not stored separately)
        const textA = db.prepare('SELECT page_title, h1, meta_description, h2_tags FROM audit_pages WHERE id = ?').get(pageA.id);
        const textB = db.prepare('SELECT page_title, h1, meta_description, h2_tags FROM audit_pages WHERE id = ?').get(pageB.id);

        const fullTextA = [
          textA?.page_title || '', textA?.h1 || '', textA?.meta_description || '',
          ...((() => { try { return JSON.parse(textA?.h2_tags || '[]'); } catch { return []; } })())
        ].join(' ');

        const fullTextB = [
          textB?.page_title || '', textB?.h1 || '', textB?.meta_description || '',
          ...((() => { try { return JSON.parse(textB?.h2_tags || '[]'); } catch { return []; } })())
        ].join(' ');

        if (!fullTextA.trim() || !fullTextB.trim()) continue;

        const similarity = calculateWordSimilarity(fullTextA, fullTextB);

        if (similarity >= ndThreshold) {
          const simPercent = Math.round(similarity * 100);
          createIssue(db, auditId, null, {
            category: 'content', code: 'NEAR_DUPLICATE_CONTENT',
            title: `Potential near-duplicate content — ${simPercent}% similarity`,
            description: `Two pages share highly similar content structure and headings.\n\nPage A: ${pageA.url}\nPage B: ${pageB.url}\nSimilarity: ${simPercent}%\n\nThis is a WARNING requiring contextual human review.`,
            severity: 'medium',
            impact: 'Near-duplicate pages may confuse search engines about which page to rank and could dilute ranking potential.',
            recommendation: `Review both pages. If they target the same topic, consider: (1) merging into one authoritative page, (2) adding a rel="canonical" from one to the other, or (3) differentiating the content to serve distinct intents.`,
            current: `${simPercent}% similarity between ${pageA.url} and ${pageB.url}`,
            recommended: 'Each page should serve a distinct search intent with unique content'
          });
          ndIssuesCreated++;
        }
      }
    }
  } catch (ndErr) {
    console.warn('[IssueEngine] Near-duplicate detection error (non-fatal):', ndErr.message);
  }

  // Robots & Sitemap Checks
  const robots = db.prepare('SELECT * FROM robots_results WHERE audit_id = ?').get(auditId);
  const sitemap = db.prepare('SELECT * FROM sitemap_results WHERE audit_id = ?').get(auditId);

  if (robots && !robots.exists) {
    createIssue(db, auditId, null, {
      category: 'technical', code: 'MISSING_ROBOTS_TXT',
      title: 'robots.txt file not found',
      description: 'Website does not serve a robots.txt file at /robots.txt.',
      severity: 'medium',
      impact: 'Search engine crawlers lack instructions regarding crawl rate, disallow paths, and sitemap locations.',
      recommendation: 'Create a standard robots.txt file referencing your XML sitemap.',
      current: 'No robots.txt',
      recommended: 'User-agent: *\nAllow: /\nSitemap: https://yourdomain.com/sitemap.xml'
    });
  }

  if (sitemap && !sitemap.exists) {
    createIssue(db, auditId, null, {
      category: 'technical', code: 'MISSING_SITEMAP',
      title: 'XML sitemap not found',
      description: 'No sitemap.xml discovered at default locations or robots.txt.',
      severity: 'high',
      impact: 'Search engines must rely solely on links to discover pages, which can delay indexing of deep content.',
      recommendation: 'Generate a standard XML sitemap and submit it to Google Search Console.',
      current: 'No XML sitemap',
      recommended: 'Valid XML sitemap at /sitemap.xml'
    });
  }

  // WWW / Non-WWW consistency
  if (!isLocalAudit && urlDomains.size > 1) {
    const hasWww = [...urlDomains].some(d => d.startsWith('www.'));
    const hasNonWww = [...urlDomains].some(d => !d.startsWith('www.'));
    if (hasWww && hasNonWww) {
      createIssue(db, auditId, null, {
        category: 'technical', code: 'WWW_CONSISTENCY',
        title: 'Inconsistent www / non-www URLs discovered',
        description: `Crawl encountered mixed hostnames: ${[...urlDomains].join(', ')}`,
        severity: 'medium',
        impact: 'Search engines may treat www and non-www as separate websites, fragmenting backlink authority.',
        recommendation: 'Pick one canonical version and set up a 301 permanent redirect from the other.',
        current: `Mixed: ${[...urlDomains].join(', ')}`,
        recommended: 'Single canonical host'
      });
    }
  }

  // Restore preserved manual statuses (e.g. resolved, ignored)
  if (preservedStatuses.size > 0) {
    for (const [key, savedStatus] of preservedStatuses) {
      const [issueCode, pageIdStr] = key.split('::');
      const pageId = pageIdStr && pageIdStr !== 'null' && pageIdStr !== 'undefined' ? parseInt(pageIdStr, 10) : null;
      try {
        if (pageId) {
          db.prepare('UPDATE seo_issues SET status = ? WHERE audit_id = ? AND issue_code = ? AND page_id = ?').run(savedStatus, auditId, issueCode, pageId);
        } else {
          db.prepare('UPDATE seo_issues SET status = ? WHERE audit_id = ? AND issue_code = ? AND page_id IS NULL').run(savedStatus, auditId, issueCode);
        }
      } catch {}
    }
  }
}

module.exports = { runIssueEngine, calculateWordSimilarity };
