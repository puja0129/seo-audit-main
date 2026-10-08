const fs = require('fs');
const code = fs.readFileSync('C:/Users/lakum/.antigravity-ide/extensions/atom8n.n8n-atom-v3-3.25.74-universal/dist/extension.js', 'utf8');

const n8nMatches = code.match(/JSON\.parse[^\n]{0,80}\.n8n/gi);
console.log('n8n parse matches:', n8nMatches ? n8nMatches.slice(0, 5) : 'none');

// Look for openCustomDocument or CustomDocument
const docMatches = code.match(/openCustomDocument[^\n]{0,100}/g);
console.log('openCustomDocument matches:', docMatches ? docMatches.slice(0, 5) : 'none');
