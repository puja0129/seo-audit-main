const { initDatabase, getDB } = require('../database/init');
const { analyzeRobots } = require('../services/robotsService');
const { analyzeSitemap } = require('../services/sitemapService');
const robotsParser = require('robots-parser');

(async () => {
  initDatabase();
  const db = getDB();
  const auditId = 'test_disc_123';
  const baseUrl = 'http://127.0.0.1:4000/';

  console.log('1. Testing analyzeRobots...');
  const r = await analyzeRobots(auditId, baseUrl, 5000);
  console.log('Robots result:', { exists: r.exists, http_status: r.http_status, sitemap: r.sitemap_declared });

  console.log('2. Testing analyzeSitemap...');
  const s = await analyzeSitemap(auditId, baseUrl, 5000);
  console.log('Sitemap result:', { exists: s.exists, total_urls: s.total_urls, urlsList: s.urlsList });
})();
