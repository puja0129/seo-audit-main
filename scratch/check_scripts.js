const fs = require('fs');

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
console.log('Scripts in package.json:');
console.log(JSON.stringify(pkg.scripts, null, 2));

