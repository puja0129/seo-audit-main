const fs = require('fs');
const path = require('path');

const src = fs.readFileSync('public/js/app.js', 'utf8');

// Test where the parser gets off track
let i = 0;
const len = src.length;
while (i < len) {
  const c = src[i];
  const next = src[i + 1];
  if (src.slice(i, i + 30).includes('Score Transparency Panel')) {
    console.log(`Arrived near Score Transparency Panel at index ${i}, char: ${JSON.stringify(c)}`);
    break;
  }
  // Let's see if it entered a string and never left or regex
  if (c === "'") {
    i++;
    while (i < len && src[i] !== "'") {
      if (src[i] === '\\') i++;
      i++;
    }
    i++;
    continue;
  }
  if (c === '"') {
    i++;
    while (i < len && src[i] !== '"') {
      if (src[i] === '\\') i++;
      i++;
    }
    i++;
    continue;
  }
  if (c === '`') {
    i++;
    while (i < len && src[i] !== '`') {
      if (src[i] === '\\') i++;
      i++;
    }
    i++;
    continue;
  }
  if (c === '/' && next === '/') {
    i += 2;
    while (i < len && src[i] !== '\n' && src[i] !== '\r') i++;
    continue;
  }
  if (c === '/' && next === '*') {
    i += 2;
    while (i < len && !(src[i] === '*' && src[i+1] === '/')) i++;
    i += 2;
    continue;
  }
  i++;
}

