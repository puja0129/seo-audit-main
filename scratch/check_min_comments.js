const fs = require('fs');

if (fs.existsSync('public/dist/app.min.js')) {
  const minJs = fs.readFileSync('public/dist/app.min.js', 'utf8');
  const matches = minJs.match(/\/\*[\s\S]*?\*\//g);
  console.log('Matches count:', matches ? matches.length : 0);
  if (matches) {
    matches.forEach(m => console.log('Comment found:', m.slice(0, 100)));
  }
}

