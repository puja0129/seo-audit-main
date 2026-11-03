const db = require('../database/init').getDB();
const p = db.prepare('SELECT * FROM audit_pages WHERE http_status = 200 LIMIT 1').get() || db.prepare('SELECT * FROM audit_pages LIMIT 1').get();
console.log('Columns in audit_pages:', Object.keys(p || {}));
console.log('Sample row:', JSON.stringify(p, null, 2));

