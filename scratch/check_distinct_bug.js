const db = require('../database/init').getDB();

// Test SELECT DISTINCT domain (without COUNT) - should deduplicate
const distinct1 = db.prepare('SELECT DISTINCT domain FROM audits WHERE domain IS NOT NULL').all();
console.log('SELECT DISTINCT domain count:', distinct1.length, '(expected ~10, actual unique domains)');
console.log('First 5:', distinct1.slice(0,5).map(r => r.domain));

// Test COUNT(DISTINCT domain) as cnt - should be 10
const distinct2 = db.prepare('SELECT COUNT(DISTINCT domain) as cnt FROM audits WHERE domain IS NOT NULL').get();
console.log('COUNT(DISTINCT domain):', distinct2);

// Manual distinct check
const allDomains = db.prepare('SELECT domain FROM audits WHERE domain IS NOT NULL').all();
const uniqueSet = new Set(allDomains.map(r => r.domain));
console.log('Manual unique domains:', uniqueSet.size, [...uniqueSet]);

