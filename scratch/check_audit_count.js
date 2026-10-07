const { getDB } = require('./database/init');
const db = getDB();
const count = db.prepare('SELECT COUNT(*) as c FROM audits').get();
console.log('Audits count in DB:', count);
