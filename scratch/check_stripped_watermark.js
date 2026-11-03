const fs = require('fs');

const script = fs.readFileSync('scratch/test_regex_strip.js', 'utf8');
eval(script.slice(0, script.indexOf('const fs = require')));

const appJs = fs.readFileSync('public/js/app.js', 'utf8');

// Check line numbers for all backticks in stripped
const stripped = stripJsCommentsWithRegex(appJs);
const idx = stripped.indexOf('watermarkEl.style.backgroundImage');
console.log('Snippet in stripped:');
console.log(stripped.slice(idx - 100, idx + 100));

