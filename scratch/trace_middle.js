const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');

let i = 146572;
const len = 152000;
while (i < len) {
  const c = src[i];
  const next = src[i + 1];

  if (c === "'") {
    const s = i;
    i++;
    while (i < len && src[i] !== "'") {
      if (src[i] === '\\') i++;
      i++;
    }
    console.log(`Single quote [${s}, ${i}]`);
    i++;
    continue;
  }

  if (c === '"') {
    const s = i;
    i++;
    while (i < len && src[i] !== '"') {
      if (src[i] === '\\') i++;
      i++;
    }
    console.log(`Double quote [${s}, ${i}]`);
    i++;
    continue;
  }

  if (c === '`') {
    const s = i;
    i++;
    while (i < len && src[i] !== '`') {
      if (src[i] === '\\') i++;
      i++;
    }
    console.log(`Backtick [${s}, ${i}]`);
    i++;
    continue;
  }

  i++;
}

