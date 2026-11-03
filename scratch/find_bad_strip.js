const fs = require('fs');

const script = fs.readFileSync('scratch/test_regex_strip.js', 'utf8');
eval(script.slice(0, script.indexOf('const fs = require')));

const appJs = fs.readFileSync('public/js/app.js', 'utf8');

// Step through appJs and trace every comment removal
let i = 0;
const len = appJs.length;

while (i < len) {
  const c = appJs[i];
  const next = appJs[i + 1];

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
    i++;
    while (i < len && appJs[i] !== '"') {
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
    // Check if this comment removal contains http:// or https://
    let comment = '';
    const start = i;
    while (i < len && appJs[i] !== '\n' && appJs[i] !== '\r') {
      comment += appJs[i];
      i++;
    }
    if (comment.includes('http:') || comment.includes('https:')) {
      console.log(`Suspicious line comment at index ${start}:`);
      console.log(JSON.stringify(comment));
      console.log('Context before:');
      console.log(appJs.slice(Math.max(0, start - 100), start));
      break;
    }
    continue;
  }

  if (c === '/' && next === '*') {
    i += 2;
    while (i < len && !(appJs[i] === '*' && appJs[i + 1] === '/')) {
      i++;
    }
    i += 2;
    continue;
  }

  if (c === '/' && isRegexStart(appJs, i)) {
    i++;
    while (i < len && appJs[i] !== '/') {
      if (appJs[i] === '\\') i++;
      i++;
    }
    i++;
    continue;
  }

  i++;
}

