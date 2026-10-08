const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('C:/Users/lakum/.antigravity-ide/extensions/atom8n.n8n-atom-v3-3.25.74-universal/package.json', 'utf8'));

console.log('Commands:', pkg.contributes?.commands?.map(c => c.command));
console.log('Views:', Object.keys(pkg.contributes?.views || {}));
console.log('Custom Editors:', pkg.contributes?.customEditors);
console.log('Configuration Settings:', JSON.stringify(pkg.contributes?.configuration, null, 2));
