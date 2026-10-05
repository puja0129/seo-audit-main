const fs = require('fs');
const appJs = fs.readFileSync('public/js/app.js', 'utf8');
console.log('app.js has linkedin:', appJs.toLowerCase().includes('linkedin'));
console.log('app.js has leads:', appJs.toLowerCase().includes('lead'));
console.log('app.js has marketing:', appJs.toLowerCase().includes('marketing'));
