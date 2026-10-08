const fs = require('fs');
const path = require('path');

const extDir = 'C:/Users/lakum/.antigravity-ide/extensions/atom8n.n8n-atom-v3-3.25.74-universal/dist';

['extension.js', 'request.js', 'vars.js', 'sidebar.js'].forEach(file => {
  const filePath = path.join(extDir, file);
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, 'utf8');
    console.log(`=== ${file} (size: ${content.length} bytes) ===`);
    
    // Look for URLs or ports
    const portMatches = content.match(/:\d{4,5}/g);
    console.log('Ports found:', Array.from(new Set(portMatches || [])).slice(0, 10));
    
    // Look for webhook patterns
    const webhookMatches = content.match(/webhook[a-zA-Z0-9_\/-]*/gi);
    console.log('Webhook matches:', Array.from(new Set(webhookMatches || [])).slice(0, 10));
    
    // Look for n8n api patterns
    const apiMatches = content.match(/\/api\/v1\/[a-zA-Z0-9_\/-]+/g);
    console.log('API v1 matches:', Array.from(new Set(apiMatches || [])).slice(0, 10));
  }
});
