const fs = require('fs');

const raw = fs.readFileSync('storage/seo_audit_data.json', 'utf8');
const data = JSON.parse(raw);

const pages = (data.tables.audit_pages || []).filter(p => p.audit_id === '96a45c37-2356-49a2-90da-a28d18b5ad88');
console.log('Pages count:', pages.length);
console.log('Page statuses:', [...new Set(pages.map(p => p.status))]);
console.log('Page http_statuses:', [...new Set(pages.map(p => p.http_status))]);
console.log('Page content lengths:', pages.map(p => (p.raw_html || '').length).slice(0, 5));

