const fs = require('fs');

const settingsJs = fs.readFileSync('routes/settings.js', 'utf8');
const lines = settingsJs.split('\n');
console.log(lines.slice(0, 30).join('\n'));

