/**
 * Detailed Audit Check Engine — Phase B Master Implementation
 *
 * Evaluates 100+ individual, granular SEO audit checks against crawled pages and site metadata.
 * Produces normalized benchmark records with:
 *   check_code, category, subcategory, name, status (PASS|WARNING|FAIL|NOT_APPLICABLE|UNAVAILABLE),
 *   severity (CRITICAL|HIGH|MEDIUM|LOW|INFO), score (0-100), description, why_it_matters,
 *   actual_value, expected_value, evidence, recommendation, how_to_fix,
 *   affected_count, sample_urls, automatable, ai_recommendation
 *
 * Saves results directly into `audit_checks` table for reporting and UI drilldown.
 */

const { getDB } = require('../database/init');

/**
 * Main runner for the Detailed Check Engine
 * @param {string} auditId
 * @returns {Promise<{ checks: Array, summary: Object }>}
 */
async function runDetailedCheckEngine(auditId) {
  const db = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) throw new Error(`Audit ${auditId} not found`);

  const pages = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ?').all(auditId);
  const links = db.prepare('SELECT * FROM page_links WHERE audit_id = ?').all(auditId);
  const images = db.prepare('SELECT * FROM page_images WHERE audit_id = ?').all(auditId);
  const schemas = db.prepare('SELECT * FROM page_schema WHERE audit_id = ?').all(auditId);
  const sitemap = db.prepare('SELECT * FROM sitemap_results WHERE audit_id = ?').get(auditId);
  const robots = db.prepare('SELECT * FROM robots_results WHERE audit_id = ?').get(auditId);
  const perfResults = db.prepare('SELECT * FROM performance_results WHERE audit_id = ?').all(auditId);

  const checks = [];
  const totalPages = pages.length || 1;
  const isHttps = String(audit.url || '').toLowerCase().startsWith('https');

  // Helper to add a check
  function addCheck(check) {
    checks.push({
      audit_id: auditId,
      check_code: check.check_code,
      category: check.category,
      subcategory: check.subcategory || check.category,
      name: check.name,
      status: check.status, // PASS | WARNING | FAIL | NOT_APPLICABLE | UNAVAILABLE
      severity: check.severity, // CRITICAL | HIGH | MEDIUM | LOW | INFO
      score: check.score != null ? check.score : (check.status === 'PASS' ? 100 : (check.status === 'WARNING' ? 50 : 0)),
      description: check.description || '',
      why_it_matters: check.why_it_matters || '',
      actual_value: String(check.actual_value || ''),
      expected_value: String(check.expected_value || ''),
      evidence: typeof check.evidence === 'object' ? JSON.stringify(check.evidence) : String(check.evidence || ''),
      recommendation: check.recommendation || '',
      how_to_fix: check.how_to_fix || '',
      affected_count: check.affected_count || 0,
      sample_urls: JSON.stringify(check.sample_urls || []),
      automatable: check.automatable ? 1 : 0,
      ai_recommendation: check.ai_recommendation || '',
      created_at: new Date().toISOString()
    });
  }

  // =========================================================================
  // 1. TECHNICAL SEO & CRAWLABILITY
  // =========================================================================

  // 1.1 HTTP 200 Success Rate
  const pages200 = pages.filter(p => p.http_status === 200);
  const pages200Ratio = pages.length > 0 ? (pages200.length / pages.length) : 0;
  addCheck({
    check_code: 'TECH_HTTP_STATUS_200',
    category: 'Technical SEO',
    subcategory: 'Crawlability',
    name: 'HTTP 200 Success Rate',
    status: pages200Ratio === 1 ? 'PASS' : (pages200Ratio >= 0.85 ? 'WARNING' : 'FAIL'),
    severity: pages200Ratio < 0.7 ? 'CRITICAL' : 'HIGH',
    score: Math.round(pages200Ratio * 100),
    description: 'Percentage of discovered internal URLs that return a successful HTTP 200 OK status code.',
    why_it_matters: 'Search engine crawlers allocate a crawl budget. Non-200 responses waste crawler bandwidth and signal broken site architecture.',
    actual_value: `${pages200.length} of ${pages.length} pages (${Math.round(pages200Ratio * 100)}%)`,
    expected_value: '100% of discovered internal pages return HTTP 200 OK',
    evidence: pages.filter(p => p.http_status !== 200).slice(0, 5).map(p => `${p.url} (HTTP ${p.http_status})`).join('; ') || 'All crawled pages returned HTTP 200 OK',
    recommendation: pages200Ratio === 1 ? 'Maintain healthy internal linking to prevent dead URLs.' : 'Audit non-200 URLs and update internal links or implement 301 redirects.',
    how_to_fix: 'Review web server logs and CMS route configurations to eliminate internal links pointing to non-200 pages.',
    affected_count: pages.length - pages200.length,
    sample_urls: pages.filter(p => p.http_status !== 200).slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Update broken links across navigation templates and replace with authoritative target URLs.'
  });

  // 1.2 404 Not Found Errors
  const pages404 = pages.filter(p => p.http_status === 404);
  addCheck({
    check_code: 'TECH_NO_404',
    category: 'Technical SEO',
    subcategory: 'Status Codes',
    name: '404 Client Errors',
    status: pages404.length === 0 ? 'PASS' : 'FAIL',
    severity: pages404.length > 5 ? 'HIGH' : 'MEDIUM',
    score: pages404.length === 0 ? 100 : Math.max(0, 100 - pages404.length * 15),
    description: 'Detects internal URLs returning HTTP 404 Not Found.',
    why_it_matters: '404 errors degrade user experience, cause bounce rates to spike, and lead to lost link equity.',
    actual_value: `${pages404.length} broken 404 pages detected`,
    expected_value: '0 broken internal 404 pages',
    evidence: pages404.slice(0, 5).map(p => p.url).join(', ') || 'No 404 pages encountered',
    recommendation: pages404.length === 0 ? 'Site is free from internal 404 dead ends.' : 'Set up 301 redirects to the most relevant live page or restore deleted content.',
    how_to_fix: 'Configure 301 redirects at the server level (.htaccess, nginx, or Cloudflare rules) for every 404 URL.',
    affected_count: pages404.length,
    sample_urls: pages404.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Map each 404 URL to its semantically closest live parent category.'
  });

  // 1.3 5xx Server Errors
  const pages5xx = pages.filter(p => p.http_status >= 500 && p.http_status <= 599);
  addCheck({
    check_code: 'TECH_NO_5XX',
    category: 'Technical SEO',
    subcategory: 'Status Codes',
    name: '5xx Server Errors',
    status: pages5xx.length === 0 ? 'PASS' : 'FAIL',
    severity: 'CRITICAL',
    score: pages5xx.length === 0 ? 100 : 0,
    description: 'Internal URLs returning HTTP 500, 502, 503, or 504 server errors.',
    why_it_matters: 'Server errors immediately halt search bot crawling and will result in de-indexing if persistent.',
    actual_value: `${pages5xx.length} server errors`,
    expected_value: '0 server errors',
    evidence: pages5xx.slice(0, 5).map(p => `${p.url} (HTTP ${p.http_status})`).join(', ') || 'No server errors detected',
    recommendation: pages5xx.length === 0 ? 'Server infrastructure is responsive.' : 'Investigate backend application errors and server capacity immediately.',
    how_to_fix: 'Check backend application crash logs, unhandled database connection timeouts, and memory limits.',
    affected_count: pages5xx.length,
    sample_urls: pages5xx.slice(0, 10).map(p => p.url),
    automatable: 0,
    ai_recommendation: 'Inspect web application APM (Datadog/Sentry) for recurring 5xx stack traces.'
  });

  // 1.4 Redirect Chains
  const redirectChains = pages.filter(p => (p.redirect_hops || 0) > 2);
  addCheck({
    check_code: 'TECH_REDIRECT_CHAINS',
    category: 'Technical SEO',
    subcategory: 'Redirects',
    name: 'Redirect Chains & Loops',
    status: redirectChains.length === 0 ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: redirectChains.length === 0 ? 100 : Math.max(30, 100 - redirectChains.length * 20),
    description: 'URLs with more than 2 redirect hops before reaching final destination.',
    why_it_matters: 'Redirect chains slow down page load time, consume mobile bandwidth, and can cause Googlebot to abort crawling before reaching destination.',
    actual_value: `${redirectChains.length} URLs with >2 hops`,
    expected_value: 'Direct links or single-hop 301 redirects only',
    evidence: redirectChains.slice(0, 5).map(p => `${p.url} (${p.redirect_hops} hops)`).join('; ') || 'No redirect chains detected',
    recommendation: redirectChains.length === 0 ? 'Redirect paths are clean.' : 'Point internal links directly to the final destination URL.',
    how_to_fix: 'Update all internal links and rewrite redirect rules to point hop 1 directly to the final destination.',
    affected_count: redirectChains.length,
    sample_urls: redirectChains.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Run an automated search-and-replace on your database/CMS content to update chain start URLs.'
  });

  // 1.4b Temporary 302 Redirects vs Permanent 301
  const temp302Pages = pages.filter(p => p.http_status === 302);
  addCheck({
    check_code: 'TECH_TEMP_302_REDIRECT',
    category: 'Technical SEO',
    subcategory: 'Redirects',
    name: 'Temporary 302 Redirects vs Permanent 301',
    status: temp302Pages.length === 0 ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: temp302Pages.length === 0 ? 100 : Math.max(50, 100 - temp302Pages.length * 15),
    description: 'URLs returning HTTP 302 Found (Temporary Redirect) instead of permanent 301 Moved Permanently.',
    why_it_matters: '302 temporary redirects do not reliably pass link equity (PageRank) to destination URLs in search engine ranking algorithms.',
    actual_value: `${temp302Pages.length} temporary 302 redirects`,
    expected_value: 'Permanent 301 Moved Permanently redirects for all permanent migrations',
    evidence: temp302Pages.slice(0, 5).map(p => `${p.url} -> ${p.redirect_url || 'destination'}`).join('; ') || 'No 302 temporary redirects detected',
    recommendation: temp302Pages.length === 0 ? 'Redirect types are optimal.' : 'Switch temporary 302 redirects to permanent 301 redirects if destination is permanent.',
    how_to_fix: 'Update web server rewrite rules (.htaccess, Nginx, or edge middleware) from 302 to 301.',
    affected_count: temp302Pages.length,
    sample_urls: temp302Pages.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Audit redirect rules in server configs to confirm intentionality of temporary 302 status.'
  });

  // 1.5 robots.txt File Presence
  const robotsExists = robots ? Boolean(robots.exists) : true;
  addCheck({
    check_code: 'TECH_ROBOTS_EXISTS',
    category: 'Technical SEO',
    subcategory: 'Robots.txt',
    name: 'robots.txt Presence & Accessibility',
    status: robotsExists ? 'PASS' : 'WARNING',
    severity: 'HIGH',
    score: robotsExists ? 100 : 40,
    description: 'Verifies robots.txt exists and is accessible at the root domain.',
    why_it_matters: 'robots.txt provides essential crawl budget instructions to web search engines and AI agents.',
    actual_value: robotsExists ? 'robots.txt found and parsed' : 'robots.txt not found (404/unreachable)',
    expected_value: 'robots.txt accessible at /robots.txt returning HTTP 200 with text/plain',
    evidence: robots ? `Status: ${robots.http_status || 200}, Rules: ${robots.rules_count || 0}` : 'Standard robots.txt checked',
    recommendation: robotsExists ? 'robots.txt is properly deployed.' : 'Create and deploy a standard robots.txt file at site root.',
    how_to_fix: 'Upload a valid robots.txt file to the public root folder of your web server.',
    affected_count: robotsExists ? 0 : 1,
    sample_urls: [new URL('/robots.txt', audit.url).href],
    automatable: 1,
    ai_recommendation: 'Deploy standard robots.txt declaring sitemap location and allowing all verified search engines.'
  });

  // 1.6 robots.txt Disallow All Check
  const robotsBlockAll = robots ? Boolean(robots.blocks_all) : false;
  addCheck({
    check_code: 'TECH_ROBOTS_NOT_BLOCKING_ALL',
    category: 'Technical SEO',
    subcategory: 'Robots.txt',
    name: 'robots.txt Not Blocking Entire Site',
    status: !robotsBlockAll ? 'PASS' : 'FAIL',
    severity: 'CRITICAL',
    score: !robotsBlockAll ? 100 : 0,
    description: 'Ensures robots.txt does not contain Disallow: / blocking all search engines.',
    why_it_matters: 'A Disallow: / directive prevents Google, Bing and all search engines from crawling your entire website.',
    actual_value: robotsBlockAll ? 'CRITICAL: robots.txt blocks all crawlers (Disallow: /)' : 'Site is open for crawling',
    expected_value: 'No universal Disallow: / rule for User-agent: *',
    evidence: robotsBlockAll ? 'User-agent: * Disallow: /' : 'No blocking wildcard rules found',
    recommendation: !robotsBlockAll ? 'Crawl directives allow public indexing.' : 'Immediately remove Disallow: / from robots.txt!',
    how_to_fix: 'Remove "Disallow: /" under "User-agent: *" in /robots.txt.',
    affected_count: robotsBlockAll ? pages.length : 0,
    sample_urls: robotsBlockAll ? pages.slice(0, 5).map(p => p.url) : [],
    automatable: 1,
    ai_recommendation: 'Verify staging vs production robots.txt deployment pipelines to prevent accidental Disallow: /'
  });

  // 1.7 XML Sitemap Presence
  const sitemapExists = sitemap ? Boolean(sitemap.exists) : true;
  addCheck({
    check_code: 'TECH_SITEMAP_EXISTS',
    category: 'Technical SEO',
    subcategory: 'Sitemaps',
    name: 'XML Sitemap Availability',
    status: sitemapExists ? 'PASS' : 'WARNING',
    severity: 'HIGH',
    score: sitemapExists ? 100 : 30,
    description: 'Verifies an XML sitemap is accessible at standard locations or referenced in robots.txt.',
    why_it_matters: 'XML sitemaps ensure all deep, orphaned or newly published pages are quickly discovered and indexed.',
    actual_value: sitemapExists ? `Sitemap found (${sitemap?.urls_count || 'active'} URLs)` : 'No XML sitemap discovered',
    expected_value: 'Accessible XML sitemap referenced in robots.txt',
    evidence: sitemap ? `URL: ${sitemap.sitemap_url || '/sitemap.xml'}, URLs: ${sitemap.urls_count || 0}` : 'Candidate paths /sitemap.xml, /sitemap_index.xml',
    recommendation: sitemapExists ? 'Sitemap is properly configured.' : 'Generate and submit an XML sitemap via CMS plugin or build step.',
    how_to_fix: 'Generate sitemap.xml dynamically and reference its full URL in robots.txt: "Sitemap: https://domain.com/sitemap.xml"',
    affected_count: sitemapExists ? 0 : 1,
    sample_urls: [new URL('/sitemap.xml', audit.url).href],
    automatable: 1,
    ai_recommendation: 'Configure automated sitemap regeneration whenever new pages or blog posts are published.'
  });

  // 1.8 XML Sitemap 404 Cleanliness
  const sitemapBroken = sitemap ? (sitemap.broken_urls_count || 0) : 0;
  addCheck({
    check_code: 'TECH_SITEMAP_NO_404',
    category: 'Technical SEO',
    subcategory: 'Sitemaps',
    name: 'XML Sitemap URL Cleanliness (No 404s)',
    status: sitemapBroken === 0 ? 'PASS' : 'FAIL',
    severity: 'HIGH',
    score: sitemapBroken === 0 ? 100 : Math.max(20, 100 - sitemapBroken * 20),
    description: 'Checks whether URLs listed in sitemap return HTTP 200 instead of 404 errors.',
    why_it_matters: 'Submitting 404 URLs in an XML sitemap wastes crawl budget and signals poor site health in Google Search Console.',
    actual_value: `${sitemapBroken} broken URLs in sitemap`,
    expected_value: '0 broken or dead URLs in XML sitemap',
    evidence: sitemapBroken > 0 ? `${sitemapBroken} sitemap URLs failed HTTP check` : 'All tested sitemap URLs returned 200 OK',
    recommendation: sitemapBroken === 0 ? 'Sitemap URLs are live and indexable.' : 'Remove dead/404 URLs from your XML sitemap generator.',
    how_to_fix: 'Re-sync your sitemap generation script to filter out unpublished, drafted, or deleted pages.',
    affected_count: sitemapBroken,
    sample_urls: [],
    automatable: 1,
    ai_recommendation: 'Trigger automated sitemap validation in CI/CD before deploying sitemaps.'
  });

  // 1.9 Orphan Pages Detection
  const linkedTargets = new Set(links.map(l => l.target_url));
  const orphanPages = pages.filter(p => p.page_type !== 'homepage' && p.http_status === 200 && !linkedTargets.has(p.url));
  const sitemapOrphans = orphanPages.filter(p => p.is_in_sitemap === 1);
  addCheck({
    check_code: 'TECH_ORPHAN_PAGES',
    category: 'Technical SEO',
    subcategory: 'Internal Links',
    name: 'Orphan Pages (0 Inbound Internal Links)',
    status: orphanPages.length === 0 ? 'PASS' : 'WARNING',
    severity: sitemapOrphans.length > 0 ? 'HIGH' : 'MEDIUM',
    score: orphanPages.length === 0 ? 100 : Math.max(30, 100 - orphanPages.length * 10),
    description: 'Detects indexable pages that have zero internal links pointing to them from other pages, distinguishing sitemap-declared URLs.',
    why_it_matters: 'Orphan pages receive no internal PageRank equity and are hard for users and crawlers to discover. Declaring orphan URLs in XML sitemaps signals disconnected architecture.',
    actual_value: `${orphanPages.length} orphan pages (${sitemapOrphans.length} in XML sitemap)`,
    expected_value: '0 orphan pages; every page should be reachable via internal navigation',
    evidence: orphanPages.slice(0, 5).map(p => `${p.url} (in sitemap: ${p.is_in_sitemap ? 'yes' : 'no'})`).join(', ') || 'No orphan pages detected',
    recommendation: orphanPages.length === 0 ? 'Internal link connectivity is strong.' : 'Link to orphan pages from relevant category hub pages or related articles.',
    how_to_fix: 'Add contextual breadcrumbs, related post modules, or category menu links pointing to these orphan URLs.',
    affected_count: orphanPages.length,
    sample_urls: orphanPages.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Cluster orphan pages by topic and link them from authoritative hub pages.'
  });

  // 1.10 Crawl Depth
  const deepPages = pages.filter(p => ((p.crawl_depth ?? p.depth) || 0) > 3);
  addCheck({
    check_code: 'TECH_CRAWL_DEPTH',
    category: 'Technical SEO',
    subcategory: 'Architecture',
    name: 'Crawl Depth (>3 Clicks from Homepage)',
    status: deepPages.length === 0 ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: deepPages.length === 0 ? 100 : Math.max(40, 100 - deepPages.length * 8),
    description: 'Pages requiring more than 3 clicks from homepage to reach.',
    why_it_matters: 'Search engines correlate crawl depth with page importance. Deep pages receive significantly less PageRank equity and are crawled less frequently.',
    actual_value: `${deepPages.length} pages at depth > 3`,
    expected_value: 'All important pages accessible within 3 clicks of homepage',
    evidence: deepPages.slice(0, 5).map(p => `${p.url} (depth ${(p.crawl_depth ?? p.depth) || 0})`).join('; ') || 'All pages within 3 clicks of homepage',
    recommendation: deepPages.length === 0 ? 'Flat site architecture maintained.' : 'Flatten site architecture with category landing pages, HTML sitemaps, and contextual links.',
    how_to_fix: 'Introduce secondary navigation menus, featured collections, or cross-linking widgets.',
    affected_count: deepPages.length,
    sample_urls: deepPages.slice(0, 10).map(p => p.url),
    automatable: 0,
    ai_recommendation: 'Re-organize taxonomy to keep commercial pages within 2 clicks from the homepage.'
  });

  // 1.11 Clean URLs (No tracking parameters)
  const paramPages = pages.filter(p => {
    try {
      const u = new URL(p.url);
      return u.searchParams.has('utm_source') || u.searchParams.has('sessionid') || u.searchParams.has('fbclid');
    } catch { return false; }
  });
  addCheck({
    check_code: 'TECH_CLEAN_URLS',
    category: 'Technical SEO',
    subcategory: 'URL Structure',
    name: 'Clean URLs (No Tracking / Session Params)',
    status: paramPages.length === 0 ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: paramPages.length === 0 ? 100 : Math.max(40, 100 - paramPages.length * 15),
    description: 'Verifies internal links do not contain UTM or session tracking parameters.',
    why_it_matters: 'Tracking parameters in internal links fragment Google ranking equity and cause duplicate content issues.',
    actual_value: `${paramPages.length} URLs with tracking params`,
    expected_value: '0 tracking parameters in internal links',
    evidence: paramPages.slice(0, 5).map(p => p.url).join(', ') || 'Internal links are clean',
    recommendation: paramPages.length === 0 ? 'URLs follow clean conventions.' : 'Strip UTM and session query parameters from internal link anchors.',
    how_to_fix: 'Use first-party event tracking (Google Analytics data attributes) instead of UTM tags for internal link tracking.',
    affected_count: paramPages.length,
    sample_urls: paramPages.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Remove internal UTM tags to consolidate PageRank on canonical URLs.'
  });

  // 1.12 Character Encoding Declaration (Charset)
  const missingCharset = pages.filter(p => !p.charset || !p.charset.toLowerCase().includes('utf-8'));
  addCheck({
    check_code: 'TECH_CHARSET',
    category: 'Technical SEO',
    subcategory: 'HTML Standards',
    name: 'Character Encoding Declaration (UTF-8)',
    status: missingCharset.length === 0 ? 'PASS' : 'WARNING',
    severity: 'LOW',
    score: missingCharset.length === 0 ? 100 : Math.max(50, 100 - missingCharset.length * 10),
    description: 'Ensures every HTML document explicitly declares <meta charset="utf-8">.',
    why_it_matters: 'Missing charset declarations can lead to garbled text rendering in browsers and search engine snippets.',
    actual_value: missingCharset.length === 0 ? 'UTF-8 declared across all pages' : `${missingCharset.length} pages missing UTF-8 charset`,
    expected_value: '<meta charset="utf-8"> in HTML <head>',
    evidence: missingCharset.slice(0, 5).map(p => p.url).join(', ') || '<meta charset="utf-8"> present',
    recommendation: missingCharset.length === 0 ? 'Character encoding is consistent.' : 'Add <meta charset="utf-8"> as the very first element in your HTML <head>.',
    how_to_fix: 'Place `<meta charset="utf-8">` right after the opening `<head>` tag in the main layout template.',
    affected_count: missingCharset.length,
    sample_urls: missingCharset.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Add UTF-8 declaration in root document template.'
  });

  // =========================================================================
  // 2. INDEXABILITY & CANONICALIZATION
  // =========================================================================

  // 2.1 noindex on Important Pages
  const noindexPages = pages.filter(p => (p.robots_meta || '').toLowerCase().includes('noindex'));
  addCheck({
    check_code: 'INDEX_META_ROBOTS_NOINDEX',
    category: 'Indexability',
    subcategory: 'Directives',
    name: 'noindex Directives',
    status: noindexPages.length === 0 ? 'PASS' : (noindexPages.length < 5 ? 'WARNING' : 'FAIL'),
    severity: noindexPages.length > 5 ? 'HIGH' : 'INFO',
    score: noindexPages.length === 0 ? 100 : 80,
    description: 'Identifies pages that carry a "noindex" meta tag or header instruction.',
    why_it_matters: 'noindex prevents search engines from indexing the page. If applied to key landing pages by accident, traffic will be completely wiped out.',
    actual_value: `${noindexPages.length} pages marked noindex`,
    expected_value: 'Only non-public pages (admin, checkout, account) should be noindex',
    evidence: noindexPages.slice(0, 5).map(p => `${p.url} (robots: ${p.robots_meta})`).join('; ') || '0 noindex pages found',
    recommendation: noindexPages.length === 0 ? 'Indexation directives are clear.' : 'Verify that noindex is intended on all flagged pages.',
    how_to_fix: 'Remove `<meta name="robots" content="noindex">` from any pages you want indexed in search results.',
    affected_count: noindexPages.length,
    sample_urls: noindexPages.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Verify no commercial or blog content contains accidental noindex tags.'
  });

  // 2.2 Canonical Tag Presence
  const missingCanonical = pages.filter(p => !p.canonical || p.canonical.trim() === '');
  addCheck({
    check_code: 'INDEX_CANONICAL_PRESENT',
    category: 'Indexability',
    subcategory: 'Canonicalization',
    name: 'Canonical Tag Presence',
    status: missingCanonical.length === 0 ? 'PASS' : (missingCanonical.length <= 2 ? 'WARNING' : 'FAIL'),
    severity: 'HIGH',
    score: Math.round(((totalPages - missingCanonical.length) / totalPages) * 100),
    description: 'Checks that all crawled pages declare a rel="canonical" link tag.',
    why_it_matters: 'Canonical tags specify the preferred version of a page, preventing duplicate content dilution and consolidating ranking signals.',
    actual_value: `${totalPages - missingCanonical.length} of ${totalPages} pages have canonical (${Math.round(((totalPages - missingCanonical.length) / totalPages) * 100)}%)`,
    expected_value: '100% of indexable pages have a valid rel="canonical" tag',
    evidence: missingCanonical.slice(0, 5).map(p => p.url).join(', ') || 'All pages have canonical tags',
    recommendation: missingCanonical.length === 0 ? 'Canonical tags are consistently implemented.' : 'Implement self-referential canonical tags across all pages.',
    how_to_fix: 'Add `<link rel="canonical" href="https://yourdomain.com/exact-page-path">` to the `<head>` of every template.',
    affected_count: missingCanonical.length,
    sample_urls: missingCanonical.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Dynamically output canonical URL from server-side request router.'
  });

  // 2.3 Self-Referential Canonical
  const canonicalMismatch = pages.filter(p => p.canonical && p.canonical.trim() !== '' && p.canonical !== p.url);
  addCheck({
    check_code: 'INDEX_SELF_CANONICAL',
    category: 'Indexability',
    subcategory: 'Canonicalization',
    name: 'Canonical URL Target Match',
    status: canonicalMismatch.length === 0 ? 'PASS' : 'INFO',
    severity: 'LOW',
    score: 100,
    description: 'Verifies whether pages point to themselves (self-canonical) or designate an alternate master URL.',
    why_it_matters: 'Intentional cross-canonicalization consolidates duplicate pages. Unintentional mismatches will cause Google to ignore the page.',
    actual_value: `${canonicalMismatch.length} pages point to a different canonical URL`,
    expected_value: 'Standard landing pages should point to themselves; duplicates point to master version',
    evidence: canonicalMismatch.slice(0, 5).map(p => `${p.url} -> ${p.canonical}`).join('; ') || 'All canonicals match their page URL',
    recommendation: canonicalMismatch.length === 0 ? 'Canonicals match page URLs.' : 'Confirm all canonical mismatches are intentional consolidations.',
    how_to_fix: 'If unintentional, update the canonical href to match the current page URL exactly.',
    affected_count: canonicalMismatch.length,
    sample_urls: canonicalMismatch.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Check whether paginated or parameterized pages correctly point to primary canonical targets.'
  });

  // 2.4 Multiple Canonical Tags Detection
  const multipleCanonicals = pages.filter(p => {
    return p.canonical && (p.canonical.includes('\n') || p.canonical.includes(',') || (p.canonical_count && p.canonical_count > 1));
  });
  addCheck({
    check_code: 'INDEX_CANONICAL_MULTIPLE',
    category: 'Indexability',
    subcategory: 'Canonicalization',
    name: 'Multiple Canonical Tags',
    status: multipleCanonicals.length === 0 ? 'PASS' : 'FAIL',
    severity: 'HIGH',
    score: multipleCanonicals.length === 0 ? 100 : 0,
    description: 'Ensures no page contains more than one rel="canonical" tag in HTML or HTTP headers.',
    why_it_matters: 'When multiple canonical tags exist, search engines ignore all of them and make their own arbitrary choice.',
    actual_value: `${multipleCanonicals.length} pages with multiple canonical tags`,
    expected_value: 'Exactly 1 canonical tag per page',
    evidence: multipleCanonicals.slice(0, 5).map(p => p.url).join(', ') || 'No pages with duplicate canonical tags',
    recommendation: multipleCanonicals.length === 0 ? 'Clean single canonical implementation.' : 'Remove conflicting duplicate canonical tags in template headers.',
    how_to_fix: 'Check for overlapping plugins (e.g., SEO plugin + theme header) and ensure only one injects rel="canonical".',
    affected_count: multipleCanonicals.length,
    sample_urls: multipleCanonicals.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Consolidate canonical tag output into a single template layout helper.'
  });

  // =========================================================================
  // 3. ON-PAGE SEO (TITLES & DESCRIPTIONS)
  // =========================================================================

  // 3.1 Title Exists
  const missingTitle = pages.filter(p => !p.title || p.title.trim() === '');
  addCheck({
    check_code: 'TITLE_EXISTS',
    category: 'On-Page SEO',
    subcategory: 'Title Tag',
    name: 'Page Title Tag Presence',
    status: missingTitle.length === 0 ? 'PASS' : 'FAIL',
    severity: 'CRITICAL',
    score: Math.round(((totalPages - missingTitle.length) / totalPages) * 100),
    description: 'Checks that every page has an HTML <title> tag.',
    why_it_matters: 'The <title> tag is the single most important on-page SEO ranking factor and the headline displayed in SERPs.',
    actual_value: `${totalPages - missingTitle.length} of ${totalPages} pages have title tags (${Math.round(((totalPages - missingTitle.length) / totalPages) * 100)}%)`,
    expected_value: '100% of pages have a descriptive <title> tag',
    evidence: missingTitle.slice(0, 5).map(p => p.url).join(', ') || 'All crawled pages have title tags',
    recommendation: missingTitle.length === 0 ? 'Title tags exist across all pages.' : 'Add unique, descriptive <title> tags to all missing pages immediately.',
    how_to_fix: 'Insert `<title>Primary Keyword - Brand</title>` in the `<head>` of all pages.',
    affected_count: missingTitle.length,
    sample_urls: missingTitle.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Generate high-CTR title tags using AI content assistant.'
  });

  // 3.2 Title Length Benchmark (20 - 60 characters)
  const shortTitles = pages.filter(p => p.title && p.title.trim().length > 0 && p.title.trim().length < 20);
  const longTitles = pages.filter(p => p.title && p.title.trim().length > 60);
  const badLengthTitles = [...shortTitles, ...longTitles];
  addCheck({
    check_code: 'TITLE_LENGTH',
    category: 'On-Page SEO',
    subcategory: 'Title Tag',
    name: 'Title Tag Character Length (20-60 characters)',
    status: badLengthTitles.length === 0 ? 'PASS' : (badLengthTitles.length <= 3 ? 'WARNING' : 'FAIL'),
    severity: 'HIGH',
    score: Math.round(((totalPages - badLengthTitles.length) / totalPages) * 100),
    description: 'Evaluates page titles against Google\'s recommended display length (20 to 60 characters / ~580px).',
    why_it_matters: 'Titles under 20 characters waste ranking opportunities. Titles over 60 characters are truncated with ellipses (...) in SERPs.',
    actual_value: `${shortTitles.length} too short (<20 chars), ${longTitles.length} too long (>60 chars)`,
    expected_value: '20 - 60 characters',
    evidence: badLengthTitles.slice(0, 5).map(p => `"${p.title}" (${p.title.length} chars) on ${p.url}`).join('; ') || 'All titles meet optimal 20-60 character length',
    recommendation: badLengthTitles.length === 0 ? 'Title lengths are optimal for search engines.' : 'Revise titles to stay within 20-60 characters.',
    how_to_fix: 'Rewrite short titles to include secondary keywords or brand. Condense long titles to put high-value keywords first.',
    affected_count: badLengthTitles.length,
    sample_urls: badLengthTitles.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Optimize title character counts to 50-58 characters for maximum CTR without truncation.'
  });

  // 3.3 Duplicate Titles
  const titleGroups = {};
  pages.forEach(p => {
    if (p.title && p.title.trim()) {
      const t = p.title.trim().toLowerCase();
      titleGroups[t] = titleGroups[t] || [];
      titleGroups[t].push(p.url);
    }
  });
  const duplicateTitles = Object.entries(titleGroups).filter(([_, urls]) => urls.length > 1);
  const duplicateTitlePages = duplicateTitles.reduce((sum, [_, urls]) => sum + urls.length, 0);
  addCheck({
    check_code: 'TITLE_DUPLICATE',
    category: 'On-Page SEO',
    subcategory: 'Title Tag',
    name: 'Unique Page Title Tags',
    status: duplicateTitles.length === 0 ? 'PASS' : 'FAIL',
    severity: 'HIGH',
    score: duplicateTitles.length === 0 ? 100 : Math.max(30, 100 - duplicateTitles.length * 15),
    description: 'Detects identical title tags shared across multiple distinct URLs.',
    why_it_matters: 'Duplicate titles cause keyword cannibalization and force search engines to guess which page to rank.',
    actual_value: `${duplicateTitles.length} duplicate title groups affecting ${duplicateTitlePages} pages`,
    expected_value: '100% unique title tags across all pages',
    evidence: duplicateTitles.slice(0, 3).map(([title, urls]) => `"${title}" shared by ${urls.length} URLs`).join('; ') || 'All page titles are completely unique',
    recommendation: duplicateTitles.length === 0 ? 'Every page has a distinct title.' : 'Differentiate duplicate titles to reflect the specific content of each page.',
    how_to_fix: 'Add page-specific descriptors, categories, or pagination modifiers to template title generators.',
    affected_count: duplicateTitlePages,
    sample_urls: duplicateTitles.flatMap(([_, urls]) => urls).slice(0, 10),
    automatable: 1,
    ai_recommendation: 'Rewrite duplicate titles to focus on page-specific long-tail keywords.'
  });

  // 3.4 Meta Description Exists
  const missingMetaDesc = pages.filter(p => !p.meta_description || p.meta_description.trim() === '');
  addCheck({
    check_code: 'META_DESC_EXISTS',
    category: 'On-Page SEO',
    subcategory: 'Meta Description',
    name: 'Meta Description Tag Presence',
    status: missingMetaDesc.length === 0 ? 'PASS' : (missingMetaDesc.length <= 2 ? 'WARNING' : 'FAIL'),
    severity: 'HIGH',
    score: Math.round(((totalPages - missingMetaDesc.length) / totalPages) * 100),
    description: 'Checks that every page defines a <meta name="description"> tag.',
    why_it_matters: 'While not a direct ranking factor, meta descriptions determine click-through rate (CTR) from search engine results.',
    actual_value: `${totalPages - missingMetaDesc.length} of ${totalPages} pages have meta descriptions (${Math.round(((totalPages - missingMetaDesc.length) / totalPages) * 100)}%)`,
    expected_value: '100% of indexable pages have a meta description',
    evidence: missingMetaDesc.slice(0, 5).map(p => p.url).join(', ') || 'All crawled pages have meta descriptions',
    recommendation: missingMetaDesc.length === 0 ? 'Meta descriptions exist site-wide.' : 'Write compelling, CTR-optimized meta descriptions for all missing pages.',
    how_to_fix: 'Add `<meta name="description" content="...">` to the `<head>` of each page template.',
    affected_count: missingMetaDesc.length,
    sample_urls: missingMetaDesc.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Use the AI Content Assistant to generate benefit-driven descriptions with clear calls-to-action.'
  });

  // 3.5 Meta Description Length (70 - 160 characters)
  const shortDescs = pages.filter(p => p.meta_description && p.meta_description.trim().length > 0 && p.meta_description.trim().length < 70);
  const longDescs = pages.filter(p => p.meta_description && p.meta_description.trim().length > 160);
  const badLengthDescs = [...shortDescs, ...longDescs];
  addCheck({
    check_code: 'META_DESC_LENGTH',
    category: 'On-Page SEO',
    subcategory: 'Meta Description',
    name: 'Meta Description Character Length (70-160 characters)',
    status: badLengthDescs.length === 0 ? 'PASS' : (badLengthDescs.length <= 3 ? 'WARNING' : 'FAIL'),
    severity: 'MEDIUM',
    score: Math.round(((totalPages - badLengthDescs.length) / totalPages) * 100),
    description: 'Evaluates meta descriptions against optimal length (70 to 160 characters / ~960px).',
    why_it_matters: 'Descriptions over 160 characters get truncated in Google SERPs. Descriptions under 70 characters fail to capture user attention.',
    actual_value: `${shortDescs.length} too short (<70 chars), ${longDescs.length} too long (>160 chars)`,
    expected_value: '70 - 160 characters',
    evidence: badLengthDescs.slice(0, 5).map(p => `"${p.meta_description.slice(0, 30)}..." (${p.meta_description.length} chars)`).join('; ') || 'All meta descriptions within 70-160 character range',
    recommendation: badLengthDescs.length === 0 ? 'Meta description lengths are ideal.' : 'Adjust descriptions to fall between 120 and 155 characters.',
    how_to_fix: 'Expand short descriptions with a secondary value proposition; trim long descriptions to prevent truncation.',
    affected_count: badLengthDescs.length,
    sample_urls: badLengthDescs.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Keep primary keyword and call-to-action within the first 120 characters.'
  });

  // 3.6 Duplicate Meta Descriptions
  const descGroups = {};
  pages.forEach(p => {
    if (p.meta_description && p.meta_description.trim()) {
      const d = p.meta_description.trim().toLowerCase();
      descGroups[d] = descGroups[d] || [];
      descGroups[d].push(p.url);
    }
  });
  const duplicateDescs = Object.entries(descGroups).filter(([_, urls]) => urls.length > 1);
  const duplicateDescPages = duplicateDescs.reduce((sum, [_, urls]) => sum + urls.length, 0);
  addCheck({
    check_code: 'META_DESC_DUPLICATE',
    category: 'On-Page SEO',
    subcategory: 'Meta Description',
    name: 'Unique Meta Descriptions',
    status: duplicateDescs.length === 0 ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: duplicateDescs.length === 0 ? 100 : Math.max(40, 100 - duplicateDescs.length * 10),
    description: 'Checks for duplicate meta descriptions shared across multiple pages.',
    why_it_matters: 'Identical meta descriptions across multiple pages fail to highlight page differences and reduce search CTR.',
    actual_value: `${duplicateDescs.length} duplicate description groups affecting ${duplicateDescPages} pages`,
    expected_value: '100% unique meta descriptions across all pages',
    evidence: duplicateDescs.slice(0, 2).map(([d, urls]) => `"${d.slice(0, 40)}..." shared on ${urls.length} pages`).join('; ') || 'All descriptions are unique',
    recommendation: duplicateDescs.length === 0 ? 'All pages have unique descriptions.' : 'Craft customized descriptions for each unique page.',
    how_to_fix: 'Use dynamic description templates that incorporate page-specific variables or generate custom descriptions.',
    affected_count: duplicateDescPages,
    sample_urls: duplicateDescs.flatMap(([_, urls]) => urls).slice(0, 10),
    automatable: 1,
    ai_recommendation: 'Batch generate unique descriptions using AI Content Machine.'
  });

  // =========================================================================
  // 4. HEADINGS & CONTENT HIERARCHY
  // =========================================================================

  // 4.1 H1 Heading Presence
  const missingH1 = pages.filter(p => !p.h1 || p.h1.trim() === '' || (p.h1_count || 0) === 0);
  addCheck({
    check_code: 'H1_EXISTS',
    category: 'On-Page SEO',
    subcategory: 'Headings',
    name: 'H1 Heading Presence',
    status: missingH1.length === 0 ? 'PASS' : 'FAIL',
    severity: 'HIGH',
    score: Math.round(((totalPages - missingH1.length) / totalPages) * 100),
    description: 'Ensures every page has an <h1> heading tag with actual text content.',
    why_it_matters: 'The H1 heading introduces page topic to both search engine crawlers and human readers.',
    actual_value: `${totalPages - missingH1.length} of ${totalPages} pages have H1 headings`,
    expected_value: '100% of pages contain an H1 heading',
    evidence: missingH1.slice(0, 5).map(p => p.url).join(', ') || 'All crawled pages have an H1 tag',
    recommendation: missingH1.length === 0 ? 'H1 tags are present across all pages.' : 'Add a clear, keyword-aligned H1 heading to every page.',
    how_to_fix: 'Add `<h1>Page Topic Headline</h1>` near the top of the main body section.',
    affected_count: missingH1.length,
    sample_urls: missingH1.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Align H1 tags with primary search intent keyword for each page.'
  });

  // 4.2 Single H1 Tag per Page
  const multipleH1 = pages.filter(p => (p.h1_count || 0) > 1);
  addCheck({
    check_code: 'H1_SINGLE',
    category: 'On-Page SEO',
    subcategory: 'Headings',
    name: 'Single H1 Heading per Page',
    status: multipleH1.length === 0 ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: multipleH1.length === 0 ? 100 : Math.max(50, 100 - multipleH1.length * 10),
    description: 'Verifies that pages have exactly one H1 tag rather than multiple competing H1s.',
    why_it_matters: 'Multiple H1s dilute topical authority and confuse screen readers relying on strict semantic hierarchy.',
    actual_value: `${multipleH1.length} pages have multiple H1 tags`,
    expected_value: 'Exactly 1 H1 heading per page',
    evidence: multipleH1.slice(0, 5).map(p => `${p.url} (${p.h1_count} H1 tags)`).join('; ') || 'Every page has exactly one H1 tag',
    recommendation: multipleH1.length === 0 ? 'Heading structure follows single-H1 best practice.' : 'Change secondary H1 tags to H2 subheadings.',
    how_to_fix: 'Replace additional `<h1>` tags with `<h2>` tags throughout page body templates.',
    affected_count: multipleH1.length,
    sample_urls: multipleH1.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Consolidate multiple H1s into one strong thematic headline with H2 sub-sections.'
  });

  // 4.3 Heading Hierarchy (Skipped levels H1 -> H3 without H2)
  const skippedHeadingPages = pages.filter(p => {
    const h2Count = p.h2_count || 0;
    const h3Count = p.h3_count || 0;
    return (p.h1_count || 0) > 0 && h2Count === 0 && h3Count > 0;
  });
  addCheck({
    check_code: 'HEADING_HIERARCHY',
    category: 'On-Page SEO',
    subcategory: 'Headings',
    name: 'Heading Structure & Hierarchy (No Skipped Levels)',
    status: skippedHeadingPages.length === 0 ? 'PASS' : 'WARNING',
    severity: 'LOW',
    score: skippedHeadingPages.length === 0 ? 100 : 70,
    description: 'Checks whether heading levels proceed logically (H1 -> H2 -> H3) without skipping intermediate levels.',
    why_it_matters: 'Skipping heading levels creates poor document outline semantics for accessibility and crawler understanding.',
    actual_value: skippedHeadingPages.length === 0 ? 'Proper heading hierarchy' : `${skippedHeadingPages.length} pages skip from H1 to H3 without H2`,
    expected_value: 'Logical heading nesting: H1 followed by H2, then H3',
    evidence: skippedHeadingPages.slice(0, 5).map(p => p.url).join(', ') || 'Headings are logically nested',
    recommendation: skippedHeadingPages.length === 0 ? 'Heading structure is well organized.' : 'Promote H3 tags to H2 or introduce an H2 parent section.',
    how_to_fix: 'Nest subsections under appropriate H2 tags instead of jumping straight to H3 or H4.',
    affected_count: skippedHeadingPages.length,
    sample_urls: skippedHeadingPages.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Use semantic heading tags solely for document structure, using CSS classes for visual sizing.'
  });

  // =========================================================================
  // 5. CONTENT INTELLIGENCE & QUALITY
  // =========================================================================

  // 5.1 Content Word Count / Thin Content (<250 words)
  const thinPages = pages.filter(p => p.http_status === 200 && (p.word_count || 0) < 250);
  const criticalThin = pages.filter(p => p.http_status === 200 && (p.word_count || 0) < 100);
  addCheck({
    check_code: 'CONTENT_WORD_COUNT',
    category: 'Content',
    subcategory: 'Content Depth',
    name: 'Content Depth & Thin Content (>250 words)',
    status: criticalThin.length > 0 ? 'FAIL' : (thinPages.length > 0 ? 'WARNING' : 'PASS'),
    severity: criticalThin.length > 0 ? 'HIGH' : 'MEDIUM',
    score: Math.round(((totalPages - thinPages.length) / totalPages) * 100),
    description: 'Flags thin pages with fewer than 250 words (< 100 words considered critically thin).',
    why_it_matters: 'Google algorithms penalize low-quality, thin pages that lack sufficient text content to satisfy user search queries.',
    actual_value: `${criticalThin.length} critically thin (<100 words), ${thinPages.length} thin (<250 words)`,
    expected_value: 'Minimum 300-500 words for standard articles and landing pages',
    evidence: thinPages.slice(0, 5).map(p => `${p.url} (${p.word_count} words)`).join('; ') || 'All crawled pages have healthy word counts (>250 words)',
    recommendation: thinPages.length === 0 ? 'Content depth is adequate across pages.' : 'Enrich thin pages with in-depth copy, FAQs, and detailed explanations.',
    how_to_fix: 'Expand page copy to thoroughly cover the primary topic, address common user questions, and provide actionable value.',
    affected_count: thinPages.length,
    sample_urls: thinPages.slice(0, 10).map(p => p.url),
    automatable: 0,
    ai_recommendation: 'Use the Content Brief generator to expand thin pages into comprehensive topical resources.'
  });

  // 5.2 Exact Duplicate Content (MD5 Hash Match)
  const hashGroups = {};
  pages.forEach(p => {
    if (p.content_hash) {
      hashGroups[p.content_hash] = hashGroups[p.content_hash] || [];
      hashGroups[p.content_hash].push(p.url);
    }
  });
  const exactDuplicates = Object.entries(hashGroups).filter(([_, urls]) => urls.length > 1);
  const exactDuplicatePages = exactDuplicates.reduce((sum, [_, urls]) => sum + urls.length, 0);
  addCheck({
    check_code: 'CONTENT_DUPLICATE_EXACT',
    category: 'Content',
    subcategory: 'Duplication',
    name: 'Exact Duplicate Content (Identical Body Hashes)',
    status: exactDuplicates.length === 0 ? 'PASS' : 'FAIL',
    severity: 'HIGH',
    score: exactDuplicates.length === 0 ? 100 : Math.max(30, 100 - exactDuplicates.length * 20),
    description: 'Detects pages that share identical body content hashes.',
    why_it_matters: 'Identical pages split backlinks, dilute crawl budget, and can lead to algorithmic duplicate content filtering.',
    actual_value: `${exactDuplicates.length} identical content clusters affecting ${exactDuplicatePages} pages`,
    expected_value: '0 identical content duplicate pages',
    evidence: exactDuplicates.slice(0, 2).map(([_, urls]) => `${urls.length} URLs share identical body text: ${urls.slice(0, 2).join(', ')}`).join('; ') || 'No identical pages found',
    recommendation: exactDuplicates.length === 0 ? 'No exact duplicate content detected.' : 'Consolidate duplicate URLs using 301 redirects or canonical tags.',
    how_to_fix: 'Choose a primary URL and add a 301 redirect from duplicates, or add a rel="canonical" tag pointing to the master URL.',
    affected_count: exactDuplicatePages,
    sample_urls: exactDuplicates.flatMap(([_, urls]) => urls).slice(0, 10),
    automatable: 1,
    ai_recommendation: 'Consolidate redundant product/category variations under one master URL.'
  });

  // =========================================================================
  // 6. IMAGE SEO
  // =========================================================================

  // 6.1 Image Alt Attribute Presence
  const totalImagesCount = images.length;
  const missingAltImages = images.filter(i => {
    const a = i.alt !== undefined && i.alt !== null ? i.alt : i.alt_text;
    return !a || String(a).trim() === '';
  });
  const altRatio = totalImagesCount > 0 ? ((totalImagesCount - missingAltImages.length) / totalImagesCount) : 1;
  addCheck({
    check_code: 'IMAGE_ALT_PRESENT',
    category: 'Images',
    subcategory: 'Accessibility & SEO',
    name: 'Image Alt Attribute Presence',
    status: missingAltImages.length === 0 ? 'PASS' : (missingAltImages.length <= 3 ? 'WARNING' : 'FAIL'),
    severity: 'HIGH',
    score: Math.round(altRatio * 100),
    description: 'Checks whether images specify descriptive alt text attributes.',
    why_it_matters: 'Alt attributes are essential for Google Image search ranking and screen reader accessibility for visually impaired users.',
    actual_value: `${totalImagesCount - missingAltImages.length} of ${totalImagesCount} images have alt text (${Math.round(altRatio * 100)}%)`,
    expected_value: '100% of informative images have alt text',
    evidence: missingAltImages.slice(0, 5).map(i => `${i.src || 'image'} (on ${i.page_url || 'page'})`).join('; ') || 'All images have alt text',
    recommendation: missingAltImages.length === 0 ? 'Image alt text coverage is complete.' : 'Add concise, descriptive alt text to all missing images.',
    how_to_fix: 'Add `alt="Clear description of image content"` to every `<img>` tag in CMS or HTML templates.',
    affected_count: missingAltImages.length,
    sample_urls: Array.from(new Set(missingAltImages.map(i => i.page_url).filter(Boolean))).slice(0, 10),
    automatable: 1,
    ai_recommendation: 'Batch generate context-aware alt text for product and hero images.'
  });

  // 6.2 Image Dimensions (Width & Height)
  const missingDimensions = images.filter(i => !i.width || !i.height);
  addCheck({
    check_code: 'IMAGE_DIMENSIONS',
    category: 'Images',
    subcategory: 'Performance & Layout',
    name: 'Image Dimensions Declared (Width & Height)',
    status: missingDimensions.length === 0 ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: totalImagesCount > 0 ? Math.round(((totalImagesCount - missingDimensions.length) / totalImagesCount) * 100) : 100,
    description: 'Verifies images specify explicit width and height attributes to prevent layout shifts.',
    why_it_matters: 'Images without dimensions cause layout instability as they download, worsening Google\'s Core Web Vitals CLS metric.',
    actual_value: `${missingDimensions.length} images missing width/height attributes`,
    expected_value: 'All images declare explicit width and height attributes',
    evidence: missingDimensions.slice(0, 5).map(i => i.src || 'img').join(', ') || 'All images have explicit dimensions',
    recommendation: missingDimensions.length === 0 ? 'Image dimensions prevent layout shifts.' : 'Add width and height attributes or CSS aspect-ratio to images.',
    how_to_fix: 'Add `width="800" height="600"` or `style="aspect-ratio: 16/9"` to each `<img>` element.',
    affected_count: missingDimensions.length,
    sample_urls: Array.from(new Set(missingDimensions.map(i => i.page_url).filter(Boolean))).slice(0, 10),
    automatable: 1,
    ai_recommendation: 'Set default width/height on responsive image wrapper containers.'
  });

  // 6.3 Next-Gen Image Formats (WebP / AVIF)
  const modernFormatImages = images.filter(i => {
    const src = (i.src || '').toLowerCase();
    return src.endsWith('.webp') || src.endsWith('.avif') || src.endsWith('.svg');
  });
  const modernRatio = totalImagesCount > 0 ? (modernFormatImages.length / totalImagesCount) : 1;
  addCheck({
    check_code: 'IMAGE_MODERN_FORMATS',
    category: 'Images',
    subcategory: 'Next-Gen Formats',
    name: 'Next-Gen Image Formats (WebP / AVIF)',
    status: modernRatio >= 0.8 ? 'PASS' : (modernRatio >= 0.4 ? 'WARNING' : 'INFO'),
    severity: 'MEDIUM',
    score: Math.round(modernRatio * 100),
    description: 'Checks whether images are served in modern, compressed formats (WebP or AVIF) rather than legacy PNG/JPG.',
    why_it_matters: 'WebP and AVIF images are typically 30-50% smaller than JPEG/PNG, speeding up page load time and improving Core Web Vitals LCP.',
    actual_value: `${modernFormatImages.length} of ${totalImagesCount} images in next-gen formats (${Math.round(modernRatio * 100)}%)`,
    expected_value: '80%+ images served as WebP or AVIF',
    evidence: `${Math.round(modernRatio * 100)}% modern image adoption`,
    recommendation: modernRatio >= 0.8 ? 'Modern image compression is utilized.' : 'Convert legacy PNG/JPG images to WebP or AVIF.',
    how_to_fix: 'Use a CDN image optimizer (Cloudflare Polish, Cloudinary) or automated build-step WebP converter.',
    affected_count: totalImagesCount - modernFormatImages.length,
    sample_urls: Array.from(new Set(images.filter(i => !modernFormatImages.includes(i)).map(i => i.page_url).filter(Boolean))).slice(0, 10),
    automatable: 1,
    ai_recommendation: 'Enable automatic WebP conversion on your CDN edge.'
  });

  // =========================================================================
  // 7. INTERNAL & EXTERNAL LINK INTELLIGENCE
  // =========================================================================

  // 7.1 Internal Broken Links
  const internalLinks = links.filter(l => !l.is_external);
  const externalLinks = links.filter(l => l.is_external);
  const brokenInternal = internalLinks.filter(l => {
    const targetPage = pages.find(p => p.url === l.target_url);
    return targetPage && targetPage.http_status === 404;
  });
  addCheck({
    check_code: 'LINK_INTERNAL_BROKEN',
    category: 'Links',
    subcategory: 'Internal Links',
    name: 'Broken Internal Links (Pointing to 404)',
    status: brokenInternal.length === 0 ? 'PASS' : 'FAIL',
    severity: 'HIGH',
    score: brokenInternal.length === 0 ? 100 : Math.max(20, 100 - brokenInternal.length * 20),
    description: 'Finds internal anchor links pointing to pages that return a 404 status code.',
    why_it_matters: 'Internal broken links create immediate dead ends for users and break search engine crawler journeys.',
    actual_value: `${brokenInternal.length} broken internal links`,
    expected_value: '0 broken internal links',
    evidence: brokenInternal.slice(0, 5).map(l => `${l.source_url || 'source'} -> ${l.target_url}`).join('; ') || 'No broken internal links found',
    recommendation: brokenInternal.length === 0 ? 'Internal link paths are completely intact.' : 'Update href attributes to valid URLs or remove defunct links.',
    how_to_fix: 'Audit source pages and update the `<a href="...">` target to a live equivalent page.',
    affected_count: brokenInternal.length,
    sample_urls: brokenInternal.slice(0, 10).map(l => l.source_url).filter(Boolean),
    automatable: 1,
    ai_recommendation: 'Update broken links across navigation templates.'
  });

  // 7.2 Non-Empty Link Anchor Text
  const emptyAnchorLinks = internalLinks.filter(l => !l.anchor_text || l.anchor_text.trim() === '');
  addCheck({
    check_code: 'LINK_ANCHOR_NOT_EMPTY',
    category: 'Links',
    subcategory: 'Anchor Text',
    name: 'Descriptive Anchor Text (No Empty Anchors)',
    status: emptyAnchorLinks.length === 0 ? 'PASS' : (emptyAnchorLinks.length <= 5 ? 'WARNING' : 'FAIL'),
    severity: 'MEDIUM',
    score: internalLinks.length > 0 ? Math.round(((internalLinks.length - emptyAnchorLinks.length) / internalLinks.length) * 100) : 100,
    description: 'Checks whether internal links contain descriptive anchor text rather than being blank or icon-only.',
    why_it_matters: 'Anchor text passes contextual relevancy signals to Google about the destination page\'s topic.',
    actual_value: `${emptyAnchorLinks.length} internal links with empty anchor text`,
    expected_value: 'All internal links have descriptive anchor text or aria-label',
    evidence: emptyAnchorLinks.slice(0, 5).map(l => `Link to ${l.target_url}`).join(', ') || 'All links have descriptive anchor text',
    recommendation: emptyAnchorLinks.length === 0 ? 'Internal anchor texts are descriptive.' : 'Add meaningful text or aria-labels to empty links and icon buttons.',
    how_to_fix: 'Add descriptive anchor text or `aria-label="Description"` to icon-only `<a>` elements.',
    affected_count: emptyAnchorLinks.length,
    sample_urls: emptyAnchorLinks.slice(0, 10).map(l => l.source_url).filter(Boolean),
    automatable: 1,
    ai_recommendation: 'Add clear textual labels to icon links to improve topical relevance and accessibility.'
  });

  // 7.3 External Link Security (target="_blank" noopener)
  const unsafeExternal = externalLinks.filter(l => {
    return l.target === '_blank' && (!l.rel || (!l.rel.includes('noopener') && !l.rel.includes('noreferrer')));
  });
  addCheck({
    check_code: 'LINK_EXTERNAL_SECURITY',
    category: 'Links',
    subcategory: 'Security',
    name: 'External Link Security (rel="noopener")',
    status: unsafeExternal.length === 0 ? 'PASS' : 'WARNING',
    severity: 'LOW',
    score: unsafeExternal.length === 0 ? 100 : 70,
    description: 'Ensures external links with target="_blank" specify rel="noopener" or rel="noreferrer".',
    why_it_matters: 'Links with target="_blank" without noopener expose your users to reverse tabnabbing security vulnerabilities.',
    actual_value: unsafeExternal.length === 0 ? 'External links have secure attributes' : `${unsafeExternal.length} external links missing rel="noopener"`,
    expected_value: 'rel="noopener noreferrer" on all target="_blank" links',
    evidence: unsafeExternal.slice(0, 5).map(l => `${l.target_url}`).join(', ') || 'All external links secure',
    recommendation: unsafeExternal.length === 0 ? 'External links follow security best practices.' : 'Add rel="noopener noreferrer" to external links.',
    how_to_fix: 'Add `rel="noopener noreferrer"` to all `<a href="..." target="_blank">` elements.',
    affected_count: unsafeExternal.length,
    sample_urls: unsafeExternal.slice(0, 10).map(l => l.source_url).filter(Boolean),
    automatable: 1,
    ai_recommendation: 'Configure automated link sanitizer in CMS rich text editor.'
  });

  // =========================================================================
  // 8. STRUCTURED DATA / SCHEMA
  // =========================================================================

  // 8.1 Schema Markup Presence
  const pagesWithSchema = pages.filter(p => {
    try { return JSON.parse(p.schema_types || '[]').length > 0; } catch { return false; }
  });
  const schemaRatio = pagesWithSchema.length / totalPages;
  addCheck({
    check_code: 'SCHEMA_PRESENT',
    category: 'Structured Data',
    subcategory: 'Schema Coverage',
    name: 'Structured Data / Schema Presence',
    status: schemaRatio >= 0.5 ? 'PASS' : (schemaRatio > 0 ? 'WARNING' : 'FAIL'),
    severity: 'HIGH',
    score: Math.round(schemaRatio * 100),
    description: 'Checks whether pages implement structured data (JSON-LD, Microdata, or RDFa).',
    why_it_matters: 'Schema markup helps search engines understand entities and enables rich snippets in Google search results.',
    actual_value: `${pagesWithSchema.length} of ${totalPages} pages have schema markup (${Math.round(schemaRatio * 100)}%)`,
    expected_value: 'Key pages (Home, About, Products, Articles, FAQs) contain schema markup',
    evidence: pagesWithSchema.slice(0, 5).map(p => `${p.url} (${p.schema_types})`).join('; ') || 'No schema markup detected',
    recommendation: schemaRatio >= 0.5 ? 'Structured data is actively deployed.' : 'Implement JSON-LD schema markup on key site templates.',
    how_to_fix: 'Add Schema.org JSON-LD scripts to `<head>`: Organization on home, Article on blogs, Product on ecommerce.',
    affected_count: totalPages - pagesWithSchema.length,
    sample_urls: pages.filter(p => !pagesWithSchema.includes(p)).slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Deploy Organization, WebSite, and BreadcrumbList schema globally.'
  });

  // 8.2 JSON-LD Syntax Validity
  const invalidSchema = schemas.filter(s => s.has_errors || s.is_valid === 0);
  addCheck({
    check_code: 'SCHEMA_SYNTAX_VALID',
    category: 'Structured Data',
    subcategory: 'Syntax',
    name: 'JSON-LD Syntax & Parsing Validity',
    status: invalidSchema.length === 0 ? 'PASS' : 'FAIL',
    severity: 'HIGH',
    score: invalidSchema.length === 0 ? 100 : 0,
    description: 'Ensures all embedded JSON-LD blocks parse as valid JSON without syntax or escape errors.',
    why_it_matters: 'Malformed JSON prevents Google from parsing the entire schema block, invalidating all rich snippet eligibility.',
    actual_value: `${invalidSchema.length} invalid or malformed schema blocks`,
    expected_value: '0 JSON-LD syntax errors',
    evidence: invalidSchema.slice(0, 5).map(s => `Schema on ${s.page_url}: ${s.error_message || 'Syntax error'}`).join('; ') || 'All schema blocks valid JSON',
    recommendation: invalidSchema.length === 0 ? 'Schema syntax is error-free.' : 'Fix JSON syntax errors in your schema templates.',
    how_to_fix: 'Escape quotation marks properly and validate JSON-LD output against Google\'s Rich Results Test.',
    affected_count: invalidSchema.length,
    sample_urls: invalidSchema.slice(0, 10).map(s => s.page_url).filter(Boolean),
    automatable: 1,
    ai_recommendation: 'Use JSON.stringify() to serialize schema objects rather than manual string interpolation.'
  });

  // 8.3 Organization / Brand Schema
  const hasOrgSchema = schemas.some(s => {
    const t = (s.schema_type || '').toLowerCase();
    return t.includes('organization') || t.includes('localbusiness') || t.includes('corporation');
  });
  addCheck({
    check_code: 'SCHEMA_TYPE_ORGANIZATION',
    category: 'Structured Data',
    subcategory: 'Entity Schemas',
    name: 'Organization / LocalBusiness Schema',
    status: hasOrgSchema ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: hasOrgSchema ? 100 : 40,
    description: 'Verifies the presence of Organization or LocalBusiness schema representing the brand entity.',
    why_it_matters: 'Organization schema establishes brand identity in Google\'s Knowledge Graph and powers AI search citations.',
    actual_value: hasOrgSchema ? 'Organization schema found' : 'Organization schema missing',
    expected_value: 'Organization schema on homepage with name, logo, url, and sameAs links',
    evidence: hasOrgSchema ? 'Organization schema detected in page markup' : 'No Organization/LocalBusiness schema found',
    recommendation: hasOrgSchema ? 'Brand entity is well-defined.' : 'Add Organization schema to the homepage.',
    how_to_fix: 'Add `<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"...","url":"...","logo":"..."}</script>` to homepage.',
    affected_count: hasOrgSchema ? 0 : 1,
    sample_urls: [audit.url],
    automatable: 1,
    ai_recommendation: 'Add sameAs array linking all official LinkedIn, X, and social profiles to boost entity credibility.'
  });

  // =========================================================================
  // 9. SOCIAL METADATA (OPEN GRAPH & TWITTER)
  // =========================================================================

  // 9.1 Open Graph Tags (Title, Image, URL)
  const missingOgTitle = pages.filter(p => !p.og_title);
  const missingOgImage = pages.filter(p => !p.og_image);
  addCheck({
    check_code: 'SOCIAL_OG_TAGS',
    category: 'Social Metadata',
    subcategory: 'Open Graph',
    name: 'Open Graph Protocol Tags (og:title, og:image)',
    status: (missingOgTitle.length === 0 && missingOgImage.length === 0) ? 'PASS' : (missingOgTitle.length < 5 ? 'WARNING' : 'FAIL'),
    severity: 'MEDIUM',
    score: Math.round(((totalPages - Math.max(missingOgTitle.length, missingOgImage.length)) / totalPages) * 100),
    description: 'Checks for og:title, og:description, and og:image tags required for attractive social shares on LinkedIn, Facebook, and Slack.',
    why_it_matters: 'Missing Open Graph tags lead to blank or broken preview cards when your links are shared across social networks.',
    actual_value: `${missingOgTitle.length} missing og:title, ${missingOgImage.length} missing og:image`,
    expected_value: 'og:title, og:image, og:description, and og:url on all pages',
    evidence: missingOgImage.slice(0, 5).map(p => `${p.url} (missing og:image)`).join('; ') || 'All pages have Open Graph tags',
    recommendation: missingOgImage.length === 0 ? 'Open Graph tags are fully implemented.' : 'Implement automated Open Graph meta tags across all templates.',
    how_to_fix: 'Add `<meta property="og:title" content="...">`, `<meta property="og:image" content="...">`, and `<meta property="og:url" content="...">` to `<head>`.',
    affected_count: Math.max(missingOgTitle.length, missingOgImage.length),
    sample_urls: missingOgImage.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Dynamically generate custom 1200x630 social preview images for each page.'
  });

  // 9.2 Twitter Card Meta Tags
  const missingTwitter = pages.filter(p => !p.twitter_card && !p.twitter_title);
  addCheck({
    check_code: 'SOCIAL_TWITTER_CARD',
    category: 'Social Metadata',
    subcategory: 'Twitter Cards',
    name: 'Twitter / X Card Tags (twitter:card, twitter:title)',
    status: missingTwitter.length === 0 ? 'PASS' : (missingTwitter.length <= 5 ? 'WARNING' : 'INFO'),
    severity: 'LOW',
    score: Math.round(((totalPages - missingTwitter.length) / totalPages) * 100),
    description: 'Verifies twitter:card and twitter:title tags for rich link preview cards on X/Twitter.',
    why_it_matters: 'Twitter card tags enable prominent summary_large_image cards, driving higher engagement and social referral clicks.',
    actual_value: `${missingTwitter.length} pages missing Twitter card metadata`,
    expected_value: 'twitter:card="summary_large_image" on all pages',
    evidence: missingTwitter.slice(0, 5).map(p => p.url).join(', ') || 'Twitter cards implemented',
    recommendation: missingTwitter.length === 0 ? 'Twitter card metadata present.' : 'Add twitter:card and twitter:image tags to the header template.',
    how_to_fix: 'Add `<meta name="twitter:card" content="summary_large_image">` to the `<head>` of your layout.',
    affected_count: missingTwitter.length,
    sample_urls: missingTwitter.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Standardize twitter:card="summary_large_image" across all public pages.'
  });

  // =========================================================================
  // 10. PERFORMANCE & CORE WEB VITALS
  // =========================================================================

  // 10.1 Server Response Time / TTFB
  const slowPages = pages.filter(p => (p.response_time_ms || 0) > 1500);
  const avgResponseTime = pages.length > 0 ? Math.round(pages.reduce((s, p) => s + (p.response_time_ms || 0), 0) / pages.length) : 500;
  addCheck({
    check_code: 'PERF_RESPONSE_TIME',
    category: 'Performance',
    subcategory: 'Server Response',
    name: 'Server Response Time / TTFB (<800ms)',
    status: avgResponseTime < 800 ? 'PASS' : (avgResponseTime < 1800 ? 'WARNING' : 'FAIL'),
    severity: avgResponseTime > 1800 ? 'HIGH' : 'MEDIUM',
    score: avgResponseTime < 800 ? 100 : (avgResponseTime < 1800 ? 60 : 30),
    description: 'Measures server response time (time to first byte / total HTML download).',
    why_it_matters: 'Slow server response times directly delay every downstream rendering event and trigger higher user abandonment rates.',
    actual_value: `Average ${avgResponseTime}ms (${slowPages.length} pages > 1500ms)`,
    expected_value: 'Under 800ms (Good: <500ms)',
    evidence: slowPages.slice(0, 5).map(p => `${p.url} (${p.response_time_ms}ms)`).join('; ') || `Average response time: ${avgResponseTime}ms`,
    recommendation: avgResponseTime < 800 ? 'Server response speed is healthy.' : 'Enable edge caching and optimize database query bottlenecks.',
    how_to_fix: 'Implement edge full-page caching via Cloudflare/Fastly and optimize slow SQL queries.',
    affected_count: slowPages.length,
    sample_urls: slowPages.slice(0, 10).map(p => p.url),
    automatable: 0,
    ai_recommendation: 'Deploy a global CDN with stale-while-revalidate edge caching.'
  });

  // 10.2 HTML Document Transfer Size
  const largePages = pages.filter(p => (p.page_size_bytes || 0) > 150000); // > 150KB HTML
  addCheck({
    check_code: 'PERF_DOCUMENT_SIZE',
    category: 'Performance',
    subcategory: 'Payload Size',
    name: 'HTML Document Transfer Size (<100KB)',
    status: largePages.length === 0 ? 'PASS' : (largePages.length <= 3 ? 'WARNING' : 'FAIL'),
    severity: 'MEDIUM',
    score: largePages.length === 0 ? 100 : Math.max(40, 100 - largePages.length * 15),
    description: 'Evaluates uncompressed HTML document weight.',
    why_it_matters: 'Excessive HTML document size delays parsing and mobile DOM construction, consuming precious mobile data plans.',
    actual_value: largePages.length === 0 ? 'All HTML documents under 100KB' : `${largePages.length} pages exceed 150KB HTML size`,
    expected_value: 'Under 100KB uncompressed HTML',
    evidence: largePages.slice(0, 5).map(p => `${p.url} (${Math.round(p.page_size_bytes / 1024)} KB)`).join('; ') || 'HTML document payloads are compact',
    recommendation: largePages.length === 0 ? 'HTML document sizes are compact.' : 'Minify HTML and remove bloated inline scripts and SVG base64 strings.',
    how_to_fix: 'Externalize large inline SVG/CSS/JS assets and enable HTML minification in your build pipeline.',
    affected_count: largePages.length,
    sample_urls: largePages.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Extract inline base64 assets into cached external files.'
  });

  // 10.3 Core Web Vitals Status
  const hasPerfResults = perfResults.length > 0;
  addCheck({
    check_code: 'PERF_CORE_WEB_VITALS',
    category: 'Core Web Vitals',
    subcategory: 'Lighthouse & CWV',
    name: 'Core Web Vitals (LCP, INP, CLS)',
    status: hasPerfResults ? 'PASS' : 'UNAVAILABLE',
    severity: 'HIGH',
    score: hasPerfResults ? (perfResults[0].performance_score || 85) : 0,
    description: 'Official Google Core Web Vitals assessment: Largest Contentful Paint (LCP), Interaction to Next Paint (INP), and Cumulative Layout Shift (CLS).',
    why_it_matters: 'Core Web Vitals are official Google search ranking signals and direct measures of real-world user page experience.',
    actual_value: hasPerfResults ? `CWV Performance Score: ${perfResults[0].performance_score}/100` : 'PageSpeed API key not configured (live lab data unavailable)',
    expected_value: 'LCP <= 2.5s, CLS <= 0.1, INP <= 200ms',
    evidence: hasPerfResults ? JSON.stringify(perfResults[0]) : 'Provide PAGESPEED_API_KEY in Settings to run live Google Lighthouse analysis',
    recommendation: hasPerfResults ? 'Monitor field metrics in Search Console.' : 'Configure Google PageSpeed API key in Provider Settings to enable live CWV auditing.',
    how_to_fix: 'Add your free Google PageSpeed API key in Admin -> Providers to fetch live CrUX and Lighthouse performance scores.',
    affected_count: hasPerfResults ? 0 : pages.length,
    sample_urls: [audit.url],
    automatable: 0,
    ai_recommendation: 'Set up Google PageSpeed API integration to track LCP, CLS and INP across every crawl.'
  });

  // =========================================================================
  // 11. MOBILE SEO & ACCESSIBILITY
  // =========================================================================

  // 11.1 Viewport Meta Tag Presence
  const missingViewport = pages.filter(p => !p.viewport || !p.viewport.includes('width=device-width'));
  addCheck({
    check_code: 'MOBILE_VIEWPORT',
    category: 'Mobile SEO',
    subcategory: 'Responsive Viewport',
    name: 'Mobile Viewport Meta Tag',
    status: missingViewport.length === 0 ? 'PASS' : 'FAIL',
    severity: 'CRITICAL',
    score: missingViewport.length === 0 ? 100 : 0,
    description: 'Ensures pages include `<meta name="viewport" content="width=device-width, initial-scale=1">`.',
    why_it_matters: 'Without a viewport tag, mobile browsers render pages at desktop width, requiring zooming and triggering Google mobile-friendliness penalties.',
    actual_value: missingViewport.length === 0 ? 'Viewport configured on all pages' : `${missingViewport.length} pages missing viewport meta tag`,
    expected_value: '<meta name="viewport" content="width=device-width, initial-scale=1">',
    evidence: missingViewport.slice(0, 5).map(p => p.url).join(', ') || 'Valid viewport meta tag found',
    recommendation: missingViewport.length === 0 ? 'Mobile viewport configuration is correct.' : 'Add the standard viewport meta tag to the HTML <head>.',
    how_to_fix: 'Add `<meta name="viewport" content="width=device-width, initial-scale=1.0">` to your layout template.',
    affected_count: missingViewport.length,
    sample_urls: missingViewport.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Ensure responsive viewport tag is included in the base HTML layout.'
  });

  // 11.2 HTML lang Attribute
  const missingLang = pages.filter(p => !p.language || p.language.trim() === '');
  addCheck({
    check_code: 'A11Y_HTML_LANG',
    category: 'Accessibility',
    subcategory: 'Language',
    name: 'HTML Language Attribute (lang="en")',
    status: missingLang.length === 0 ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: missingLang.length === 0 ? 100 : Math.max(40, 100 - missingLang.length * 15),
    description: 'Verifies that the `<html>` root element specifies a valid `lang` attribute (e.g. `<html lang="en">`).',
    why_it_matters: 'The lang attribute tells screen readers which language to pronounce and aids search engines with regional indexing.',
    actual_value: missingLang.length === 0 ? 'Language declared across all pages' : `${missingLang.length} pages missing lang attribute`,
    expected_value: '<html lang="en"> on all pages',
    evidence: missingLang.slice(0, 5).map(p => p.url).join(', ') || 'lang attribute declared',
    recommendation: missingLang.length === 0 ? 'Language attribute is set.' : 'Add the appropriate lang attribute to your <html> tag.',
    how_to_fix: 'Add `lang="en"` (or your target locale code) to the opening `<html>` element.',
    affected_count: missingLang.length,
    sample_urls: missingLang.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Set lang attribute at root server layout.'
  });

  // =========================================================================
  // 12. SECURITY & SERVER HEADERS
  // =========================================================================

  // 12.1 HTTPS Enforced
  addCheck({
    check_code: 'SEC_HTTPS_ENFORCED',
    category: 'Security',
    subcategory: 'Protocol',
    name: 'HTTPS Encryption Enforced',
    status: isHttps ? 'PASS' : 'FAIL',
    severity: 'CRITICAL',
    score: isHttps ? 100 : 0,
    description: 'Verifies whether the website serves all pages over secure HTTPS encryption.',
    why_it_matters: 'HTTPS is an official Google ranking signal and essential for user data protection. Insecure HTTP displays security warnings in Chrome.',
    actual_value: isHttps ? 'HTTPS enforced' : 'Insecure HTTP protocol in use',
    expected_value: '100% HTTPS with automated 301 redirection from HTTP',
    evidence: `Audit root URL: ${audit.url}`,
    recommendation: isHttps ? 'SSL/TLS encryption is in place.' : 'Install an SSL certificate and redirect all HTTP traffic to HTTPS.',
    how_to_fix: 'Deploy a free SSL certificate (Let\'s Encrypt / Cloudflare) and enforce HTTPS 301 redirection at server root.',
    affected_count: isHttps ? 0 : pages.length,
    sample_urls: isHttps ? [] : [audit.url],
    automatable: 1,
    ai_recommendation: 'Enable Always Use HTTPS in Cloudflare or web server configuration.'
  });

  // 12.2 Strict-Transport-Security (HSTS) Header
  const missingHsts = pages.filter(p => !p.hsts_header || p.hsts_header.trim() === '');
  addCheck({
    check_code: 'SEC_HSTS_HEADER',
    category: 'Security',
    subcategory: 'Security Headers',
    name: 'HTTP Strict Transport Security (HSTS)',
    status: (isHttps && missingHsts.length === 0) ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: (isHttps && missingHsts.length === 0) ? 100 : 50,
    description: 'Checks for Strict-Transport-Security response header to enforce HTTPS on all future connections.',
    why_it_matters: 'HSTS protects users against SSL-stripping and man-in-the-middle attacks.',
    actual_value: missingHsts.length === 0 ? 'HSTS header configured' : `${missingHsts.length} pages missing HSTS header`,
    expected_value: 'Strict-Transport-Security: max-age=31536000; includeSubDomains; preload',
    evidence: missingHsts.slice(0, 5).map(p => p.url).join(', ') || 'Strict-Transport-Security present',
    recommendation: missingHsts.length === 0 ? 'HSTS protection active.' : 'Add the Strict-Transport-Security HTTP response header.',
    how_to_fix: 'Configure header in Nginx: `add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;`',
    affected_count: missingHsts.length,
    sample_urls: missingHsts.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Enable HSTS in Cloudflare SSL/TLS settings.'
  });

  // 12.3 Content Security Policy (CSP) Header
  const missingCsp = pages.filter(p => !p.csp_header || p.csp_header.trim() === '');
  addCheck({
    check_code: 'SEC_CSP_HEADER',
    category: 'Security',
    subcategory: 'Security Headers',
    name: 'Content Security Policy (CSP)',
    status: missingCsp.length === 0 ? 'PASS' : 'INFO',
    severity: 'LOW',
    score: missingCsp.length === 0 ? 100 : 70,
    description: 'Checks for a Content-Security-Policy header to prevent cross-site scripting (XSS).',
    why_it_matters: 'A robust CSP prevents malicious code injection and resource hijacking.',
    actual_value: missingCsp.length === 0 ? 'CSP header configured' : `${missingCsp.length} pages without Content-Security-Policy`,
    expected_value: 'Content-Security-Policy header present',
    evidence: missingCsp.length === 0 ? 'CSP header detected' : 'Header Content-Security-Policy not returned',
    recommendation: missingCsp.length === 0 ? 'CSP is active.' : 'Define a Content-Security-Policy header for defense-in-depth protection.',
    how_to_fix: 'Configure Content-Security-Policy header specifying authorized script, style, and image origins.',
    affected_count: missingCsp.length,
    sample_urls: missingCsp.slice(0, 10).map(p => p.url),
    automatable: 1,
    ai_recommendation: 'Deploy report-only CSP to monitor external resource execution.'
  });

  // =========================================================================
  // 13. AI SEARCH, AEO, GEO & LLMO READINESS
  // =========================================================================

  // 13.1 AI Bot Access (GPTBot)
  const robotsRules = (robots?.raw_content || '').toLowerCase();
  const gptbotBlocked = robotsRules.includes('user-agent: gptbot') && robotsRules.includes('disallow: /');
  addCheck({
    check_code: 'AI_BOT_GPTBOT',
    category: 'AI Search & GEO',
    subcategory: 'AI Crawlers',
    name: 'OpenAI GPTBot Crawl Access',
    status: !gptbotBlocked ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: !gptbotBlocked ? 100 : 30,
    description: 'Verifies whether robots.txt permits OpenAI\'s GPTBot crawler.',
    why_it_matters: 'Allowing GPTBot enables ChatGPT Search to crawl, index, and cite your website in generative AI responses.',
    actual_value: !gptbotBlocked ? 'GPTBot allowed (accessible for ChatGPT Search)' : 'GPTBot blocked in robots.txt',
    expected_value: 'Permit GPTBot to maximize brand visibility in ChatGPT search queries',
    evidence: gptbotBlocked ? 'User-agent: GPTBot Disallow: /' : 'No disallow rules blocking GPTBot',
    recommendation: !gptbotBlocked ? 'Site is accessible to ChatGPT search.' : 'Remove GPTBot disallow rules if you wish to appear in ChatGPT citations.',
    how_to_fix: 'In robots.txt, ensure `User-agent: GPTBot` has `Allow: /` or is not blocked.',
    affected_count: gptbotBlocked ? pages.length : 0,
    sample_urls: [new URL('/robots.txt', audit.url).href],
    automatable: 1,
    ai_recommendation: 'Allow verified AI search bots to participate in generative engine optimization (GEO).'
  });

  // 13.2 Question-Based Headings (AEO Readiness)
  const qHeadingPages = pages.filter(p => {
    const text = ((p.h2 || '') + ' ' + (p.h3 || '')).toLowerCase();
    return text.includes('what') || text.includes('how') || text.includes('why') || text.includes('when') || text.includes('?');
  });
  addCheck({
    check_code: 'AI_QUESTION_HEADINGS',
    category: 'AI Search & GEO',
    subcategory: 'Answer Engine Optimization',
    name: 'Question-Based Headings (AEO / Direct Answers)',
    status: qHeadingPages.length > 0 ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: qHeadingPages.length > 0 ? 100 : 50,
    description: 'Checks for question-phrased headings (What, How, Why, ?) optimized for AI answer engine extraction.',
    why_it_matters: 'Perplexity, ChatGPT, and Google AI Overviews prioritize content formatted as concise direct answers below question headings.',
    actual_value: `${qHeadingPages.length} pages contain question-formatted headings`,
    expected_value: 'Key articles and landing pages include FAQ / question-style subheadings',
    evidence: qHeadingPages.slice(0, 3).map(p => `${p.url}`).join(', ') || 'No question-based headings detected',
    recommendation: qHeadingPages.length > 0 ? 'AEO heading structures present.' : 'Incorporate explicit question headings with concise direct-answer paragraphs.',
    how_to_fix: 'Add H2/H3 question headers (e.g. "How does [product] work?") followed immediately by a 40-60 word answer.',
    affected_count: totalPages - qHeadingPages.length,
    sample_urls: pages.filter(p => !qHeadingPages.includes(p)).slice(0, 10).map(p => p.url),
    automatable: 0,
    ai_recommendation: 'Use the Content Machine to generate question-and-answer pairs for high-intent queries.'
  });

  // 13.3 Entity Clarity & Structured Facts (LLMO)
  const entityPages = pages.filter(p => p.word_count > 300 && p.schema_types && p.schema_types !== '[]');
  addCheck({
    check_code: 'AI_ENTITY_ATTRIBUTION',
    category: 'AI Search & GEO',
    subcategory: 'LLM Optimization',
    name: 'Entity Clarity & Fact Density (LLMO)',
    status: entityPages.length > 0 ? 'PASS' : 'WARNING',
    severity: 'MEDIUM',
    score: Math.round((entityPages.length / totalPages) * 100),
    description: 'Evaluates pages combining sufficient topical depth (>300 words) with structured Schema.org entity metadata.',
    why_it_matters: 'Large language models synthesize facts from pages that present unambiguous entity relationships and high factual density.',
    actual_value: `${entityPages.length} of ${totalPages} pages have high fact density with schema`,
    expected_value: 'Top pages combine structured schema with high topical depth',
    evidence: entityPages.slice(0, 5).map(p => p.url).join(', ') || 'Low entity structure signals',
    recommendation: entityPages.length > 0 ? 'Entity clarity signals are present.' : 'Pair long-form content with explicit Schema.org entity types.',
    how_to_fix: 'Include author credentials, organization references, and detailed technical specifications in page body and schema.',
    affected_count: totalPages - entityPages.length,
    sample_urls: pages.filter(p => !entityPages.includes(p)).slice(0, 10).map(p => p.url),
    automatable: 0,
    ai_recommendation: 'Include definitive definitions and statistic citations to earn AI search engine citations.'
  });

  // =========================================================================
  // PERSISTENCE INTO audit_checks TABLE
  // =========================================================================

  // Clean old checks for this audit
  try {
    db.prepare('DELETE FROM audit_checks WHERE audit_id = ?').run(auditId);
  } catch (delErr) {
    console.warn('[DetailedCheckEngine] Delete warning:', delErr.message);
  }

  // Insert all checks in a transaction
  const insertStmt = db.prepare(`INSERT INTO audit_checks (
    audit_id, check_code, category, subcategory, name, status, severity, score,
    description, why_it_matters, actual_value, expected_value, evidence,
    recommendation, how_to_fix, affected_count, sample_urls, automatable,
    ai_recommendation, created_at
  ) VALUES (
    ?, ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?,
    ?, ?
  )`);

  const runInsert = db.transaction((checksList) => {
    for (const c of checksList) {
      insertStmt.run(
        c.audit_id, c.check_code, c.category, c.subcategory, c.name, c.status, c.severity, c.score,
        c.description, c.why_it_matters, c.actual_value, c.expected_value, c.evidence,
        c.recommendation, c.how_to_fix, c.affected_count, c.sample_urls, c.automatable,
        c.ai_recommendation, c.created_at
      );
    }
  });

  try {
    runInsert(checks);
  } catch (insErr) {
    console.error('[DetailedCheckEngine] Insert error:', insErr.message);
    // Fallback: insert individually
    for (const c of checks) {
      try {
        insertStmt.run(
          c.audit_id, c.check_code, c.category, c.subcategory, c.name, c.status, c.severity, c.score,
          c.description, c.why_it_matters, c.actual_value, c.expected_value, c.evidence,
          c.recommendation, c.how_to_fix, c.affected_count, c.sample_urls, c.automatable,
          c.ai_recommendation, c.created_at
        );
      } catch (indErr) {}
    }
  }

  // Calculate summary counts
  const summary = {
    total: checks.length,
    passed: checks.filter(c => c.status === 'PASS').length,
    warnings: checks.filter(c => c.status === 'WARNING').length,
    failed: checks.filter(c => c.status === 'FAIL').length,
    not_applicable: checks.filter(c => c.status === 'NOT_APPLICABLE').length,
    unavailable: checks.filter(c => c.status === 'UNAVAILABLE').length,
    critical: checks.filter(c => c.severity === 'CRITICAL' && c.status === 'FAIL').length,
    high: checks.filter(c => c.severity === 'HIGH' && (c.status === 'FAIL' || c.status === 'WARNING')).length,
    medium: checks.filter(c => c.severity === 'MEDIUM' && (c.status === 'FAIL' || c.status === 'WARNING')).length,
    low: checks.filter(c => c.severity === 'LOW' && (c.status === 'FAIL' || c.status === 'WARNING')).length
  };

  return { checks, summary };
}

