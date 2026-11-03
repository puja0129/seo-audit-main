const fs = require('fs');

const backup = JSON.parse(fs.readFileSync('storage/seo_audit_data.BACKUP_20261101_144705.json', 'utf8'));
console.log('Backup users count:', backup.users ? backup.users.length : 0);
console.log('Backup audits count:', backup.audits ? backup.audits.length : 0);
console.log('Backup reports count:', backup.reports ? backup.reports.length : 0);
if (backup.users) {
  const active = backup.users.filter(u => u.status === 'active').length;
  const disabled = backup.users.filter(u => u.status !== 'active').length;
  console.log('Backup active users:', active, 'disabled:', disabled);
}
if (backup.audits) {
  const completed = backup.audits.filter(a => a.status === 'completed').length;
  const failed = backup.audits.filter(a => a.status === 'failed').length;
  console.log('Backup completed audits:', completed, 'failed:', failed);
  const domains = backup.audits.map(a => a.domain);
  const nonNullDomains = domains.filter(d => d !== null && d !== undefined && d !== '');
  console.log('Backup non-null domains:', nonNullDomains.length);
  console.log('Backup unique domains:', new Set(nonNullDomains).size);
}

