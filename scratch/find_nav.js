const fs = require('fs');
const lines = fs.readFileSync('public/index.html', 'utf8').split('\n');

const navEndLine = lines.findIndex(l => l.includes('</nav>'));
console.log('navEndLine:', navEndLine + 1);
console.log(lines.slice(navEndLine - 10, navEndLine + 2).join('\n'));
