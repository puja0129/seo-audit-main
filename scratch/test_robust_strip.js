function stripJsCommentsRobust(src) {
  let out = '';
  let i = 0;
  const len = src.length;

  // Stack of modes: 'code', or { type: 'template', depth: 0 }
  // When inside a template literal, we are in template text.
  // When inside ${ ... }, we are back in code mode with a brace counter.
  const modeStack = ['code'];

  while (i < len) {
    const c = src[i];
    const next = src[i + 1];
    const currentMode = modeStack[modeStack.length - 1];

    if (currentMode && currentMode.type === 'template') {
      // We are in template literal text
      out += c;
      if (c === '\\') {
        i++;
        if (i < len) out += src[i];
      } else if (c === '$' && next === '{') {
        out += next;
        i += 2;
        // Enter expression mode inside template
        modeStack.push({ type: 'template_expr', braceDepth: 1 });
        continue;
      } else if (c === '`') {
        // Close template literal
        modeStack.pop();
      }
      i++;
      continue;
    }

    if (currentMode && currentMode.type === 'template_expr') {
      // We are in JS code inside ${ ... }
      if (c === '{') {
        currentMode.braceDepth++;
        out += c;
        i++;
        continue;
      } else if (c === '}') {
        currentMode.braceDepth--;
        out += c;
        i++;
        if (currentMode.braceDepth === 0) {
          // Exit expression mode back to template text
          modeStack.pop();
        }
        continue;
      }
    }

    // Normal JS code (or inside template_expr)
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
      modeStack.push({ type: 'template' });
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

    // 6. Regex literal: if c === '/' and preceded by operator/punctuation
    // Look backwards for preceding non-whitespace
    let isRegex = false;
    if (c === '/' && next !== '/' && next !== '*') {
      let j = i - 1;
      while (j >= 0 && (src[j] === ' ' || src[j] === '\t' || src[j] === '\r' || src[j] === '\n')) j--;
      if (j < 0) isRegex = true;
      else {
        const prev = src[j];
        if (['(', '=', ':', '[', '!', '&', '|', '?', ';', '{', ',', '\n'].includes(prev)) {
          isRegex = true;
        }
      }
    }

    if (isRegex) {
      out += c;
      i++;
      while (i < len) {
        const rc = src[i];
        out += rc;
        if (rc === '\\') {
          i++;
          if (i < len) out += src[i];
        } else if (rc === '[') {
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

const stripped = stripJsCommentsRobust(appJs);
console.log('Original length:', appJs.length, 'Stripped length:', stripped.length);

const lines = stripped.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
const minified = lines.join('\n');

try {
  new vm.Script(minified, { filename: 'app.min.js' });
  console.log('🎉 SUCCESS! Minified JavaScript compiled with ZERO syntax errors!');
} catch (e) {
  console.error('Failed syntax validation:', e.message);
  console.log(e.stack);
}

