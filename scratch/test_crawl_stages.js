const { initDatabase, getDB } = require('../database/init');
const { analyzeRobots } = require('../services/robotsService');
const { analyzeSitemap } = require('../services/sitemapService');
const { fetchPageWithRedirects, extractLinks } = require('../services/crawler');
const cheerio = require('cheerio');
const crypto = require('crypto');

(async () => {
  initDatabase();
  const db = getDB();
  const auditId = crypto.randomUUID();
  const baseUrl = 'http://127.0.0.1:4000/';

  db.prepare(`INSERT INTO audits (id, url, domain, status, max_pages, max_depth, audit_mode, created_at)
    VALUES (?, ?, '127.0.0.1', 'pending', 50, 3, 'local', ?)`).run(auditId, baseUrl, new Date().toISOString());

  console.log('[STAGE 2] Testing robots...');
  const t0 = Date.now();
  const robots = await analyzeRobots(auditId, baseUrl, 5000);
  console.log('[STAGE 2] Robots done in', Date.now() - t0, 'ms. Content length:', robots.raw_content?.length);

  console.log('[STAGE 3] Testing sitemap...');
  const t1 = Date.now();
  const sitemap = await analyzeSitemap(auditId, baseUrl, 10000);
  console.log('[STAGE 3] Sitemap done in', Date.now() - t1, 'ms. Found URLs:', sitemap.urlsList?.length);

  console.log('[STAGE 4] Testing single fetch of homepage...');
  const t2 = Date.now();
  const res = await fetchPageWithRedirects(baseUrl, 5000, 1024, true);
  console.log('[STAGE 4] Fetch done in', Date.now() - t2, 'ms. Status:', res.status, 'Body len:', res.data?.length);

  console.log('[STAGE 4b] Testing cheerio + extractLinks...');
  const $ = cheerio.load(res.data);
  const links = extractLinks($, baseUrl, baseUrl);
  console.log('[STAGE 4b] Links extracted:', links.length);

  console.log('Heap:', Math.round(process.memoryUsage().heapUsed / 1024 / 1024), 'MB');
  process.exit(0);
})();
