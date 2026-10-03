const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');

const regex = /style=["'][^"']*(?:background|color|border)[^"']*#[0-9a-fA-F]{3,6}[^"']*["']/gi;
let match;
const hardcoded = [];
while ((match = regex.exec(html)) !== null) {
  hardcoded.push(match[0]);
}

console.log(`Found ${hardcoded.length} hardcoded color styles in index.html:`);
const unique = [...new Set(hardcoded)];
console.log(`Unique count: ${unique.length}`);
unique.forEach(u => console.log(u));
