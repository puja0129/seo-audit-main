/**
 * External Link Analysis Service
 *
 * Verifies external links discovered during crawl.
 * - Does NOT recursively crawl external domains
 * - Only sends HTTP HEAD (or GET fallback) requests to external URLs
 * - Caches results to avoid re-checking the same URL across pages
 * - Runs independently from the main crawl pipeline
 * - Generates actionable SEO issues from results
 *
 * RULES:
 * - Never fabricates status codes
 * - On timeout/error: marks as CHECK_FAILED (not broken)
 * - Suspicious URLs flagged for human review
 */

'use strict';

const axios   = require('axios');
const { URL } = require('url');
const { getDB } = require('../database/init');

// ─── Constants ────────────────────────────────────────────────────────────────

const CHECK_TIMEOUT_MS  = 8000;
const CACHE_TTL_MS      = 24 * 60 * 60 * 1000; // 24 hours
const MAX_LINKS_TO_CHECK = 100; // cap to avoid abuse
const CONCURRENT_CHECKS  = 5;

// ─── Suspicious URL patterns ──────────────────────────────────────────────────

const SUSPICIOUS_PATTERNS = [
  /\b(casino|poker|slots?|gambling|bet365|betway|unibet)\b/i,
  /\b(viagra|cialis|pharmacy|cheap.meds|online.drugs)\b/i,
  /\b(payday.loan|quick.cash|instant.loan)\b/i,
  /\b(download.crack|keygen|warez|pirat)\b/i
];

function isSuspiciousUrl(url) {
  return SUSPICIOUS_PATTERNS.some(r => r.test(url));
}

// ─── Cache Management ─────────────────────────────────────────────────────────

function getCachedResult(db, url) {
  try {
    const cached = db.prepare('SELECT * FROM external_link_cache WHERE url = ?').get(url);
    if (!cached) return null;
    const age = Date.now() - new Date(cached.checked_at).getTime();
    if (age > CACHE_TTL_MS) return null; // expired
    return cached;
  } catch { return null; }
}

