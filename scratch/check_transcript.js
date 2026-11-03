const fs = require('fs');

const lines = fs.readFileSync('C:/Users/lakum/.gemini/antigravity/brain/4bb27e71-97ca-4d2f-b3bd-e5320b08fbfd/.system_generated/logs/transcript.jsonl', 'utf8').trim().split('\n');

console.log(`Total steps: ${lines.length}`);
// Search for steps mentioning distinct or websites audited
lines.forEach((l, i) => {
  try {
    const obj = JSON.parse(l);
    if (obj.source === 'USER_EXPLICIT') {
      console.log(`Step ${i} (USER): ${obj.content ? obj.content.slice(0, 100) : ''}`);
    }
    const str = JSON.stringify(obj).toLowerCase();
    if (str.includes('unique domain') || str.includes('websites audited') || str.includes('totalwebsites') || str.includes('admstattotalwebsites')) {
      console.log(`Step ${i} matched keyword! Type: ${obj.type}, Source: ${obj.source}`);
    }
  } catch(e){}
});

