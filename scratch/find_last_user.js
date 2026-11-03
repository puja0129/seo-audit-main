const fs = require('fs');

const lines = fs.readFileSync('C:/Users/lakum/.gemini/antigravity/brain/4bb27e71-97ca-4d2f-b3bd-e5320b08fbfd/.system_generated/logs/transcript.jsonl', 'utf8').trim().split('\n');

for (let i = lines.length - 1; i >= 0; i--) {
  try {
    const obj = JSON.parse(lines[i]);
    if (obj.source === 'USER_EXPLICIT') {
      console.log(`Last USER_EXPLICIT step was ${i}:`);
      console.log('Content:', obj.content);
      console.log('Media:', JSON.stringify(obj.media));
      break;
    }
  } catch(e){}
}

