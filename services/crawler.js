/**
 * Enterprise SEO Audit Crawler — v2.0 (Concurrent Queue Architecture)
 *
 * Architecture:
 *  1. URL Discovery  → robots.txt + sitemap + homepage HTML (no page renders)
 *  2. Crawl Queue    → priority-sorted, deduped, breadth-first
 *  3. Concurrent     → configurable worker pool (default: 5 parallel)
 *  4. Single-Fetch   → one HTTP request → store → run 50+ rules locally
 *  5. Two-Level      → HTTP first; JS-render only when HTML is thin
 *  6. Async AI       → starts AFTER technical crawl completes
 *  7. Failure-Safe   → per-URL errors never crash the audit
 *  8. Partial audit  → page limit reached → PARTIAL status, not FAILED
 *
 * Statuses: QUEUED → DISCOVERING → CRAWLING → ANALYZING → AI_ANALYZING → COMPLETED / PARTIAL / FAILED
 */

'use strict';

const axios        = require('axios');
const cheerio      = require('cheerio');
const robotsParser = require('robots-parser');
const { URL }      = require('url');
const { getDB }    = require('../database/init');
const { analyzePage }          = require('./pageAnalyzer');
const { analyzeRobots }        = require('./robotsService');
const { analyzeSitemap }       = require('./sitemapService');
const { calculateAuditScore }  = require('./scoreEngine');
const { runIssueEngine }       = require('./issueEngine');
const { runDetailedCheckEngine } = require('./detailedCheckEngine');
const { compareRawVsRendered } = require('./jsRenderer');
const { analyzeAISearchReadiness } = require('./aiSearchService');

// ─── Cancellation Registry ────────────────────────────────────────────────────
// Maps auditId → true when a cancel has been requested.
// Checked at every queue iteration so the crawl halts promptly.
const _cancelledAudits = new Set();

/**
 * Request cancellation of a running crawl.
 * Called by the cancel route AFTER setting DB status to 'cancelled'.
 */
function cancelCrawl(auditId) {
  _cancelledAudits.add(auditId);
}

/** Check if a crawl has been cancelled. */
function isCancelled(auditId) {
  return _cancelledAudits.has(auditId);
}

/** Clean up after crawl finishes (success, fail, or cancel). */
function _cleanupCancel(auditId) {
  _cancelledAudits.delete(auditId);
}

// ─── SSRF Protection ──────────────────────────────────────────────────────────

const BLOCKED_IP_RANGES = [
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2[0-9]|3[01])\./,
  /^192\.168\./,
  /^169\.254\./,
  /^::1$/,
  /^fc00:/,
  /^fd/,
  /^localhost$/i
];

const SKIP_EXTENSIONS = [
  '.pdf','.zip','.gz','.tar','.rar','.exe','.dmg','.pkg','.deb','.rpm',
  '.mp3','.mp4','.avi','.mov','.wmv','.flv','.webm',
  '.jpg','.jpeg','.png','.gif','.webp','.svg','.ico','.bmp','.tiff',
  '.woff','.woff2','.ttf','.eot','.otf',
  '.css','.js','.map','.json','.xml','.txt','.csv'
];

const SKIP_PATTERNS = [
  /\/wp-admin\//i,
  /\/wp-login/i,
  /\/admin\//i,
  /\/login\b/i,
  /\/logout\b/i,
  /\/signin\b/i,
  /\/signout\b/i,
  /\/register\b/i,
  /\/cart\//i,
  /\/checkout\//i,
  /[?&](print|feed|export|download)=/i,
  /\/feed\/?$/i,
  /\/xmlrpc\.php/i,
  /\/\?s=/i,        // WordPress search
  /\/search\?/i,    // Generic search
  /[?&](page|p|paged)=\d{3,}/i, // Deep pagination
  /\/tag\//i,
  /\/author\//i
];

const TRACKING_PARAMS = [
  'utm_source','utm_medium','utm_campaign','utm_term','utm_content',
  'fbclid','gclid','msclkid','mc_eid','_ga','_gl','ref','source',
  'sessionid','PHPSESSID','jsessionid','JSESSIONID'
];

// ─── URL Utilities ─────────────────────────────────────────────────────────────

function canonicalizeHostname(hostname) {
  if (!hostname) return '';
  let h = hostname.trim().toLowerCase();
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  if (/^\d+$/.test(h)) {
    const num = parseInt(h, 10);
    if (!isNaN(num) && num >= 0 && num <= 0xffffffff) {
      return [(num >>> 24)&255,(num >>> 16)&255,(num >>> 8)&255,num&255].join('.');
    }
  }
  if (/^0x[0-9a-f]+$/i.test(h)) {
    const num = parseInt(h, 16);
    if (!isNaN(num) && num >= 0 && num <= 0xffffffff) {
      return [(num >>> 24)&255,(num >>> 16)&255,(num >>> 8)&255,num&255].join('.');
    }
  }
  if (/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.test(h)) {
    const parts = h.split('.').map(p => p.startsWith('0') && !p.startsWith('0x') ? parseInt(p,8) : parseInt(p,10));
    if (parts.every(p => !isNaN(p) && p >= 0 && p <= 255)) return parts.join('.');
  }
  if (h.includes('ffff:')) {
    const after = h.split('ffff:')[1];
    if (after) {
      if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(after)) return after;
      const hx = after.split(':');
      if (hx.length === 2) {
        const hi = parseInt(hx[0],16)||0, lo = parseInt(hx[1],16)||0;
        return `${(hi>>8)&255}.${hi&255}.${(lo>>8)&255}.${lo&255}`;
      }
    }
  }
  return h;
}

