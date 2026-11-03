const fs = require('fs');

const bld = fs.readFileSync('scripts/build_production.js', 'utf8');
const stripFn = bld.slice(bld.indexOf('function stripJsComments'), bld.indexOf('function minifyJs'));
eval(stripFn);

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const lines = appJs.split(/\r?\n/);

// Let's test line by line or function by function to find where stripJsComments output differs from expectations
let currentChunk = '';
for (let lineNum = 1; lineNum <= lines.length; lineNum++) {
  const line = lines[lineNum - 1];
  currentChunk += line + '\n';
  const stripped = stripJsComments(currentChunk);

  // If a line had 'https://' in original, stripped must also have 'https://'
  if (line.includes("'https://") && !stripped.includes("'https://")) {
    console.log(`Mismatch detected at line ${lineNum}: ${line}`);
    console.log('Previous 10 lines:');
    for (let k = Math.max(1, lineNum - 10); k < lineNum; k++) {
      console.log(`${k}: ${lines[k - 1]}`);
    }
    break;
  }
}

