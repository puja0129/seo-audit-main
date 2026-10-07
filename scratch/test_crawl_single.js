const { initDatabase, getDB } = require('../database/init');
const { fetchPageWithRedirects, extractLinks } = require('../services/crawler');
const { analyzePage } = require('../services/pageAnalyzer');
const cheerio = require('cheerio');

(async () => {
  initDatabase();
  const db = getDB();
  const auditId = 'test_single_123';
  const url = 'http://127.0.0.1:4000/';

  console.log('Fetching homepage...');
  const res = await fetchPageWithRedirects(url, 5000, 2048, true);
  console.log('Fetch result:', { status: res.status, len: res.data?.length, contentType: res.contentType });

  const $ = cheerio.load(res.data);
  const links = extractLinks($, url, url);
  console.log('Discovered links count:', links.length);

  console.log('Testing analyzePage...');
  await analyzePage(auditId, 999999, url, $, res, links, url);
  console.log('analyzePage completed!');
})();
