const fs = require('fs');
const readline = require('readline');

const rl = readline.createInterface({
  input: fs.createReadStream('C:\\Users\\lakum\\.gemini\\antigravity-ide\\brain\\ef4f8849-f175-4342-8260-2e1a2562ad34\\.system_generated\\logs\\transcript_full.jsonl'),
  crlfDelay: Infinity
});

rl.on('line', (line) => {
  if (line.includes('STRICT REALITY CHECK') && line.includes('USER_INPUT')) {
    try {
      const data = JSON.parse(line);
      fs.writeFileSync('scratch/full_strict_prompt.txt', data.content);
      console.log('Saved full prompt, length:', data.content.length);
    } catch(e) {
      console.error(e);
    }
  }
});
