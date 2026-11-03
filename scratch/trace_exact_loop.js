const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');

let i = 0;
const len = src.length;
while (i < len) {
  if (i >= 154380 && i <= 154420) {
    console.log(`Visited i=${i}, char=${JSON.stringify(src[i])}`);
  }
  const c = src[i];
  const next = src[i + 1];

  if (c === "'") {
    const s = i;
    i++;
    while (i < len && src[i] !== "'") {
      if (src[i] === '\\') i++;
      i++;
    }
    if (s <= 154402 && i >= 154402) console.log(`Single quote [${s}, ${i}] crossed 154402!`);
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
    if (s <= 154402 && i >= 154402) console.log(`Double quote [${s}, ${i}] crossed 154402!`);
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
    if (s <= 154402 && i >= 154402) console.log(`Backtick [${s}, ${i}] crossed 154402!`);
    i++;
    continue;
  }

  if (c === '/' && next === '/') {
    const s = i;
    i += 2;
    while (i < len && src[i] !== '\n' && src[i] !== '\r') i++;
    if (s <= 154402 && i >= 154402) console.log(`Line comment [${s}, ${i}] crossed 154402!`);
    continue;
  }

  if (c === '/' && next === '*') {
    const s = i;
    i += 2;
    while (i < len) {
      if (src[i] === '*' && src[i + 1] === '/') {
        i += 2;
        break;
      }
      i++;
    }
    if (s <= 154402 && i >= 154402) console.log(`Block comment [${s}, ${i}] crossed 154402!`);
    continue;
  }

  i++;
}