function isPrivateOrReservedIp(ipOrHost) {
  if (!ipOrHost) return true;
  const h = canonicalizeHostname(ipOrHost);
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') ||
      h.endsWith('.internal') || h.endsWith('.lan')) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [,a,b,c,d] = m.map(Number);
    if (a===0||a===127||a===10) return true;
    if (a===172&&b>=16&&b<=31) return true;
    if (a===192&&b===168) return true;
    if (a===169&&b===254) return true;
    if (a===100&&b>=64&&b<=127) return true;
    if (a>=224) return true;
    return false;
  }
  if (h==='::1'||h==='::'||h.startsWith('fc')||h.startsWith('fd')||h.startsWith('fe80:')) return true;
  return false;
}

function isBlockedUrl(urlStr, isLocalMode = false) {
  if (isLocalMode) return false;
  try {
    const parsed = new URL(urlStr.startsWith('http') ? urlStr : `https://${urlStr}`);
    return isPrivateOrReservedIp(parsed.hostname);
  } catch { return true; }
}

function normalizeUrl(urlStr, base, stripTracking = true) {
  try {
    const url = new URL(urlStr, base);
    url.hash = '';
    if (stripTracking) TRACKING_PARAMS.forEach(p => url.searchParams.delete(p));
    url.searchParams.sort();
    let pathname = url.pathname;
    if (pathname !== '/' && pathname.endsWith('/')) pathname = pathname.slice(0, -1);
    url.pathname = pathname;
    return url.href;
  } catch { return null; }
}

function shouldSkipUrl(urlStr) {
  if (!urlStr) return true;
  const lower = urlStr.toLowerCase();
  if (lower.startsWith('mailto:') || lower.startsWith('tel:') ||
      lower.startsWith('javascript:') || lower.startsWith('#') ||
      lower.startsWith('data:') || lower.startsWith('file:')) return true;
  const ext = lower.split('?')[0].split('#')[0].match(/\.[a-z0-9]+$/);
  if (ext && SKIP_EXTENSIONS.includes(ext[0])) return true;
  return SKIP_PATTERNS.some(p => p.test(urlStr));
}

// ─── Settings ─────────────────────────────────────────────────────────────────

function getSettings() {
  const db = getDB();
  const rows = db.prepare('SELECT key, value FROM settings').all();
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}

// ─── HTTP Fetch with Multi-hop Redirect Tracking ──────────────────────────────

const FETCH_USER_AGENT = 'SEOAuditBot/2.0 (+https://seoaudit.app)';

async function fetchPageWithRedirects(initialUrl, timeout = 10000, maxSizeKb = 2048, isLocalMode = false) {
  const redirectChain = [];
  const visitedUrls   = new Set();
  let currentUrl      = initialUrl;
  let hops            = 0;
  const maxHops       = 10;
  const overallStart  = Date.now();

  while (hops < maxHops) {
    if (isBlockedUrl(currentUrl, isLocalMode)) {
      return {
        status: 0, data: null, headers: {},
        responseTime: Date.now() - overallStart,
        finalUrl: currentUrl, contentType: '',
        redirectChain, redirectHops: hops, isRedirectLoop: false,
        error: 'Blocked URL (SSRF protection)'
      };
    }

    visitedUrls.add(currentUrl);
    const hopStart = Date.now();

    try {
      const response = await axios.get(currentUrl, {
        timeout,
        maxContentLength: maxSizeKb * 1024,
        maxRedirects: 0,
        headers: {
          'User-Agent': FETCH_USER_AGENT,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Accept-Encoding': 'gzip, deflate'
        },
        validateStatus: () => true
      });

      const status      = response.status;
      const isRedirect  = [301,302,303,307,308].includes(status);
      const location    = response.headers.location;

      if (isRedirect && location) {
        let nextUrl;
        try { nextUrl = new URL(location, currentUrl).href; } catch { nextUrl = location; }

        redirectChain.push({
          url: currentUrl, status, location: nextUrl,
          durationMs: Date.now() - hopStart
        });
        hops++;

        if (visitedUrls.has(nextUrl)) {
          return {
            status, data: null, headers: response.headers,
            responseTime: Date.now() - overallStart,
            finalUrl: nextUrl, contentType: response.headers['content-type'] || '',
            redirectChain, redirectHops: hops, isRedirectLoop: true,
            error: `Redirect loop at ${nextUrl}`
          };
        }
        currentUrl = nextUrl;
        continue;
      }

      return {
        status, data: response.data, headers: response.headers,
        responseTime: Date.now() - overallStart,
        finalUrl: currentUrl, contentType: response.headers['content-type'] || '',
        redirectChain, redirectHops: hops, isRedirectLoop: false, error: null
      };

    } catch (err) {
      const isTimeout = err.code === 'ECONNABORTED' || err.message.includes('timeout');
      return {
        status: isTimeout ? 408 : 0,
        data: null, headers: {},
        responseTime: Date.now() - overallStart,
        finalUrl: currentUrl, contentType: '',
        redirectChain, redirectHops: hops, isRedirectLoop: false,
        error: err.message
      };
    }
  }

  return {
    status: 310, data: null, headers: {},
    responseTime: Date.now() - overallStart,
    finalUrl: currentUrl, contentType: '',
    redirectChain, redirectHops: hops, isRedirectLoop: true,
    error: 'Too many redirects (>10 hops)'
  };
}

