const axios = require('axios');
const xml2js = require('xml2js');
const { getDB } = require('../database/init');
const { URL } = require('url');

async function fetchXml(url, timeout) {
  try {
    const resp = await axios.get(url, {
      timeout,
      headers: { 'User-Agent': 'SEOAuditBot/1.0' },
      validateStatus: () => true,
      maxContentLength: 5 * 1024 * 1024
    });
    return { status: resp.status, data: resp.data };
  } catch (err) {
    return { status: 0, data: null, error: err.message };
  }
}

async function parseXml(xmlStr) {
  return new Promise((resolve, reject) => {
    xml2js.parseString(xmlStr, { explicitArray: false, ignoreAttrs: false }, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

function extractUrlsFromSitemap(parsed) {
  const urls = [];
  if (!parsed) return urls;

  // Standard sitemap
  if (parsed.urlset && parsed.urlset.url) {
    const urlArr = Array.isArray(parsed.urlset.url) ? parsed.urlset.url : [parsed.urlset.url];
    for (const u of urlArr) {
      urls.push({
        loc: u.loc || '',
        lastmod: u.lastmod || null,
        changefreq: u.changefreq || null,
        priority: u.priority || null
      });
    }
  }
  return urls;
}

function extractSitemapIndexUrls(parsed) {
  const sitemaps = [];
  if (parsed && parsed.sitemapindex && parsed.sitemapindex.sitemap) {
    const arr = Array.isArray(parsed.sitemapindex.sitemap)
      ? parsed.sitemapindex.sitemap
      : [parsed.sitemapindex.sitemap];
    for (const s of arr) {
      sitemaps.push(s.loc || '');
    }
  }
  return sitemaps;
}

async function analyzeSitemap(auditId, baseUrl, timeout = 15000) {
  const db = getDB();
  const origin = new URL(baseUrl).origin;

  const candidateUrls = [
    `${origin}/sitemap.xml`,
    `${origin}/sitemap_index.xml`,
    `${origin}/sitemap-index.xml`,
    `${origin}/sitemaps.xml`
  ];

  // Also check robots.txt for sitemap
  const robotsRow = db.prepare('SELECT sitemap_declared FROM robots_results WHERE audit_id = ?').get(auditId);
  if (robotsRow?.sitemap_declared) {
    robotsRow.sitemap_declared.split(',').forEach(u => {
      if (u.trim() && !candidateUrls.includes(u.trim())) candidateUrls.unshift(u.trim());
    });
  }

  let sitemapFound = null;
  let allUrls = [];
  const issues = [];

  for (const candidate of candidateUrls) {
    const { status, data } = await fetchXml(candidate, timeout);
    if (status === 200 && data) {
      sitemapFound = { url: candidate, status, content: data };
      break;
    }
  }

  const resultData = {
    audit_id: auditId,
    sitemap_url: sitemapFound?.url || `${origin}/sitemap.xml`,
    exists: sitemapFound ? 1 : 0,
    accessible: sitemapFound ? 1 : 0,
    http_status: sitemapFound?.status || 404,
    total_urls: 0,
    valid_urls: 0,
    redirect_urls: 0,
    not_found_urls: 0,
    noindex_urls: 0,
    duplicate_urls: 0,
    urls_data: '[]',
    raw_content: sitemapFound?.content ? (typeof sitemapFound.content === 'string' ? sitemapFound.content.substring(0, 50000) : JSON.stringify(sitemapFound.content).substring(0, 50000)) : null,
    issues: '[]'
  };

  if (!sitemapFound) {
    issues.push({ severity: 'high', text: 'XML sitemap not found. Create and submit a sitemap to Google Search Console.' });
    resultData.issues = JSON.stringify(issues);
    db.prepare(`INSERT OR REPLACE INTO sitemap_results
      (audit_id, sitemap_url, exists, accessible, http_status, total_urls, valid_urls, redirect_urls, not_found_urls, noindex_urls, duplicate_urls, urls_data, raw_content, issues)
      VALUES (@audit_id, @sitemap_url, @exists, @accessible, @http_status, @total_urls, @valid_urls, @redirect_urls, @not_found_urls, @noindex_urls, @duplicate_urls, @urls_data, @raw_content, @issues)
    `).run(resultData);
    return { ...resultData, urlsList: [] };
  }

  try {
    const xmlStr = typeof sitemapFound.content === 'string'
      ? sitemapFound.content
      : JSON.stringify(sitemapFound.content);

    const parsed = await parseXml(xmlStr);

    // Check if sitemap index
    const indexUrls = extractSitemapIndexUrls(parsed);
    if (indexUrls.length > 0) {
      // Fetch each child sitemap (limit to 5 for MVP)
      for (const childUrl of indexUrls.slice(0, 5)) {
        const child = await fetchXml(childUrl, timeout);
        if (child.status === 200 && child.data) {
          try {
            const childParsed = await parseXml(typeof child.data === 'string' ? child.data : JSON.stringify(child.data));
            allUrls = allUrls.concat(extractUrlsFromSitemap(childParsed));
          } catch {}
        }
      }
    } else {
      allUrls = extractUrlsFromSitemap(parsed);
    }
  } catch (err) {
    issues.push({ severity: 'medium', text: `Sitemap XML parse error: ${err.message}` });
  }

  // Dedupe
  const seen = new Set();
  const deduped = [];
  for (const u of allUrls) {
    if (!seen.has(u.loc)) { seen.add(u.loc); deduped.push(u); }
    else resultData.duplicate_urls++;
  }

  resultData.total_urls = deduped.length;
  resultData.valid_urls = deduped.length;

  // Quick status checks — run 5 concurrent HEAD requests instead of sequential
  // (preserves timeout, error handling, redirect/404 tracking, and issue generation)
  const SITEMAP_CHECK_CONCURRENCY = 5;
  const urlsToCheck = deduped.slice(0, 20);

  for (let i = 0; i < urlsToCheck.length; i += SITEMAP_CHECK_CONCURRENCY) {
    const batch = urlsToCheck.slice(i, i + SITEMAP_CHECK_CONCURRENCY);
    await Promise.all(batch.map(async (u) => {
      try {
        const check = await axios.head(u.loc, {
          timeout: 5000,
          validateStatus: () => true,
          headers: { 'User-Agent': 'SEOAuditBot/1.0' }
        });
        if (check.status >= 300 && check.status < 400) {
          u.status = 'redirect'; resultData.redirect_urls++;
        } else if (check.status === 404) {
          u.status = '404'; resultData.not_found_urls++; resultData.valid_urls--;
          issues.push({ severity: 'high', text: `Sitemap URL returns 404: ${u.loc}` });
        } else {
          u.status = 'ok';
        }
      } catch { u.status = 'error'; }
    }));
  }


  if (resultData.not_found_urls > 0) {
    issues.push({ severity: 'high', text: `${resultData.not_found_urls} URL(s) in sitemap return 404. Remove them from the sitemap.` });
  }
  if (resultData.duplicate_urls > 0) {
    issues.push({ severity: 'medium', text: `${resultData.duplicate_urls} duplicate URL(s) found in sitemap.` });
  }

  resultData.urls_data = JSON.stringify(deduped.slice(0, 500));
  resultData.issues = JSON.stringify(issues);

  db.prepare(`INSERT OR REPLACE INTO sitemap_results
    (audit_id, sitemap_url, exists, accessible, http_status, total_urls, valid_urls, redirect_urls, not_found_urls, noindex_urls, duplicate_urls, urls_data, raw_content, issues)
    VALUES (@audit_id, @sitemap_url, @exists, @accessible, @http_status, @total_urls, @valid_urls, @redirect_urls, @not_found_urls, @noindex_urls, @duplicate_urls, @urls_data, @raw_content, @issues)
  `).run(resultData);

  return { ...resultData, urlsList: deduped.map(u => u.loc) };
}

module.exports = { analyzeSitemap };
