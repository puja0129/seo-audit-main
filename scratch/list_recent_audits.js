const { initDatabase, getDB } = require('../database/init');

initDatabase();
const db = getDB();
const audits = db.prepare('SELECT id, url, status, pages_analyzed, issues_found, created_at FROM audits ORDER BY created_at DESC LIMIT 5').all();
console.log('Recent audits:', audits);
