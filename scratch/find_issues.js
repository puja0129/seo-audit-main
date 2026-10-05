const fs = require('fs');
const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const lines = appJs.split('\n');
lines.forEach((l, idx) => {
  if (l.includes('async function loadIssues') || l.includes('function loadIssues')) {
    console.log(`Line ${idx+1}: ${l}`);
  }
});
