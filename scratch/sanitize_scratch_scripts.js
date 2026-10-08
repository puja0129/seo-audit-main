const fs = require('fs');
const path = require('path');

function replaceInDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      replaceInDir(full);
    } else if (e.isFile() && e.name.endsWith('.js') && e.name !== 'sanitize_scratch_scripts.js' && e.name !== 'scan_exposed_secrets.js') {
      let content = fs.readFileSync(full, 'utf8');
      if (content.includes("'Puja@2901'") || content.includes('"Puja@2901"')) {
        content = content.replace(/['"]Puja@2901['"]/g, "process.env.ADMIN_PASSWORD || ''");
        fs.writeFileSync(full, content, 'utf8');
        console.log('Sanitized:', full);
      }
    }
  }
}

replaceInDir('d:/seo-audit-main/scratch');
replaceInDir('d:/seo-audit-main/scripts');
