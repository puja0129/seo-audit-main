const { generatePDFReport, generateExcelReport } = require('../services/reportService');

async function testLinkedInReports() {
  const auditId = '96a45c37-2356-49a2-90da-a28d18b5ad88';
  console.log('Testing PDF Report generation for LinkedIn audit...');
  const pdfPath = await generatePDFReport(auditId);
  console.log('✅ Generated PDF Report at:', pdfPath);

  console.log('Testing Excel Report generation for LinkedIn audit...');
  const excelPath = await generateExcelReport(auditId);
  console.log('✅ Generated Excel Report at:', excelPath);
}

testLinkedInReports().catch(err => {
  console.error('❌ Report Generation Failed:', err);
  process.exit(1);
});

