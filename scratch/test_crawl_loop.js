const { initDatabase, getDB } = require('../database/init');
const { analyzeRobots } = require('../services/robotsService');
const { analyzeSitemap } = require('../services/sitemapService');
const { fetchPageWithRedirects, extractLinks, normalizeUrl, isBlockedUrl } = require('../services/crawler');
const { analyzePage } = require('../services/pageAnalyzer');
const cheerio = require('cheerio');
const crypto = require('crypto');

(async () => {
  initDatabase();
  const db = getDB();
  const auditId = crypto.randomUUID();
  const baseUrl = 'http://127.0.0.1:4000/';

  db.prepare(`INSERT INTO audits (id, url, domain, status, max_pages, max_depth, audit_mode, created_at)
    VALUES (?, ?, '127.0.0.1', 'pending', 50, 3, 'local', ?)`).run(auditId, baseUrl, new Date().toISOString());

  const sitemap = await analyzeSitemap(auditId, baseUrl, 10000);
  const sitemapUrls = new Set(sitemap.urlsList || []);

  const res = await fetchPageWithRedirects(baseUrl, 5000, 1024, true);
  const $ = cheerio.load(res.data);
  const links = extractLinks($, baseUrl, baseUrl);

  const queue = [baseUrl, ...links.filter(l => l.type === 'internal').map(l => l.url)];
  const visited = new Set();

  console.log(`Starting loop for ${queue.length} pages...`);

  for (let i = 0; i < queue.length; i++) {
    const pageUrl = queue[i];
    if (visited.has(pageUrl)) continue;
    visited.add(pageUrl);

    console.log(`[PAGE ${i+1}/${queue.length}] Crawling ${pageUrl}...`);
    const pageRes = await fetchPageWithRedirects(pageUrl, 5000, 1024, true);

    const pageRow = {
      audit_id: auditId,
      url: pageUrl,
      normalized_url: pageUrl,
      crawl_depth: 1,
      is_in_sitemap: sitemapUrls.has(pageUrl) ? 1 : 0,
      status: 'fetched',
      http_status: pageRes.status,
      response_time: pageRes.responseTime
    };

    const info = db.prepare(`INSERT OR IGNORE INTO audit_pages
      (audit_id, url, normalized_url, crawl_depth, is_in_sitemap, status, http_status, response_time)
      VALUES (@audit_id, @url, @normalized_url, @crawl_depth, @is_in_sitemap, @status, @http_status, @response_time)`).run(pageRow);
    const pageId = info.lastInsertRowid || db.prepare('SELECT id FROM audit_pages WHERE audit_id = ? AND url = ?').get(auditId, pageUrl)?.id;

    if (pageRes.data && typeof pageRes.data === 'string' && pageRes.contentType.includes('html') && pageRes.status >= 200 && pageRes.status < 400) {
      const page$ = cheerio.load(pageRes.data);
      const pageLinks = extractLinks(page$, baseUrl, pageUrl);
      console.log(`  -> analyzing page ${pageId}...`);
      await analyzePage(auditId, pageId, pageUrl, page$, pageRes, pageLinks, baseUrl);
      console.log(`  -> analyzePage done. Heap: ${Math.round(process.memoryUsage().heapUsed/1024/1024)}MB`);
    }
  }

  console.log('--- ALL PAGES CRAWLED --- Heap:', Math.round(process.memoryUsage().heapUsed/1024/1024), 'MB');
  process.exit(0);
})();
