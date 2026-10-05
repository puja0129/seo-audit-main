const { getDB, initDatabase } = require('../database/init');
initDatabase();
const db = getDB();
console.log('audit_checks exists:', Boolean(db.tables && db.tables.audit_checks));
if (db.tables && db.tables.audit_checks) {
  console.log('audit_checks count:', db.tables.audit_checks.length);
}
