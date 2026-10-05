const fs = require('fs');
const lines = fs.readFileSync('C:/Users/lakum/.gemini/antigravity-ide/brain/b2a0b72b-e994-4dfc-9a45-6b67b84e3f16/master_prompt_full.txt', 'utf8').split('\n');
const start = lines.findIndex(l => l.includes('38. LINKEDIN GROWTH'));
const end = lines.findIndex((l, i) => i > start && l.startsWith('# 41.'));
console.log(lines.slice(start, end).join('\n'));
