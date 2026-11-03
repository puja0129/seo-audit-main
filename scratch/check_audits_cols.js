const db = require('../database/init').getDB();
const a = db.prepare('SELECT * FROM audits LIMIT 1').get();
console.log('Columns in audits:', Object.keys(a || {}));

