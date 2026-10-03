const fs = require('fs');
const appJs = fs.readFileSync('public/js/app.js', 'utf8');

const regex = /style=["'][^"']*(?:#|rgb|background|color)[^"']*["']/gi;
let match;
const inlineStyles = [];
while ((match = regex.exec(appJs)) !== null) {
  inlineStyles.push({ index: match.index, text: match[0] });
}

console.log(`Found ${inlineStyles.length} inline styles with colors in app.js:`);
inlineStyles.slice(0, 30).forEach(s => console.log(s.text));
