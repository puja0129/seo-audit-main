const fs = require('fs');

const script = fs.readFileSync('scratch/test_regex_strip.js', 'utf8');
eval(script.slice(0, script.indexOf('const fs = require')));

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const targetIdx = appJs.indexOf('<svg xmlns="http://www.w3.org/2000/svg"');
console.log('Target index in original:', targetIdx);

const stripped = stripJsCommentsWithRegex(appJs);
const strippedIdx = stripped.indexOf('<svg xmlns="http:');
console.log('Stripped index:', strippedIdx);
console.log(JSON.stringify(stripped.slice(strippedIdx, strippedIdx + 50)));

