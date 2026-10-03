const fs = require('fs');
const css = fs.readFileSync('public/css/app.css', 'utf8');

function findRules(pattern) {
  const matches = [];
  const lines = css.split('\n');
  lines.forEach((l, i) => {
    if (l.match(pattern)) {
      matches.push((i+1) + ': ' + l.trim());
    }
  });
  return matches.slice(0, 20);
}

console.log('Sidebar rules:');
console.log(findRules(/\.sidebar\b/));

console.log('\nTop bar rules:');
console.log(findRules(/\.topbar\b/));

console.log('\nFooter rules:');
console.log(findRules(/\.app-global-footer\b/));

console.log('\nModal rules:');
console.log(findRules(/\.modal-content|\.modal-card/));

console.log('\nForm control rules:');
console.log(findRules(/\.form-control\b/));

console.log('\nStat card rules:');
console.log(findRules(/\.stat-card\b/));
