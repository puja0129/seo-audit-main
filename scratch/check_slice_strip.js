const fs = require('fs');

const bld = fs.readFileSync('scripts/build_production.js', 'utf8');
const stripFn = bld.slice(bld.indexOf('function stripJsComments'), bld.indexOf('function minifyJs'));
eval(stripFn);

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const targetIdx = appJs.indexOf("baseUrl: 'https://api.groq.com/openai/v1'");

// Let's see what stripJsComments(appJs.slice(targetIdx - 50, targetIdx + 100)) outputs
const slice = appJs.slice(targetIdx - 50, targetIdx + 100);
console.log('Original slice:');
console.log(slice);
console.log('\nStripped slice:');
console.log(stripJsComments(slice));

