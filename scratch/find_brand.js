const fs = require('fs');
const path = require('path');

const files = [
  'public/index.html',
  'public/js/app.js',
  'public/css/app.css',
  'server.js',
  'routes/report.js',
];

const patterns = /SEO Audit Platform|SEO Audit AI|SEO-Audit|Vortex Aziel|SiteServe|SiteVerve/gi;

files.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  const lines = content.split('\n');
  let found = false;
  lines.forEach((l, i) => {
    if (patterns.test(l)) {
      console.log(`${f}:${i+1}: ${l.trim().slice(0,130)}`);
      found = true;
    }
    patterns.lastIndex = 0;
  });
  if (!found) console.log(`${f}: (no matches)`);
});
