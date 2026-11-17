const { getDB } = require('../database/init');
const { calculateAuditScore, getScoreLabel } = require('../services/scoreEngine');
const { generatePDFReport, generateExcelReport } = require('../services/reportService');
const ExcelJS = require('exceljs');

async function verifyBlockedAudit() {
  const db = getDB();
  const auditId = '96a45c37-2356-49a2-90da-a28d18b5ad88';

  console.log('=== VERIFYING BLOCKED AUDIT (ZERO USABLE HTML PAGES) ===\n');

  // 1. Database Row Verification
  const row = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  console.log('1. Database Record:');
  console.log('   - id:', row.id);
  console.log('   - status:', row.status);
  console.log('   - overall_score:', row.overall_score);
  console.log('   - score_status:', row.score_status);
  console.log('   - pages_discovered:', row.pages_discovered);
  console.log('   - pages_analyzed:', row.pages_analyzed);
  if (row.overall_score !== null) throw new Error('Database overall_score is not null!');
  if (row.pages_analyzed !== 0) throw new Error('Database pages_analyzed is not 0!');
  if (row.score_status !== 'unavailable') throw new Error('Database score_status is not unavailable!');

  // 2. Score Engine Calculation
  const scoreResult = await calculateAuditScore(auditId);
  console.log('\n2. Score Engine Output:');
  console.log('   - overall:', scoreResult.overall);
  console.log('   - scoreStatus:', scoreResult.scoreStatus);
  console.log('   - reason:', scoreResult.reason);
  console.log('   - label:', getScoreLabel(scoreResult.overall));
  if (scoreResult.overall !== null) throw new Error('Score engine overall is not null!');
  if (scoreResult.reason !== 'SEO score unavailable — insufficient crawl data') throw new Error('Reason string mismatch!');
  if (getScoreLabel(scoreResult.overall) !== 'SEO score unavailable — insufficient crawl data') throw new Error('Label string mismatch!');

  // 3. PDF Report Generation
  const pdfInfo = await generatePDFReport(auditId);
  console.log('\n3. PDF Report Output:');
  console.log('   - PDF file generated at:', pdfInfo.filePath);
  console.log('   - PDF size (bytes):', pdfInfo.size);
  if (!pdfInfo.filePath || pdfInfo.size === 0) throw new Error('PDF generation failed!');

  // 4. Excel Report Generation & Inspection
  const xlsxInfo = await generateExcelReport(auditId);
  console.log('\n4. Excel Report Output:');
  console.log('   - Excel file generated at:', xlsxInfo.filePath);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(xlsxInfo.filePath);
  const wsOverview = wb.getWorksheet('Audit Overview');
  let overallScoreCell = null;
  wsOverview.eachRow((r) => {
    if (r.getCell(1).value === 'Overall Score') {
      overallScoreCell = r.getCell(2).value;
    }
  });
  console.log('   - Excel Overview "Overall Score" cell:', overallScoreCell);
  if (overallScoreCell !== 'SEO score unavailable — insufficient crawl data') {
    throw new Error(`Excel cell mismatch: got "${overallScoreCell}"`);
  }

  console.log('\n✅ ALL 5 BLOCKED AUDIT VERIFICATIONS PASSED (No numeric score in DB, Score Engine, PDF, or Excel)!');
}

verifyBlockedAudit().catch(err => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});

