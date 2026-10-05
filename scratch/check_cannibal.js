const fs = require('fs');
const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const indexHtml = fs.readFileSync('public/index.html', 'utf8');

console.log('appJs has cannibalization:', appJs.toLowerCase().includes('cannibalization'));
console.log('indexHtml has cannibalization:', indexHtml.toLowerCase().includes('cannibalization'));
