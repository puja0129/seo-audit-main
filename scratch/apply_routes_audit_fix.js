const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'routes', 'audit.js');
let content = fs.readFileSync(filePath, 'utf8');

// Target 1
const target1 = `if (auditRecord && (auditRecord.status === 'completed' || auditRecord.status === 'partial')) {`;
const replacement1 = `if (auditRecord && (auditRecord.status === 'completed' || auditRecord.status === 'partial' || auditRecord.status === 'blocked')) {`;

// Target 2
const target2 = `if (audit.status === 'completed' || audit.status === 'partial') {
      progressPct = 100;`;
const replacement2 = `if (audit.status === 'completed' || audit.status === 'partial' || audit.status === 'blocked') {
      progressPct = 100;`;

// Target 3
const target3 = `if (freshRecord && (freshRecord.status === 'completed' || freshRecord.status === 'partial')) {`;
const replacement3 = `if (freshRecord && (freshRecord.status === 'completed' || freshRecord.status === 'partial' || freshRecord.status === 'blocked')) {`;

// Normalize line endings
const normContent = content.replace(/\r\n/g, '\n');
const normT1 = target1.replace(/\r\n/g, '\n');
const normR1 = replacement1.replace(/\r\n/g, '\n');
const normT2 = target2.replace(/\r\n/g, '\n');
const normR2 = replacement2.replace(/\r\n/g, '\n');
const normT3 = target3.replace(/\r\n/g, '\n');
const normR3 = replacement3.replace(/\r\n/g, '\n');

if (!normContent.includes(normT1)) {
  console.error('Target 1 not found in routes/audit.js');
  process.exit(1);
}
if (!normContent.includes(normT2)) {
  console.error('Target 2 not found in routes/audit.js');
  process.exit(1);
}
if (!normContent.includes(normT3)) {
  console.error('Target 3 not found in routes/audit.js');
  process.exit(1);
}

let updated = normContent.replace(normT1, normR1);
updated = updated.replace(normT2, normR2);
updated = updated.replace(normT3, normR3);

const finalContent = content.includes('\r\n') ? updated.replace(/\n/g, '\r\n') : updated;
fs.writeFileSync(filePath, finalContent, 'utf8');
console.log('Successfully updated routes/audit.js');

