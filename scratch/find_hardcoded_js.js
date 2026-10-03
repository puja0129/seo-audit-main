const fs = require('fs');
const appJs = fs.readFileSync('public/js/app.js', 'utf8');

const regex = /style=["'][^"']*(?:background|color):\s*(?:#[0-9a-fA-F]{3,6}|rgba?\([^)]+\))[^"']*["']/gi;
let match;
const hardcoded = [];
while ((match = regex.exec(appJs)) !== null) {
  // Ignore var(
  if (!match[0].includes('var(')) {
    hardcoded.push(match[0]);
  }
}

console.log(`Found ${hardcoded.length} hardcoded color inline styles:`);
const unique = [...new Set(hardcoded)];
console.log(`Unique count: ${unique.length}`);
unique.forEach(u => console.log(u));
