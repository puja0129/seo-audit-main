const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');

function stripJsComments(src) {
  let out = '';
  let i = 0;
  const len = src.length;

  while (i < len) {
    const c = src[i];
    const next = src[i + 1];

    if (c === "'") {
      out += c;
      i++;
      while (i < len) {
        const sc = src[i];
        out += sc;
        if (sc === '\\') {
          i++;
          if (i < len) out += src[i];
        } else if (sc === "'") {
          break;
        }
        i++;
      }
      i++;
      continue;
    }

    if (c === '"') {
      out += c;
      i++;
      while (i < len) {
        const sc = src[i];
        out += sc;
        if (sc === '\\') {
          i++;
          if (i < len) out += src[i];
        } else if (sc === '"') {
          break;
        }
        i++;
      }
      i++;
      continue;
    }

    if (c === '`') {
      const startI = i;
      out += c;
      i++;
      while (i < len) {
        const sc = src[i];
        out += sc;
        if (sc === '\\') {
          i++;
          if (i < len) out += src[i];
        } else if (sc === '`') {
          break;
        }
        i++;
      }
      if (startI < 154410 && i > 154410) {
        console.log(`Template literal started at ${startI} and ended at ${i}! It swallowed 154410!`);
        console.log('Snippet of template literal start:');
        console.log(src.slice(startI, startI + 150));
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
      while (i < len) {
        if (src[i] === '*' && src[i + 1] === '/') {
          i += 2;
          break;
        }
        i++;
      }
      continue;
    }

    out += c;
    i++;
  }

  return out;
}

const out = stripJsComments(src);
console.log('Is Score Transparency Panel in out?', out.includes('Score Transparency Panel'));

