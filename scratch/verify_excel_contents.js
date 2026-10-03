const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

async function verifyExcel() {
  const xlsFile = path.join(__dirname, '..', 'storage', 'reports', 'seo_audit_example.com_1791012442930.xlsx');
  console.log('=== EXCEL REPORT DEEP VERIFICATION ===\n');
  console.log('File:', xlsFile);

  if (!fs.existsSync(xlsFile)) {
    console.error('❌ Excel file not found!');
    process.exit(1);
  }

  const stat = fs.statSync(xlsFile);
  console.log(`✅ File exists! Size: ${stat.size} bytes (${(stat.size / 1024).toFixed(2)} KB)`);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(xlsFile);

  console.log(`\nWorkbook contains ${workbook.worksheets.length} worksheets:`);
  for (const sheet of workbook.worksheets) {
    console.log(`  • Sheet: "${sheet.name}" (${sheet.rowCount} rows, ${sheet.columnCount} columns)`);
  }
}

verifyExcel().catch(console.error);
