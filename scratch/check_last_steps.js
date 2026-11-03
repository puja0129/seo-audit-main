const fs = require('fs');

const lines = fs.readFileSync('C:/Users/lakum/.gemini/antigravity/brain/4bb27e71-97ca-4d2f-b3bd-e5320b08fbfd/.system_generated/logs/transcript.jsonl', 'utf8').trim().split('\n');

for (let i = lines.length - 10; i < lines.length; i++) {
  if (lines[i]) {
    const obj = JSON.parse(lines[i]);
    console.log(`=== STEP ${i} ===`);
    console.log(`Type: ${obj.type}, Source: ${obj.source}`);
    if (obj.content) console.log(`Content: ${obj.content.slice(0, 300)}`);
    if (obj.media) console.log(`Media: ${JSON.stringify(obj.media)}`);
  }
}

