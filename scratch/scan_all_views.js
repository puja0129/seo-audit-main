const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');

const views = [
  'view-dashboard',
  'view-overview',
  'view-site-health',
  'view-pages-explorer',
  'view-issues',
  'view-ai-intelligence',
  'view-ai-assistant',
  'view-keywords',
  'view-content',
  'view-technical',
  'view-onpage',
  'view-local',
  'view-competitors',
  'view-backlinks',
  'view-reports',
  'view-history',
  'view-settings',
  'view-admin'
];

views.forEach(v => {
  const idx = html.indexOf(`id="${v}"`);
  if (idx !== -1) {
    const chunk = html.substring(idx, idx + 4000);
    // Find hardcoded white, #F, or light backgrounds in chunk
    const matches = chunk.match(/style="[^"]*?(background|color)[^"]*?"/gi) || [];
    console.log(`View: ${v} has ${matches.length} inline style attributes with bg/color`);
    matches.forEach(m => {
      if ((m.includes('#') || m.includes('rgb') || m.includes('white')) && !m.includes('var(')) {
        console.log(`   ${m}`);
      }
    });
  } else {
    console.log(`View: ${v} NOT FOUND`);
  }
});