// ─── Link Extraction ──────────────────────────────────────────────────────────

function extractLinks($, baseUrl, pageUrl) {
  const links = [];
  if (!$) return links;
  const baseDomain = new URL(baseUrl).hostname.replace(/^www\./, '');

  $('a[href]').each((_, el) => {
    const href   = $(el).attr('href');
    const anchor = $(el).text().trim().substring(0, 200);
    const rel    = $(el).attr('rel') || '';
    const norm   = normalizeUrl(href, pageUrl, true);
    if (!norm || shouldSkipUrl(norm)) return;
    try {
      const linkDomain = new URL(norm).hostname.replace(/^www\./, '');
      const type = linkDomain === baseDomain ? 'internal' : 'external';
      links.push({ url: norm, anchor, type, rel: rel.split(' ').filter(Boolean) });
    } catch {}
  });
  return links;
}

// ─── Smart Rendering Decision ─────────────────────────────────────────────────
// Returns true if this page likely needs JS rendering based on HTML content

function needsJsRendering(htmlStr, $) {
  if (!htmlStr || !$) return false;
  const bodyText = ($('body').text() || '').replace(/\s+/g, ' ').trim();
  const wordCount = bodyText.split(/\s+/).filter(w => w.length > 2).length;
  const hasTitle  = !!$('title').text().trim();
  const hasH1     = $('h1').length > 0;

  // Signs of a JS-heavy SPA: very little readable text, no title/H1
  if (wordCount < 30 && (!hasTitle || !hasH1)) return true;
  if (htmlStr.includes('__NEXT_DATA__') || htmlStr.includes('window.__nuxt__') ||
      htmlStr.includes('ng-version') || htmlStr.includes('data-reactroot')) {
    // Framework detected — only render if content is thin
    return wordCount < 100;
  }
  return false;
}

// ─── Concurrent Worker Pool ────────────────────────────────────────────────────

class WorkerPool {
  constructor(concurrency) {
    this.concurrency = Math.max(1, Math.min(20, concurrency));
    this.running     = 0;
    this.queue       = [];
  }

  run(task) {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      this._next();
    });
  }

  _next() {
    while (this.running < this.concurrency && this.queue.length > 0) {
      const { task, resolve, reject } = this.queue.shift();
      this.running++;
      task()
        .then(resolve, reject)
        .finally(() => {
          this.running--;
          this._next();
        });
    }
  }

  get idle() { return this.running === 0 && this.queue.length === 0; }
}

// ─── URL Discovery (Fast, no page render) ─────────────────────────────────────

async function discoverUrls(baseUrl, robotsObj, sitemapUrls, timeout, isLocalMode = false) {
  const discovered = new Set();

  // Add homepage
  const normalized = normalizeUrl(baseUrl, baseUrl);
  if (normalized) discovered.add(normalized);

  const isSameHost = (h1, h2) => {
    if (h1 === h2) return true;
    if (isLocalMode && (h1 === 'localhost' || h1 === '127.0.0.1') && (h2 === 'localhost' || h2 === '127.0.0.1')) return true;
    return false;
  };

  // Add sitemap URLs
  for (const u of sitemapUrls) {
    const n = normalizeUrl(u, baseUrl);
    if (n && !shouldSkipUrl(n)) {
      try {
        const parsed = new URL(n);
        const base   = new URL(baseUrl);
        if (isSameHost(parsed.hostname.replace(/^www\./,''), base.hostname.replace(/^www\./, ''))) {
          discovered.add(n);
        }
      } catch {}
    }
  }

  // Fetch homepage to extract navigation links
  try {
    const result = await fetchPageWithRedirects(baseUrl, timeout, 1024, isLocalMode);
    if (result.data && typeof result.data === 'string' && result.contentType.includes('html')) {
      const $ = cheerio.load(result.data);
      const links = extractLinks($, baseUrl, baseUrl);
      for (const link of links) {
        if (link.type === 'internal' && !shouldSkipUrl(link.url)) {
          const n = normalizeUrl(link.url, baseUrl);
          if (n) discovered.add(n);
        }
      }
    }
  } catch {}

  return discovered;
}

// ─── Main Crawl Runner ────────────────────────────────────────────────────────

