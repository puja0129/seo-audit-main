const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const len = appJs.length;

let i = 0;
let lineNum = 1;

while (i < len) {
  const c = appJs[i];
  const next = appJs[i + 1];
  if (c === '\n') lineNum++;

  if (c === "'") {
    i++;
    while (i < len && appJs[i] !== "'") {
      if (appJs[i] === '\\') i++;
      i++;
    }
    i++;
    continue;
  }

  if (c === '"') {
    const startIdx = i;
    const startLine = lineNum;
    i++;
    while (i < len && appJs[i] !== '"') {
      if (appJs[i] === '\n' || appJs[i] === '\r') {
        if (appJs[i - 1] !== '\\' && appJs[i - 2] !== '\\') {
          console.log(`Unescaped newline in double quote at line ${startLine}, index ${startIdx}:`);
          console.log(JSON.stringify(appJs.slice(startIdx, startIdx + 80)));
          break;
        }
      }
      if (appJs[i] === '\\') i++;
      i++;
    }
    i++;
    continue;
  }

  if (c === '`') {
    i++;
    while (i < len && appJs[i] !== '`') {
      if (appJs[i] === '\\') i++;
      i++;
    }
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

