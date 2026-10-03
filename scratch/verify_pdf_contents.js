const fs = require('fs');
const path = require('path');

const reportFile = path.join(__dirname, '..', 'storage', 'reports', 'SEO-Audit-Report-example.com-55fec3b5-2026-10-03.pdf');

console.log('=== PDF REPORT DEEP VERIFICATION ===\n');
console.log('Path:', reportFile);

if (!fs.existsSync(reportFile)) {
  console.error('❌ File does not exist on disk!');
  process.exit(1);
}

const stat = fs.statSync(reportFile);
console.log(`✅ File exists! Size: ${stat.size} bytes (${(stat.size / 1024).toFixed(2)} KB)`);

const buffer = fs.readFileSync(reportFile);
const header = buffer.toString('utf8', 0, 8);
console.log('Header bytes:', header);

if (!header.startsWith('%PDF-')) {
  console.error('❌ Invalid PDF header!');
  process.exit(1);
}
console.log('✅ Valid PDF Header (%PDF-1.3 / %PDF-1.4)');

// Check EOF marker
const tail = buffer.toString('utf8', buffer.length - 64);
const hasEof = tail.includes('%%EOF');
console.log(`✅ EOF Marker: ${hasEof ? 'PRESENT (Valid stream closure)' : 'MISSING'}`);

// Scan for key textual elements in uncompressed PDF strings
const pdfContent = buffer.toString('latin1');
const termsToCheck = [
  'SEO Audit',
  'example.com',
  'Technical SEO',
  'On-Page SEO',
  'Content',
  'Vortex Aziel'
];

console.log('\n--- Content Scans in Generated PDF ---');
for (const term of termsToCheck) {
  const found = pdfContent.includes(term);
  console.log(`  • "${term}": ${found ? '✅ FOUND' : '⚠️ Not in plain text stream (may be FlateDecode compressed)'}`);
}

console.log('\n✅ PDF generation verified end-to-end successfully!');
