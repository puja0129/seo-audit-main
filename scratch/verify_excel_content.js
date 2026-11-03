const ExcelJS = require('exceljs');

async function checkExcel() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile('D:\\seo-audit-main\\storage\\reports\\seo_audit_www.linkedin.com_1793705260994.xlsx');
  const ws = wb.getWorksheet('Audit Overview');
  ws.eachRow((row, rowNumber) => {
    console.log(`Row ${rowNumber}:`, row.getCell(1).value, '=>', row.getCell(2).value);
  });
}

checkExcel().catch(console.error);

