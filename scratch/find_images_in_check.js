const fs = require('fs');
const content = fs.readFileSync('services/detailedCheckEngine.js', 'utf8');
const lines = content.split('\n');
lines.forEach((l, idx) => {
  if (l.includes('image') || l.includes('img') || l.includes('Image') || l.includes('ALT') || l.includes('alt')) {
    console.log(`Line ${idx + 1}: ${l.trim().substring(0, 100)}`);
  }
});
