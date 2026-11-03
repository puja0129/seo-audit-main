const db = require('../database/init').getDB();
const issues = db.prepare("SELECT severity, code, title FROM seo_issues WHERE audit_id = '96a45c37-2356-49a2-90da-a28d18b5ad88'").all();
const counts = {};
issues.forEach(i => counts[i.severity] = (counts[i.severity] || 0) + 1);
console.log('LinkedIn issues by severity:', counts);

