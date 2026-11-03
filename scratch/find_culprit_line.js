const fs = require('fs');
const vm = require('vm');
const { minifyJs } = require('../scripts/build_production');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');

try {
  const min = minifyJs(appJs);
  console.log('Minification successful! Length:', min.length);
} catch (e) {
  console.error('Caught error in minifyJs:', e.message);

  // Let's locate the line with the syntax error
  // Inspect line by line
  const lines = appJs.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);

  // Let's test chunks
  let low = 0, high = lines.length;
  let culprit = -1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const testCode = lines.slice(0, mid).join('\n');
    try {
      new vm.Script(testCode);
      low = mid + 1;
    } catch (err) {
      culprit = mid;
      high = mid;
    }
  }
  console.log('Culprit line index around:', culprit);
  for (let k = Math.max(0, culprit - 5); k <= Math.min(lines.length - 1, culprit + 5); k++) {
    console.log(`Line ${k+1}: ${lines[k]}`);
  }
}
