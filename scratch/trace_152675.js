const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');

// Trace stripJsComments around 152675
let i = 0;
const len = src.length;
while (i < len) {
  if (i === 152675) {
    console.log('Arrived at backtick 152675!');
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
    if (s <= 152675 && i >= 152675) console.log(`Single quote [${s}, ${i}] crossed 152675!`);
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
    if (s <= 152675 && i >= 152675) console.log(`Double quote [${s}, ${i}] crossed 152675!`);
    i++;
    continue;
  }

  if (c === '`') {
    const s = i;
    console.log(`Entered backtick at ${s}`);
    i++;
    while (i < len && src[i] !== '`') {
      if (src[i] === '\\') i++;
      i++;
    }
    console.log(`Exited backtick at ${i}`);
    i++;
    continue;
  }

  i++;
}

