const fs = require('fs');
const css = fs.readFileSync('public/css/app.css', 'utf8');
const lines = css.split('\n');

const patterns = ['mode-btn', 'mode-toggle', 'table-compact', 'dash-subtab-btn', 'auditStatus', 'quickAuditLauncher', 'card-launcher', 'ai-box', 'adm-score', 'score-circle', 'pill-completed', 'role-badge', 'serp-box', 'og-preview'];

patterns.forEach(pat => {
  const matches = [];
  lines.forEach((line, idx) => {
    if (line.includes(pat)) {
      matches.push(idx + 1);
    }
  });
  console.log(`${pat}: found on lines ${matches.slice(0, 10).join(', ')}`);
});
