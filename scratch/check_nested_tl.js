const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');

// Search for ${ ... `
const matches = appJs.match(/\$\{[^}]*`[^}]*\}/g);
console.log('Matches count:', matches ? matches.length : 0);
if (matches) {
  matches.forEach(m => console.log('Match:', m.slice(0, 100)));
}

