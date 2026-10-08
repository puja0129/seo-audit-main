const fs = require('fs');
const c = fs.readFileSync('public/js/app.js', 'utf8');
const lines = c.split('\n');
lines.forEach((l, i) => {
  if (/pdf|download|report|generatePDF|viewReport|viewPDF|viewUrl|downloadUrl|protectedReport/i.test(l)) {
    console.log(i + 1, l.trim().slice(0, 140));
  }
});