async function runCrawl(auditId) {
  const db     = getDB();
  const audit  = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) throw new Error(`Audit ${auditId} not found`);

  // Guard: do not start if already cancelled before we even begin
  if (isCancelled(auditId)) {
    _cleanupCancel(auditId);
    return;
  }

  const settings    = getSettings();
  const maxPages    = audit.max_pages   || parseInt(settings.max_pages_default)   || 50;
  const maxDepth    = audit.max_depth   || parseInt(settings.max_depth_default)   || 5;
  const crawlDelay  = parseInt(settings.crawl_delay_ms)     || 300;
  const timeout     = parseInt(settings.crawl_timeout_ms)   || 10000;
  const maxSizeKb   = parseInt(settings.max_response_size_kb) || 2048;
  const concurrency = parseInt(settings.crawl_concurrency)  || 5;
  const maxRetries  = parseInt(settings.crawl_max_retries)  || 2;
  const baseUrl     = audit.url;

  const domain      = new URL(baseUrl).hostname;
  const baseDomain  = domain.replace(/^www\./, '');
  const isLocalMode = audit.audit_mode === 'local' ||
    /^(localhost|127\.0\.0\.1|::1|192\.168\.|10\.|0\.0\.0\.0)/i.test(domain);

  // ── Stage 1: Initialise ──────────────────────────────────────────────────
  db.prepare(`UPDATE audits SET status = ?, started_at = ?, current_stage = ?, current_activity = ? WHERE id = ?`)
    .run('crawling', new Date().toISOString(), 'Initializing', 'Setting up crawler workers and queues', auditId);

  try {
    // ── Stage 2: Robots.txt ─────────────────────────────────────────────────
    db.prepare('UPDATE audits SET current_stage = ?, current_activity = ? WHERE id = ?')
      .run('Robots.txt Analysis', 'Fetching and parsing robots.txt directives', auditId);

    console.log('[CRAWLER TRACE] Stage 2: Robots...');
    const robotsResult = await analyzeRobots(auditId, baseUrl, 5000);
    const robotsObj    = robotsResult.raw_content
      ? robotsParser(`${new URL(baseUrl).origin}/robots.txt`, robotsResult.raw_content)
      : null;

    // ── Stage 3: Sitemap ────────────────────────────────────────────────────
    console.log('[CRAWLER TRACE] Stage 3: Sitemap...');
    db.prepare('UPDATE audits SET current_stage = ?, current_activity = ? WHERE id = ?')
      .run('Sitemap Discovery', 'Fetching and parsing XML sitemap URLs', auditId);

    const sitemapResult = await analyzeSitemap(auditId, baseUrl, 10000);
    const sitemapUrls   = new Set(sitemapResult.urlsList || []);

    // ── Stage 4: URL Discovery ──────────────────────────────────────────────
    console.log('[CRAWLER TRACE] Stage 4: URL Discovery...');
    db.prepare('UPDATE audits SET current_stage = ?, current_activity = ? WHERE id = ?')
      .run('URL Discovery', 'Collecting URLs from sitemap, navigation, and homepage', auditId);

    const initialDiscovered = await discoverUrls(baseUrl, robotsObj, sitemapUrls, 10000, isLocalMode);
    console.log('[CRAWLER TRACE] Stage 4 done. Initial URLs:', initialDiscovered.size);

    // Priority queue: homepage(0) > sitemap(1) > nav(2) > deeper(3)
    const visited = new Set();
    // queue entries: { url, depth, priority, source, retries }
    const queue   = [];

    function enqueue(url, depth, priority, source) {
      const norm = normalizeUrl(url, baseUrl);
      if (!norm || visited.has(norm) || shouldSkipUrl(norm)) return;
      try {
        const parsed = new URL(norm);
        const parsedHost = parsed.hostname.replace(/^www\./,'');
        const isSame = (parsedHost === baseDomain) ||
          (isLocalMode && (parsedHost === 'localhost' || parsedHost === '127.0.0.1') && (baseDomain === 'localhost' || baseDomain === '127.0.0.1'));
        if (!isSame) return;
      } catch { return; }
      if (isBlockedUrl(norm, isLocalMode)) return;
      visited.add(norm);
      queue.push({ url: norm, depth, priority: priority || 3, source: source || 'crawl', retries: 0 });
    }

    // Seed queue from discovery
    enqueue(normalizeUrl(baseUrl, baseUrl), 0, 0, 'homepage');
    for (const u of sitemapUrls)   enqueue(u, 1, 1, 'sitemap');
    for (const u of initialDiscovered) enqueue(u, 1, 2, 'navigation');

    // Sort by priority
    queue.sort((a, b) => a.priority - b.priority || a.depth - b.depth);

    db.prepare('UPDATE audits SET pages_discovered = ? WHERE id = ?')
      .run(queue.length, auditId);

    // ── Stage 5: Concurrent Crawl ───────────────────────────────────────────
    db.prepare('UPDATE audits SET current_stage = ?, current_activity = ? WHERE id = ?')
      .run('Crawling', `Starting ${concurrency} concurrent crawler workers`, auditId);

    const activeWorkers = new Set();
    let pageCount       = 0;
    let isPartial       = false;
    const depths        = [];
    // Throttle progress UPDATEs: write at most once every PROGRESS_INTERVAL pages.
    const PROGRESS_INTERVAL = 5;
    let lastProgressWrite   = 0;
    let lastProgressUrl     = '';

    // Helper: write progress to DB if enough pages have elapsed or forced.
    function flushProgress(force = false) {
      if (!force && (pageCount - lastProgressWrite) < PROGRESS_INTERVAL) return;
      lastProgressWrite = pageCount;
      try {
        db.prepare('UPDATE audits SET current_url = ?, current_stage = ?, current_activity = ?, pages_discovered = ?, pages_analyzed = ? WHERE id = ?')
          .run(
            lastProgressUrl,
            `Crawling (${pageCount}/${maxPages})`,
            `Fetching: ${lastProgressUrl}`,
            queue.length + pageCount,
            pageCount,
            auditId
          );
      } catch {}
    }

    // Process queue with controlled concurrency and zero event-loop blocking
    while ((queue.length > 0 || activeWorkers.size > 0) && pageCount < maxPages) {
      // Cancellation check
      if (isCancelled(auditId)) {
        console.log(`🛑 Audit ${auditId}: cancelled by user at page ${pageCount}`);
        await Promise.allSettled(Array.from(activeWorkers));
        flushProgress(true);
        if (typeof db.forceSave === 'function') db.forceSave();
        _cleanupCancel(auditId);
        return;
      }

      while (queue.length > 0 && activeWorkers.size < concurrency && pageCount < maxPages) {
        const item = queue.shift();

        if (item.depth > maxDepth) continue;
        if (isBlockedUrl(item.url, isLocalMode)) continue;

        // Robots.txt check
        if (robotsObj && !robotsObj.isAllowed(item.url, 'SEOAuditBot')) {
          const pageRow = {
            audit_id: auditId, url: item.url, normalized_url: item.url,
            http_status: null, crawl_depth: item.depth,
            is_indexable: 0, indexability_reason: 'Blocked by robots.txt',
            is_in_sitemap: sitemapUrls.has(item.url) ? 1 : 0,
            status: 'robots_blocked'
          };
          try {
            db.prepare(`INSERT OR IGNORE INTO audit_pages
              (audit_id, url, normalized_url, http_status, crawl_depth, is_indexable,
               indexability_reason, is_in_sitemap, status)
              VALUES (@audit_id, @url, @normalized_url, @http_status, @crawl_depth,
               @is_indexable, @indexability_reason, @is_in_sitemap, @status)`).run(pageRow);
          } catch {}
          pageCount++;
          depths.push(item.depth);
          db.prepare('UPDATE audits SET pages_discovered = ?, pages_analyzed = ? WHERE id = ?')
            .run(queue.length + pageCount, pageCount, auditId);
          continue;
        }

        pageCount++;
        depths.push(item.depth);
        lastProgressUrl = item.url;
        flushProgress();

        // Launch single-page crawl worker
        const workerPromise = crawlSinglePage({
          item, auditId, baseUrl, baseDomain,
          sitemapUrls, robotsObj, timeout, maxSizeKb,
          isLocalMode, maxDepth, crawlDelay,
          onNewLinks: (newLinks, currentDepth) => {
            for (const link of newLinks) {
              if (link.type === 'internal' && currentDepth < maxDepth) {
                enqueue(link.url, currentDepth + 1, 3, 'crawl');
              }
            }
            queue.sort((a, b) => a.priority - b.priority || a.depth - b.depth);
          }
        }).catch(err => {
          console.warn(`Worker error for ${item.url}:`, err.message);
        });

        activeWorkers.add(workerPromise);
        workerPromise.finally(() => {
          activeWorkers.delete(workerPromise);
        });

        if (crawlDelay > 0 && pageCount % concurrency === 0) {
          await new Promise(r => setTimeout(r, crawlDelay));
        }
      }

      if (activeWorkers.size > 0) {
        await Promise.race(Array.from(activeWorkers));
      } else if (queue.length === 0) {
        break;
      }

      if (pageCount >= maxPages && queue.length > 0) {
        isPartial = true;
        break;
      }
    }

    // Wait for all remaining active workers
    await Promise.allSettled(Array.from(activeWorkers));

    // Force-flush final progress so the UI sees the final page count.
    flushProgress(true);
    if (typeof db.forceSave === 'function') db.forceSave();

    if (isPartial) {
      const remaining = queue.length;
      db.prepare('UPDATE audits SET current_stage = ?, current_activity = ? WHERE id = ?')
        .run('Crawl Limit Reached', `Page limit (${maxPages}) reached. ${remaining} URLs discovered but not crawled.`, auditId);
    }

    console.log('[CRAWLER TRACE] Stage 5 done! pageCount:', pageCount);

    // ── Stage 6: SEO Rule Engine (on stored data) ───────────────────────────
    // Check cancellation before each analysis stage
    if (isCancelled(auditId)) return;
    console.log('[CRAWLER TRACE] Stage 6: Issue Engine...');
    db.prepare('UPDATE audits SET status = ?, current_stage = ?, current_activity = ? WHERE id = ?')
      .run('analyzing', 'Issue Detection', 'Running 50+ deterministic SEO rule checks across all crawled pages', auditId);
    await runIssueEngine(auditId);
    console.log('[CRAWLER TRACE] Stage 6 done.');

    // ── Stage 6b: Benchmark Detailed Audit Checks ───────────────────────────
    if (isCancelled(auditId)) return;
    console.log('[CRAWLER TRACE] Stage 6b: Benchmark Checks...');
    db.prepare('UPDATE audits SET current_stage = ?, current_activity = ? WHERE id = ?')
      .run('Benchmark Checks', 'Evaluating 100+ granular PASS/WARNING/FAIL SEO checks and evidence', auditId);
    try {
      await runDetailedCheckEngine(auditId);
      console.log('[CRAWLER TRACE] Stage 6b done.');
    } catch (checkErr) {
      console.warn('[Crawler] Detailed check engine warning:', checkErr.message);
    }

    // ── Stage 7: Parallel analysis modules ─────────────────────────────────
    if (isCancelled(auditId)) return;
    console.log('[CRAWLER TRACE] Stage 7: Scoring...');
    db.prepare('UPDATE audits SET current_stage = ?, current_activity = ? WHERE id = ?')
      .run('Scoring', 'Computing 11-category weighted SEO health scores', auditId);
    await calculateAuditScore(auditId);
    console.log('[CRAWLER TRACE] Stage 7 done.');

    // ── Stage 8: AI Search / GEO Readiness ─────────────────────────────────
    console.log('[CRAWLER TRACE] Stage 8: AI Search / GEO...');
    db.prepare('UPDATE audits SET current_stage = ?, current_activity = ? WHERE id = ?')
      .run('AI Search Readiness', 'Evaluating GEO & AI bot accessibility signals', auditId);
    try {
      const aiReadiness = await analyzeAISearchReadiness(auditId);
      db.prepare(`INSERT INTO ai_insights (audit_id, insight_type, title, content, priority, category)
        VALUES (?, 'geo_readiness', 'AI Search & GEO Readiness', ?, 'high', 'ai_search')`).run(
        auditId, JSON.stringify(aiReadiness)
      );
      console.log('[CRAWLER TRACE] Stage 8 done.');
    } catch (e) {
      console.warn('GEO analysis warning:', e.message);
    }

    // ── Stage 9: Near-Duplicate Detection ──────────────────────────────────
    console.log('[CRAWLER TRACE] Stage 9: Near-Duplicate Detection...');
    await detectNearDuplicates(auditId);
    console.log('[CRAWLER TRACE] Stage 9 done.');

    // ── Stage 10: Finalize ──────────────────────────────────────────────────
    console.log('[CRAWLER TRACE] Stage 10: Finalizing...');
    const issueCount = db.prepare('SELECT COUNT(*) as cnt FROM seo_issues WHERE audit_id = ?').get(auditId).cnt || 0;
    db.prepare('UPDATE audits SET issues_found = ? WHERE id = ?').run(issueCount, auditId);

    const avgDepth = depths.length > 0
      ? (depths.reduce((a, b) => a + b, 0) / depths.length).toFixed(1)
      : 0;

    const allCrawlPages = db.prepare('SELECT status, http_status FROM audit_pages WHERE audit_id = ?').all(auditId);
    const usableCrawlPages = allCrawlPages.filter(p => p.http_status >= 200 && p.http_status < 400 && p.status === 'analyzed');
    const robotsBlockedCount = allCrawlPages.filter(p => p.status === 'robots_blocked').length;
    const accessDeniedCount = allCrawlPages.filter(p => p.http_status === 403 || p.http_status === 401 || p.http_status === 429).length;
    const connErrorCount = allCrawlPages.filter(p => p.http_status === 0 || p.http_status === 408 || p.status === 'connection_error' || p.status === 'timeout').length;

    let finalStatus = isPartial ? 'partial' : 'completed';
    let finalStage  = isPartial ? 'Partial Audit Complete' : 'Audit Complete';
    let finalMsg    = isPartial
      ? `Crawl limit (${maxPages} pages) reached. ${queue ? queue.length : 0} URLs discovered but not crawled.`
      : 'All crawl stages, scoring, and diagnostics finished successfully';

    if (usableCrawlPages.length === 0 && allCrawlPages.length > 0) {
      if (robotsBlockedCount > 0 || accessDeniedCount > 0) {
        finalStatus = 'blocked';
        finalStage  = 'Crawl Blocked by Target';
        finalMsg    = robotsBlockedCount > 0
          ? `All ${allCrawlPages.length} discovered pages were disallowed by target robots.txt. SEO health score unavailable.`
          : `Target server denied crawler access (HTTP 403/429/Access Controls). SEO health score unavailable.`;
      } else if (connErrorCount > 0) {
        finalStatus = 'failed';
        finalStage  = 'Host Unreachable / Connection Failed';
        finalMsg    = `Could not establish network connection to target host or requests timed out. SEO health score unavailable.`;
      } else {
        finalStatus = 'partial';
        finalStage  = 'Insufficient Usable Data';
        finalMsg    = `Crawl completed with 0 usable HTML pages. SEO health score unavailable.`;
      }
    } else if (usableCrawlPages.length > 0 && isPartial) {
      finalStatus = 'partial';
      finalStage  = 'Partial Crawl Complete';
      finalMsg    = `Crawl limit (${maxPages} pages) reached. Scored on ${usableCrawlPages.length} analyzed pages (provisional score).`;
    }

    const discoveredCount = Math.max(visited.size, pageCount, allCrawlPages.length);
    const analyzedCount = usableCrawlPages.length;
    const skippedCount = Math.max(0, discoveredCount - analyzedCount);

    db.prepare(`UPDATE audits SET status = ?, current_stage = ?, current_activity = ?,
      pages_discovered = ?, pages_analyzed = ?, pages_skipped = ?,
      finished_at = ? WHERE id = ?`)
      .run(finalStatus, finalStage, finalMsg, discoveredCount, analyzedCount, skippedCount, new Date().toISOString(), auditId);

    // Force-flush PureJsDatabase so 'completed' status is on disk immediately.
    if (typeof db.forceSave === 'function') db.forceSave();

    console.log(`✅ Audit ${auditId}: ${pageCount} pages, ${issueCount} issues, avg depth ${avgDepth}, status: ${finalStatus}`);

    // Trigger registered automation workflows (non-blocking)
    try {
      const { triggerAuditAutomations } = require('./automationEngine');
      triggerAuditAutomations(auditId, 'audit_completed', {
        pagesCrawled: pageCount,
        issuesFound: issueCount,
        finalStatus
      }).catch(wfErr => console.warn(`[CRAWLER] Automation trigger non-fatal notice: ${wfErr.message}`));
    } catch (wfLoadErr) {
      console.warn(`[CRAWLER] Could not trigger automations: ${wfLoadErr.message}`);
    }

  } catch (err) {
    console.error(`❌ Audit ${auditId} failed:`, err.message);
    if (isCancelled(auditId)) {
      // Cancelled during error — status already set by route
      _cleanupCancel(auditId);
      return;
    }
    db.prepare(`UPDATE audits SET status = 'failed', error_message = ?,
      current_stage = 'Audit Failed', current_activity = ?, finished_at = ? WHERE id = ?`)
      .run(err.message, err.message, new Date().toISOString(), auditId);

    // Trigger failure workflows if configured
    try {
      const { triggerAuditAutomations } = require('./automationEngine');
      triggerAuditAutomations(auditId, 'audit_failed', { error: err.message })
        .catch(() => {});
    } catch {}
  } finally {
    _cleanupCancel(auditId);
  }
}

