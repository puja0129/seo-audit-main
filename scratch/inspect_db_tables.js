const fs = require('fs');
const path = require('path');
const { getDB, initDatabase } = require('../database/init');

initDatabase();
const db = getDB();

console.log('=== DATABASE DEEP HEALTH INSPECTION ===\n');

const tables = Object.keys(db.tables);
console.log(`Found ${tables.length} tables in PureJsDatabase:`);

const tableStats = {};
for (const t of tables) {
  tableStats[t] = db.tables[t].length;
  console.log(`  • ${t.padEnd(25)}: ${String(tableStats[t]).padStart(6)} rows`);
}

// Check for orphaned records in child tables
const auditIds = new Set(db.tables['audits'].map(a => a.id));
console.log(`\nTotal Valid Audits: ${auditIds.size}`);

const childTables = [
  'audit_pages', 'page_links', 'page_images', 'page_schema',
  'seo_issues', 'sitemap_results', 'robots_results', 'performance_results',
  'backlinks', 'audit_reports', 'ai_insights', 'ai_page_analysis',
  'ai_chat_messages', 'ai_usage', 'audit_keywords', 'serp_results',
  'content_refresh_cache'
];

console.log('\n--- ORPHAN RECORD CHECK ---');
let totalOrphans = 0;
for (const ct of childTables) {
  if (db.tables[ct]) {
    const orphans = db.tables[ct].filter(r => r.audit_id && !auditIds.has(r.audit_id));
    if (orphans.length > 0) {
      console.log(`  ⚠️ Table ${ct}: ${orphans.length} orphan records found!`);
      totalOrphans += orphans.length;
    } else {
      console.log(`  ✅ Table ${ct}: 0 orphans`);
    }
  }
}
console.log(`Total Orphan Records Across System: ${totalOrphans}`);

// Check user device bindings and session validity
const userIds = new Set(db.tables['users'].map(u => u.id));
const orphanSessions = (db.tables['sessions'] || []).filter(s => !userIds.has(s.user_id));
const orphanDevices = (db.tables['user_devices'] || []).filter(d => !userIds.has(d.user_id));
console.log(`\nOrphan Sessions: ${orphanSessions.length}`);
console.log(`Orphan Devices: ${orphanDevices.length}`);

// Size on disk
const stat = fs.statSync(path.join(__dirname, '..', 'storage', 'seo_audit_data.json'));
console.log(`Database file size on disk: ${(stat.size / (1024 * 1024)).toFixed(2)} MB`);
