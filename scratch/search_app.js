const fs = require('fs');
const lines = fs.readFileSync('public/js/app.js','utf8').split('\n');
lines.forEach((l,i) => {
  if (l.includes('function navigate(')) console.log('Found navigate at line', i+1);
  if (l.includes('case \'detailed-audit\':')) console.log('Found detailed-audit case at line', i+1);
});