// ─── Single Page Crawl Worker ─────────────────────────────────────────────────

async function crawlSinglePage({ item, auditId, baseUrl, baseDomain, sitemapUrls,
  robotsObj, timeout, maxSizeKb, isLocalMode, maxDepth, crawlDelay, onNewLinks }) {
  const db = getDB();

  // Pre-insert stub so progress is visible immediately
  let pageId;
  try {
    const info = db.prepare(`INSERT OR IGNORE INTO audit_pages
      (audit_id, url, normalized_url, crawl_depth, is_in_sitemap, status)
      VALUES (?, ?, ?, ?, ?, 'pending')`).run(
      auditId, item.url, item.url, item.depth,
      sitemapUrls.has(item.url) ? 1 : 0
    );
    pageId = info.lastInsertRowid;
    if (!pageId) {
      const existing = db.prepare('SELECT id FROM audit_pages WHERE audit_id = ? AND url = ?').get(auditId, item.url);
      if (existing) pageId = existing.id;
    }
  } catch {
    const existing = db.prepare('SELECT id FROM audit_pages WHERE audit_id = ? AND url = ?').get(auditId, item.url);
    if (existing) pageId = existing.id;
  }

  // ── Fetch with retry ──────────────────────────────────────────────────────
  let result;
  let retries = item.retries || 0;
  const maxRetries = 2;

  while (retries <= maxRetries) {
    result = await fetchPageWithRedirects(item.url, timeout, maxSizeKb, isLocalMode);

    // Don't retry permanent errors
    if (result.status === 404 || result.status === 410 ||
        (result.status >= 400 && result.status < 408)) break;

    // Retry on timeout (408), server errors (5xx), connection errors (0)
    if ((result.status === 408 || result.status === 0 || result.status >= 500) &&
        retries < maxRetries) {
      retries++;
      const backoff = retries * 1500;
      await new Promise(r => setTimeout(r, backoff));
      // Slow down on 429
      if (result.status === 429) await new Promise(r => setTimeout(r, 5000));
      continue;
    }
    break;
  }

  // ── Update page record ─────────────────────────────────────────────────────
  try {
    let urlParamsCount = 0, hasTrackingParams = 0;
    try {
      const pu = new URL(item.url);
      urlParamsCount    = Array.from(pu.searchParams.keys()).length;
      hasTrackingParams = TRACKING_PARAMS.some(p => pu.searchParams.has(p)) ? 1 : 0;
    } catch {}

    let pageStatus = 'fetched';
    let pageIndexable = null;
    let pageIndexReason = null;

    if (result.status === 404 || result.status === 410) {
      pageStatus = 'not_found';
      pageIndexable = 0;
      pageIndexReason = `HTTP ${result.status} Not Found`;
    } else if (result.status === 403 || result.status === 401) {
      pageStatus = 'access_denied';
      pageIndexable = 0;
      pageIndexReason = `HTTP ${result.status} Access Denied`;
    } else if (result.status === 429) {
      pageStatus = 'rate_limited';
      pageIndexable = null;
      pageIndexReason = 'Unknown — rate limited (HTTP 429)';
    } else if (result.status === 408) {
      pageStatus = 'timeout';
      pageIndexable = null;
      pageIndexReason = 'Unknown — request timed out';
    } else if (result.status === 0) {
      pageStatus = 'connection_error';
      pageIndexable = null;
      pageIndexReason = `Unknown — connection failed (${result.error || 'network error'})`;
    } else if (result.status >= 500) {
      pageStatus = 'server_error';
      pageIndexable = null;
      pageIndexReason = `Unknown — server error (HTTP ${result.status})`;
    }

    db.prepare(`UPDATE audit_pages SET
      http_status = ?, response_time = ?, redirect_url = ?, content_type = ?,
      redirect_chain = ?, redirect_hops = ?, is_redirect_loop = ?,
      url_params_count = ?, has_tracking_params = ?, status = ?,
      is_indexable = ?, indexability_reason = ?
      WHERE id = ?`).run(
      result.status, result.responseTime,
      result.finalUrl !== item.url ? result.finalUrl : null,
      result.contentType, JSON.stringify(result.redirectChain || []),
      result.redirectHops || 0, result.isRedirectLoop ? 1 : 0,
      urlParamsCount, hasTrackingParams,
      pageStatus, pageIndexable, pageIndexReason,
      pageId
    );
  } catch {}

  // ── Parse HTML ────────────────────────────────────────────────────────────
  if (!result.data || typeof result.data !== 'string' ||
      !result.contentType.includes('html')) {
    // If response was not HTML or had no data, do not overwrite failure status to 'analyzed'
    return;
  }

  let $ = cheerio.load(result.data);
  let links = extractLinks($, baseUrl, item.url);
  let jsComparison = null;

  // ── Smart JS rendering decision ───────────────────────────────────────────
  if (needsJsRendering(result.data, $)) {
    try {
      jsComparison = await compareRawVsRendered(result.data, item.url);
      if (jsComparison?.comparison?.jsGeneratedLinks) {
        for (const jsLink of jsComparison.comparison.jsGeneratedLinks) {
          const norm = normalizeUrl(jsLink, item.url, true);
          if (norm && !shouldSkipUrl(norm)) {
            links.push({ url: norm, anchor: '[JS Rendered]', type: 'internal', rel: [] });
          }
        }
      }
    } catch {}
  }

  db.prepare('UPDATE audit_pages SET js_rendering_info = ? WHERE id = ?')
    .run(jsComparison ? JSON.stringify(jsComparison) : null, pageId);

  // ── Analyze page (all SEO checks — single parse, stored to DB) ────────────
  if (result.status >= 200 && result.status < 400) {
    try {
      await analyzePage(auditId, pageId, item.url, $, result, links, baseUrl);
    } catch (e) {
      console.warn(`Page analysis error for ${item.url}:`, e.message);
    }
  }

  // ── Store links (batched in one transaction — no per-link disk flush) ────
  if (links.length > 0) {
    const insertLink = db.prepare(
      `INSERT INTO page_links (audit_id, source_page_id, target_url, anchor_text, link_type, rel_attrs)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const insertLinksBatch = db.transaction((lks) => {
      for (const link of lks) {
        try {
          insertLink.run(auditId, pageId, link.url, link.anchor, link.type, JSON.stringify(link.rel));
        } catch {}
      }
    });
    try { insertLinksBatch(links); } catch {}
  }


  // ── Discover new internal links for queue ─────────────────────────────────
  if (typeof onNewLinks === 'function') {
    const internalLinks = links.filter(l => l.type === 'internal');
    onNewLinks(internalLinks, item.depth);
  }

  db.prepare('UPDATE audit_pages SET status = ? WHERE id = ?').run('analyzed', pageId);
}

// ─── Near-Duplicate Detection (Jaccard word similarity, optimized) ────────────
// Pre-computes word sets once; uses upper-bound early-exit to skip pairs that
// cannot reach the threshold. Same semantics, threshold, and issue output as before.

async function detectNearDuplicates(auditId) {
  const db = getDB();
  try {
    const pages = db.prepare(`SELECT id, url, page_title, content_hash, word_count
      FROM audit_pages WHERE audit_id = ? AND http_status = 200 AND word_count > 50`)
      .all(auditId);

    if (pages.length < 2) return; // nothing to compare

    const threshold = 0.75;
    const flagged   = new Set();

    // Pre-compute word sets ONCE — O(N) tokenisations instead of O(N²)
    const wordSets = pages.map(p => {
      const words = (p.page_title || '')
        .toLowerCase()
        .split(/\W+/)
        .filter(w => w.length > 3);
      return { page: p, set: new Set(words), size: words.length };
    });

    for (let i = 0; i < wordSets.length; i++) {
      if (flagged.has(wordSets[i].page.id)) continue;
      const { set: setA, size: sizeA, page: pageA } = wordSets[i];
      if (sizeA < 3) continue;

      for (let j = i + 1; j < wordSets.length; j++) {
        if (flagged.has(wordSets[j].page.id)) continue;

        const { set: setB, size: sizeB, page: pageB } = wordSets[j];
        if (sizeB < 3) continue;

        // Skip exact duplicates (already handled by issueEngine)
        if (pageA.content_hash && pageA.content_hash === pageB.content_hash) continue;

        // Upper-bound early exit: Jaccard ≤ min(|A|,|B|) / max(|A|,|B|).
        // When this ceiling is below threshold, no intersection can qualify.
        const upperBound = Math.min(sizeA, sizeB) / Math.max(sizeA, sizeB);
        if (upperBound < threshold) continue;

        // Compute real Jaccard similarity
        let intersection = 0;
        for (const w of setA) { if (setB.has(w)) intersection++; }
        const union = sizeA + sizeB - intersection; // |A∪B| = |A|+|B|-|A∩B|
        const similarity = union > 0 ? intersection / union : 0;

        if (similarity >= threshold) {
          flagged.add(pageB.id);
          try {
            db.prepare(`INSERT INTO seo_issues
              (audit_id, page_id, category, issue_code, title, description, severity, impact,
               recommendation, current_value, recommended_value, status)
              VALUES (?, ?, 'content', 'NEAR_DUPLICATE_CONTENT', ?, ?, 'medium', ?, ?, ?, ?, 'open')`)
              .run(
                auditId, pageB.id,
                `Near-Duplicate Content Detected (${Math.round(similarity*100)}% similar)`,
                `"${pageB.page_title || pageB.url}" is ${Math.round(similarity*100)}% similar to "${pageA.page_title || pageA.url}"`,
                'Near-duplicate pages split ranking signals and confuse search intent classification.',
                'Differentiate content significantly, redirect one to the other, or implement a canonical tag.',
                pageB.url,
                pageA.url
              );
          } catch {}
        }
      }
    }
  } catch (e) {
    console.warn('Near-duplicate detection error:', e.message);
  }
}


module.exports = {
  runCrawl,
  cancelCrawl,
  isCancelled,
  fetchPage: fetchPageWithRedirects,
  fetchPageWithRedirects,
  normalizeUrl,
  isBlockedUrl,
  extractLinks,
  needsJsRendering
};