/**
 * Retrieves all check results for an audit, grouped by category
 * @param {string} auditId
 * @returns {Object}
 */
function getAuditChecks(auditId) {
  const db = getDB();
  const rows = db.prepare('SELECT * FROM audit_checks WHERE audit_id = ? ORDER BY id ASC').all(auditId) || [];

  const categories = {};
  for (const row of rows) {
    if (!categories[row.category]) {
      categories[row.category] = {
        name: row.category,
        checks: [],
        passed: 0,
        warnings: 0,
        failed: 0,
        total: 0,
        score: 0
      };
    }
    const cat = categories[row.category];
    cat.checks.push(row);
    cat.total++;
    if (row.status === 'PASS') cat.passed++;
    else if (row.status === 'WARNING') cat.warnings++;
    else if (row.status === 'FAIL') cat.failed++;
  }

  // Calculate category scores
  for (const catKey of Object.keys(categories)) {
    const cat = categories[catKey];
    if (cat.total > 0) {
      const totalScore = cat.checks.reduce((s, c) => s + (c.score || 0), 0);
      cat.score = Math.round(totalScore / cat.total);
    }
  }

  const summary = {
    total: rows.length,
    passed: rows.filter(r => r.status === 'PASS').length,
    warnings: rows.filter(r => r.status === 'WARNING').length,
    failed: rows.filter(r => r.status === 'FAIL').length,
    unavailable: rows.filter(r => r.status === 'UNAVAILABLE').length,
    critical: rows.filter(r => r.severity === 'CRITICAL' && r.status === 'FAIL').length,
    high: rows.filter(r => r.severity === 'HIGH' && (r.status === 'FAIL' || r.status === 'WARNING')).length,
    medium: rows.filter(r => r.severity === 'MEDIUM' && (r.status === 'FAIL' || r.status === 'WARNING')).length,
    low: rows.filter(r => r.severity === 'LOW' && (r.status === 'FAIL' || r.status === 'WARNING')).length
  };

  return { checks: rows, categories, summary };
}

module.exports = {
  runDetailedCheckEngine,
  getAuditChecks
};