function storeCachedResult(db, data) {
  try {
    db.prepare(`INSERT OR REPLACE INTO external_link_cache
      (url, status, checked_at, response_time_ms, redirect_target, is_broken, error, rel_attributes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      data.url, data.status, new Date().toISOString(),
      data.responseTimeMs || null, data.redirectTarget || null,
      data.isBroken ? 1 : 0, data.error || null,
      data.relAttributes || null
    );
  } catch {}
}

// ─── HTTP Check for Single External URL ───────────────────────────────────────

async function checkExternalUrl(url) {
  const start = Date.now();
  try {
    // Validate URL first
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { url, status: 0, isBroken: false, error: 'Non-HTTP protocol', responseTimeMs: 0 };
    }

    // Try HEAD first (lighter), fall back to GET if HEAD returns unusual status
    let response;
    try {
      response = await axios.head(url, {
        timeout: CHECK_TIMEOUT_MS,
        maxRedirects: 3,
        validateStatus: () => true,
        headers: { 'User-Agent': 'SEOAuditBot/2.0 (link checker)' }
      });
    } catch {
      // HEAD not allowed or timed out — try GET with small size limit
      response = await axios.get(url, {
        timeout: CHECK_TIMEOUT_MS,
        maxRedirects: 3,
        validateStatus: () => true,
        headers: { 'User-Agent': 'SEOAuditBot/2.0 (link checker)', 'Range': 'bytes=0-0' }
      });
    }

    const status = response.status;
    const redirectTarget = response.request?.res?.responseUrl || null;
    const responseTimeMs = Date.now() - start;

    return {
      url,
      status,
      isBroken: status === 404 || status >= 500 || status === 410,
      isRedirect: status >= 300 && status < 400,
      redirectTarget: redirectTarget !== url ? redirectTarget : null,
      isHttp: url.startsWith('http:') && !url.startsWith('https:'),
      responseTimeMs,
      error: null
    };

  } catch (err) {
    const msg = err.code === 'ECONNABORTED' ? 'Timeout' :
                err.code === 'ENOTFOUND'    ? 'DNS failed (domain may not exist)' :
                err.code === 'ECONNREFUSED' ? 'Connection refused' :
                (err.message || 'Unknown error').substring(0, 100);
    return {
      url,
      status: 0,
      isBroken: ['ENOTFOUND', 'ECONNREFUSED'].includes(err.code), // timeout ≠ broken
      error: msg,
      responseTimeMs: Date.now() - start
    };
  }
}

// ─── Run External Link Analysis for an Audit ─────────────────────────────────

async function runExternalLinkAnalysis(auditId) {
  const db = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { status: 'error', reason: 'Audit not found' };

  // Check if external link checking is enabled
  const setting = db.prepare("SELECT value FROM settings WHERE key = 'external_link_check_enabled'").get();
  if (setting?.value === '0') return { status: 'disabled', reason: 'External link checking disabled in settings' };

  // Get all unique external links discovered during crawl
  let externalLinks = [];
  try {
    externalLinks = db.prepare(`SELECT DISTINCT target_url, source_page_id, anchor_text, rel_attribute
      FROM page_links WHERE audit_id = ? AND link_type = 'external' AND target_url IS NOT NULL
      ORDER BY id ASC LIMIT ?`).all(auditId, MAX_LINKS_TO_CHECK);
  } catch {
    // Fallback: just get distinct external URLs
    externalLinks = db.prepare(`SELECT DISTINCT target_url FROM page_links
      WHERE audit_id = ? AND link_type = 'external' LIMIT ?`).all(auditId, MAX_LINKS_TO_CHECK);
  }

  if (externalLinks.length === 0) {
    return { status: 'completed', checked: 0, reason: 'No external links found' };
  }

  // Deduplicate by normalized URL (strip fragment: #section doesn't affect HTTP check)
  const urlToLinks = new Map();
  for (const link of externalLinks) {
    let u = link.target_url;
    try { u = new URL(link.target_url).href.replace(/#.*$/, ''); } catch {}
    if (!urlToLinks.has(u)) urlToLinks.set(u, []);
    urlToLinks.get(u).push(link);
  }

  const uniqueUrls = [...urlToLinks.keys()];
  const checked = [];
  let errorCount = 0;

  // Process in batches of CONCURRENT_CHECKS
  for (let i = 0; i < uniqueUrls.length; i += CONCURRENT_CHECKS) {
    const batch = uniqueUrls.slice(i, i + CONCURRENT_CHECKS);
    const batchPromises = batch.map(async (url) => {
      // Check cache first
      const cached = getCachedResult(db, url);
      if (cached) {
        return { ...cached, fromCache: true };
      }

      const result = await checkExternalUrl(url).catch(err => ({
        url, status: 0, isBroken: false, error: err.message, responseTimeMs: 0
      }));
      storeCachedResult(db, result);
      return result;
    });

    const batchResults = await Promise.allSettled(batchPromises);
    for (const r of batchResults) {
      if (r.status === 'fulfilled') {
        checked.push(r.value);
      } else {
        errorCount++;
      }
    }

    // Polite delay between batches (reduced from 300ms — still respectful of target servers)
    if (i + CONCURRENT_CHECKS < uniqueUrls.length) {
      await new Promise(resolve => setTimeout(resolve, 150));
    }
  }


  // Generate SEO issues
  generateExternalLinkIssues(db, auditId, checked, urlToLinks);

  return {
    status: 'completed',
    checked: checked.length,
    broken: checked.filter(c => c.isBroken).length,
    errors: errorCount,
    redirects: checked.filter(c => c.isRedirect).length,
    http: checked.filter(c => c.isHttp).length
  };
}

// ─── Generate SEO Issues from External Link Results ───────────────────────────

function generateExternalLinkIssues(db, auditId, results, urlToLinks) {
  const brokenLinks   = results.filter(r => r.isBroken);
  const httpLinks     = results.filter(r => r.isHttp);
  const suspiciousLinks = results.filter(r => isSuspiciousUrl(r.url));

  function insertLinkIssue(code, title, description, severity, current, recommended, pageId = null) {
    try {
      db.prepare(`INSERT INTO seo_issues
        (audit_id, page_id, category, issue_code, title, description, severity,
         impact, recommendation, current_value, recommended_value, status)
        VALUES (?, ?, 'links', ?, ?, ?, ?,
         'Broken or problematic external links harm user experience and may signal low content quality.',
         ?, ?, ?, 'open')`).run(
        auditId, pageId, code, title, description, severity,
        'Update or remove the link. Use rel="nofollow" for untrusted links.',
        current, recommended
      );
    } catch {}
  }

  // Broken external links
  for (const link of brokenLinks.slice(0, 10)) {
    const pageId = urlToLinks.get(link.url)?.[0]?.source_page_id || null;
    insertLinkIssue(
      'BROKEN_EXTERNAL_LINK',
      `Broken external link: ${link.url.substring(0, 60)}`,
      `External link returns HTTP ${link.status || 'error'} (${link.error || 'not accessible'}): ${link.url}`,
      'medium',
      `HTTP ${link.status} — ${link.url}`,
      'HTTP 200 — Link resolves correctly',
      pageId
    );
  }

  // HTTP external links (insecure)
  if (httpLinks.length > 0) {
    insertLinkIssue(
      'HTTP_EXTERNAL_LINKS',
      `${httpLinks.length} external link(s) use HTTP instead of HTTPS`,
      `Linking to HTTP (insecure) resources: ${httpLinks.slice(0, 3).map(l => l.url).join(', ')}`,
      'low',
      `${httpLinks.length} HTTP external links`,
      'All external links use HTTPS'
    );
  }

  // Suspicious external links
  for (const link of suspiciousLinks.slice(0, 3)) {
    const pageId = urlToLinks.get(link.url)?.[0]?.source_page_id || null;
    insertLinkIssue(
      'SUSPICIOUS_EXTERNAL_LINK',
      `Suspicious external link — human review required: ${link.url.substring(0, 50)}`,
      `External link to potentially low-quality or spammy domain detected. Review manually: ${link.url}`,
      'medium',
      link.url,
      'Remove or add rel="nofollow sponsored" if link cannot be removed',
      pageId
    );
  }
}

// ─── Get External Link Summary ─────────────────────────────────────────────────

function getExternalLinkSummary(auditId) {
  const db = getDB();
  try {
    const links = db.prepare(`SELECT DISTINCT target_url, anchor_text, rel_attribute, link_type
      FROM page_links WHERE audit_id = ? AND link_type = 'external' LIMIT 200`).all(auditId);

    const urlsToCheck = [...new Set(links.map(l => l.target_url).filter(Boolean))];
    const cachedStatuses = [];
    for (const url of urlsToCheck) {
      const cached = getCachedResult(db, url);
      if (cached) cachedStatuses.push(cached);
    }

    return {
      totalExternalLinks:   links.length,
      uniqueExternalDomains: new Set(links.map(l => { try { return new URL(l.target_url).hostname; } catch { return null; } }).filter(Boolean)).size,
      checkedCount:    cachedStatuses.length,
      brokenCount:     cachedStatuses.filter(c => c.is_broken).length,
      httpCount:       links.filter(l => l.target_url?.startsWith('http:')).length,
      nofollowCount:   links.filter(l => (l.rel_attribute || '').includes('nofollow')).length,
      sponsoredCount:  links.filter(l => (l.rel_attribute || '').includes('sponsored')).length,
      links: links.slice(0, 50)
    };
  } catch {
    return { totalExternalLinks: 0 };
  }
}

module.exports = {
  runExternalLinkAnalysis,
  getExternalLinkSummary,
  checkExternalUrl
};
