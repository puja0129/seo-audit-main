const fs = require('fs');
const vm = require('vm');

const bld = fs.readFileSync('scripts/build_production.js', 'utf8');

// Let's run the minifyJs function from build_production.js and catch exact line/col
const src = fs.readFileSync('public/js/app.js', 'utf8');

// Let's see what stripJsComments produced
// Read build_production.js stripJsComments function
eval(bld.slice(bld.indexOf('function stripJsComments'), bld.indexOf('module.exports')));

const min = minifyJs(src);
console.log('Minified successfully!');

