const fs = require('fs');
const path = require('path');

const n8nDir = path.join(__dirname, '..', 'n8n');
const files = fs.readdirSync(n8nDir).filter(f => f.endsWith('.n8n'));

for (const file of files) {
  const filePath = path.join(n8nDir, file);
  let content = fs.readFileSync(filePath, 'utf8');

  // Remove static secret fallback
  content = content.replace(/\|\|\s*'vortex_n8n_secret_default'/g, '');

  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Sanitized n8n workflow file:', file);
}
