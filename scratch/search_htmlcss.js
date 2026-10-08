const fs = require('fs');

// Search index.html
const html = fs.readFileSync('public/index.html', 'utf8');
const htmlLines = html.split('\n');
console.log('=== index.html matches ===');
htmlLines.forEach((l, i) => {
  if (/pdf|download|report|protectedReport|viewer|watermark|shield|pdfAction|genPdf|viewPdf/i.test(l)) {
    console.log((i+1) + ': ' + l.trim().slice(0, 140));
  }
});

// Search app.css
console.log('\n=== app.css matches ===');
const css = fs.readFileSync('public/css/app.css', 'utf8');
const cssLines = css.split('\n');
cssLines.forEach((l, i) => {
  if (/protected|watermark|shield|user-role|user-select|print/i.test(l)) {
    console.log((i+1) + ': ' + l.trim().slice(0, 140));
  }
});
