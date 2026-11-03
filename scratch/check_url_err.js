const fs = require('fs');
const vm = require('vm');

// Let's print the stack and exact line of 'Unexpected identifier url'
const appJs = fs.readFileSync('public/js/app.js', 'utf8');

// Include test_regex_strip functions
const script = fs.readFileSync('scratch/test_regex_strip.js', 'utf8');
eval(script.slice(0, script.indexOf('const fs = require')));

const stripped = stripJsCommentsWithRegex(appJs);
const lines = stripped.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
const minified = lines.join('\n');

try {
  new vm.Script(minified, { filename: 'app.min.js' });
} catch (err) {
  console.log('Error stack:');
  console.log(err.stack);
}

