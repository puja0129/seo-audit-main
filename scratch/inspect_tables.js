const fs = require('fs');

const raw = fs.readFileSync('storage/seo_audit_data.json', 'utf8');
const data = JSON.parse(raw);
console.log('Tables in storage/seo_audit_data.json:', Object.keys(data.tables || {}));
if (data.tables) {
  for (const t of Object.keys(data.tables)) {
    console.log(`Table ${t}: ${data.tables[t].length} rows`);
  }
}

