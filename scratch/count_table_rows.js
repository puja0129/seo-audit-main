const fs = require('fs');
const data = JSON.parse(fs.readFileSync('storage/seo_audit_data.json', 'utf8'));
for (const [t, rows] of Object.entries(data.tables || {})) {
  console.log(t.padEnd(25), ':', Array.isArray(rows) ? rows.length : 0);
}
