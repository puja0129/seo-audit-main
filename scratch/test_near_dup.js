const { initDatabase, getDB } = require('../database/init');
const { detectNearDuplicates } = require('../services/crawler');

(async () => {
  initDatabase();
  const db = getDB();
  const auditId = 'ebd78808-2b76-4eea-92fd-aa11de084f7d';

  console.log('Testing detectNearDuplicates...');
  const t0 = Date.now();
  // detectNearDuplicates isn't directly exported, let's extract or test it
  const crawler = require('../services/crawler');
  console.log('Crawler exports:', Object.keys(crawler));
})();
