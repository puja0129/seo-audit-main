const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const lines = html.split('\n');

lines.forEach((l, i) => {
  if (l.includes('class="topbar"') || l.includes('topbar-actions') || l.includes('mobile-appbar') || l.includes('view-settings') || l.includes('authPageView') || l.includes('app-global-footer') || l.includes('id="headerUserBadge"')) {
    console.log((i + 1) + ': ' + l.trim());
  }
});
