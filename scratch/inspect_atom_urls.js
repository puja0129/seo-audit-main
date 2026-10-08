const fs = require('fs');
const code = fs.readFileSync('C:/Users/lakum/.antigravity-ide/extensions/atom8n.n8n-atom-v3-3.25.74-universal/dist/extension.js', 'utf8');

// Look for baseUrl or defaultUrl or serverUrl
const matches = code.match(/(?:baseUrl|serverUrl|host|defaultUrl|apiBaseUrl|n8nUrl)[a-zA-Z0-9_]*\s*[:=]\s*['"`]([^'"`]+)['"`]/gi);
console.log('Server / BaseUrl assignments:', matches ? matches.slice(0, 20) : 'none');

// Look for environment variable usage
const envMatches = code.match(/process\.env\.[A-Z0-9_]+/g);
console.log('Process env vars used:', Array.from(new Set(envMatches || [])));
