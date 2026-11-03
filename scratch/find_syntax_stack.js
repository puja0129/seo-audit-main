const fs = require('fs');
const vm = require('vm');

const bld = fs.readFileSync('scripts/build_production.js', 'utf8');
const { minifyJs } = require('../scripts/build_production');
const appJs = fs.readFileSync('public/js/app.js', 'utf8');

// Let's get the stripped code from build_production directly
// Call vm.Script directly on stripped code
try {
  // Let's replicate what minifyJs does
  const stripCode = bld.slice(bld.indexOf('function stripJsComments'), bld.indexOf('function minifyJs'));
  eval(stripCode);
  let code = stripJsComments(appJs);
  code = code.replace(/console\.debug\([^)]*\);?/g, '');
  const lines = code.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  const minified = lines.join('\n');

  new vm.Script(minified, { filename: 'app.min.js' });
  console.log('Passed!');
} catch (err) {
  console.log('Stack:');
  console.log(err.stack);
}

