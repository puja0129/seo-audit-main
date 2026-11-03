const fs = require('fs');

const appJs = fs.readFileSync('public/js/app.js', 'utf8');
const len = appJs.length;

let i = 0;
let stack = [];
let lineNum = 1;

while (i < len) {
  const c = appJs[i];
  const next = appJs[i + 1];
  if (c === '\n') lineNum++;

  if (c === "'") {
    const startLine = lineNum;
    i++;
    while (i < len && appJs[i] !== "'") {
      if (appJs[i] === '\n') {
        // Javascript single quote strings CANNOT contain raw unescaped newlines unless escaped!
        if (appJs[i - 1] !== '\\' && appJs[i - 2] !== '\\') {
          console.log(`Unescaped newline inside single quote string started at line ${startLine}! Current line: ${lineNum}`);
          break;
        }
      }
      if (appJs[i] === '\\') i++;
      i++;
    }
    i++;
    continue;
  }

  if (c === '"') {
    const startLine = lineNum;
    i++;
    while (i < len && appJs[i] !== '"') {
      if (appJs[i] === '\n') {
        if (appJs[i - 1] !== '\\' && appJs[i - 2] !== '\\') {
          console.log(`Unescaped newline inside double quote string started at line ${startLine}! Current line: ${lineNum}`);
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
    const startLine = lineNum;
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

console.log('Scan completed to line:', lineNum);

