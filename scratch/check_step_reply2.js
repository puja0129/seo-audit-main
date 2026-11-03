const fs = require('fs');

const lines = fs.readFileSync('C:/Users/lakum/.gemini/antigravity/brain/4bb27e71-97ca-4d2f-b3bd-e5320b08fbfd/.system_generated/logs/transcript.jsonl', 'utf8').trim().split('\n');

for (let i = 815; i <= 831; i++) {
  if (lines[i]) {
    const obj = JSON.parse(lines[i]);
    if (obj.content && obj.source === 'MODEL' && obj.type === 'PLANNER_RESPONSE') {
      console.log(`=== STEP ${i} ===`);
      console.log(obj.content.slice(0, 500));
    }
  }
}

