const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');

// Find index of line 5868
const targetIdx = appJs.indexOf("baseUrl: 'https://api.groq.com/openai/v1'");
console.log('Target index:', targetIdx);

// Let's trace state in stripJsComments up to targetIdx
let i = 0;
const len = appJs.length;
let state = 'code';
let stateStart = 0;

while (i < targetIdx) {
  const c = appJs[i];
  const next = appJs[i + 1];

  if (c === "'") {
    state = 'single_quote';
    stateStart = i;
    i++;
    while (i < len && appJs[i] !== "'") {
      if (appJs[i] === '\\') i++;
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
    while (i < len && appJs[i] !== '"') {
      if (appJs[i] === '\\') i++;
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
    while (i < len && appJs[i] !== '`') {
      if (appJs[i] === '\\') i++;
      i++;
    }
    state = 'code';
    i++;
    continue;
  }
  if (c === '/' && next === '/') {
    i += 2;
    while (i < len && appJs[i] !== '\n' && appJs[i] !== '\r') i++;
    continue;
  }
  if (c === '/' && next === '*') {
    i += 2;
    while (i < len && !(appJs[i] === '*' && appJs[i+1] === '/')) i++;
    i += 2;
    continue;
  }
  i++;
}

console.log('State at targetIdx is:', state, 'stateStart:', stateStart);
if (stateStart > 0) {
  console.log('Snippet around stateStart:');
  console.log(appJs.slice(stateStart - 20, stateStart + 100));
}

