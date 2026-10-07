const fs = require('fs');
const readline = require('readline');

const rl = readline.createInterface({
  input: fs.createReadStream('C:\\Users\\lakum\\.gemini\\antigravity-ide\\brain\\ef4f8849-f175-4342-8260-2e1a2562ad34\\.system_generated\\logs\\transcript.jsonl'),
  crlfDelay: Infinity
});

let matches = [];

rl.on('line', (line) => {
  if (line.includes('STRICT REALITY CHECK')) {
    try {
      const data = JSON.parse(line);
      matches.push(data);
    } catch(e) {
      matches.push({ raw: line });
    }
  }
});

rl.on('close', () => {
  console.log('Found matches:', matches.length);
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    console.log(`Match ${i} keys:`, Object.keys(m));
    const content = m.content || m.text || m.message || (m.raw ? m.raw.substring(0, 200) : '');
    fs.writeFileSync(`scratch/strict_reality_prompt_${i}.txt`, typeof content === 'string' ? content : JSON.stringify(m, null, 2));
  }
});
