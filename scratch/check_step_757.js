const fs = require('fs');

const lines = fs.readFileSync('C:/Users/lakum/.gemini/antigravity/brain/4bb27e71-97ca-4d2f-b3bd-e5320b08fbfd/.system_generated/logs/transcript.jsonl', 'utf8').trim().split('\n');

for (let i = 756; i <= 762; i++) {
  if (lines[i]) {
    const obj = JSON.parse(lines[i]);
    console.log(`=== STEP ${i} ===`);
    console.log(`Type: ${obj.type}, Source: ${obj.source}`);
    console.log(`Content: ${obj.content ? obj.content.slice(0, 300) : ''}`);
    if (obj.thinking) {
      console.log(`Thinking: ${obj.thinking.slice(0, 300)}`);
    }
  }
}

