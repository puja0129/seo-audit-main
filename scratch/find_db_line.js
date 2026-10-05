const fs = require('fs');
const lines = fs.readFileSync('database/init.js', 'utf8').split('\n');
const line = lines.findIndex(l => l.includes('automation_workflows'));
console.log('Line for automation_workflows:', line);
console.log(lines.slice(line - 10, line + 2).join('\n'));
