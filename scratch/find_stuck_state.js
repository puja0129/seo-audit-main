const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');
const targetIdx = src.indexOf('Score Transparency Panel');
console.log('Target index is:', targetIdx);

let i = 0;
const len = src.length;
let state = 'code';
let stateStart = 0;

while (i < len) {
  if (i >= targetIdx) {
    console.log(`At target index ${i}! Current state is: ${state}, entered at ${stateStart}`);
    console.log('Snippet at stateStart:');
    console.log(src.slice(stateStart, stateStart + 100));
    break;
  }
  const c = src[i];
  const next = src[i + 1];

  if (c === "'") {
    state = 'single_quote';
    stateStart = i;
    i++;
    while (i < len && src[i] !== "'") {
      if (src[i] === '\\') i++;
      i++;
    }
    state = 'code';
    i++;
    continue;
  }
  if (c === '"') {
    state = 'double_quote';
    stateStart = i;
    i++;
    while (i < len && src[i] !== '"') {
      if (src[i] === '\\') i++;
      i++;
    }
    state = 'code';
    i++;
    continue;
  }
  if (c === '`') {
    state = 'template_literal';
    stateStart = i;
    i++;
    while (i < len && src[i] !== '`') {
      if (src[i] === '\\') i++;
      i++;
    }
    state = 'code';
    i++;
    continue;
  }
  if (c === '/' && next === '/') {
    state = 'line_comment';
    stateStart = i;
    i += 2;
    while (i < len && src[i] !== '\n' && src[i] !== '\r') i++;
    state = 'code';
    continue;
  }
  if (c === '/' && next === '*') {
    state = 'block_comment';
    stateStart = i;
    i += 2;
    while (i < len && !(src[i] === '*' && src[i+1] === '/')) i++;
    i += 2;
    state = 'code';
    continue;
  }
  i++;
}

