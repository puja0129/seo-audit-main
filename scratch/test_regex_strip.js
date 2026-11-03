function isRegexStart(src, pos) {
  // Look backwards for preceding non-whitespace character
  let j = pos - 1;
  while (j >= 0 && (src[j] === ' ' || src[j] === '\t' || src[j] === '\r' || src[j] === '\n')) {
    j--;
  }
  if (j < 0) return true;
  const prev = src[j];
  // Punctuation where a regex literal can legally begin
  return ['(', '=', ':', '[', '!', '&', '|', '?', ';', '{', '}', ',', '\n'].includes(prev);
}

function stripJsCommentsWithRegex(src) {
  let out = '';
  let i = 0;
  const len = src.length;

  while (i < len) {
    const c = src[i];
    const next = src[i + 1];

    // 1. Single quote string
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

    // 2. Double quote string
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

    // 3. Template literal string
    if (c === '`') {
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
      i++;
      continue;
    }

    // 4. Single-line comment
    if (c === '/' && next === '/') {
      i += 2;
      while (i < len && src[i] !== '\n' && src[i] !== '\r') {
        i++;
      }
      continue;
    }

    // 5. Multi-line comment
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

    // 6. Regex literal (e.g. /"/g, /[^a-z0-9]/, /\/\*/)
    if (c === '/' && isRegexStart(src, i)) {
      out += c;
      i++;
      while (i < len) {
        const rc = src[i];
        out += rc;
        if (rc === '\\') {
          i++;
          if (i < len) out += src[i];
        } else if (rc === '[') {
          // Inside char class [ ... ]
          i++;
          while (i < len) {
            const cc = src[i];
            out += cc;
            if (cc === '\\') {
              i++;
              if (i < len) out += src[i];
            } else if (cc === ']') {
              break;
            }
            i++;
          }
        } else if (rc === '/') {
          // Regex ended
          break;
        }
        i++;
      }
      i++;
      continue;
    }

    out += c;
    i++;
  }

  return out;
}

const fs = require('fs');
const vm = require('vm');
const appJs = fs.readFileSync('public/js/app.js', 'utf8');

const stripped = stripJsCommentsWithRegex(appJs);
console.log('Stripped length:', stripped.length);

const lines = stripped.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
const minified = lines.join('\n');

try {
  new vm.Script(minified, { filename: 'app.min.js' });
  console.log('🎉 SUCCESS! Minified JavaScript compiled with ZERO syntax errors!');
} catch (e) {
  console.error('Failed:', e.message);
}

