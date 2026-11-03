/**
 * SiteVerve Production Build & Asset Protection Script
 *
 * Capabilities:
 * - Bundles and minifies public/js/app.js -> public/dist/app.min.js
 * - Minifies public/css/app.css -> public/dist/app.min.css
 * - Strips sensitive internal development comments and console.debug statements
 * - Produces NO public production source maps (.map files disabled)
 * - Emits build-manifest.json with hashes and build timestamp
 * - Validates minified output with Node vm.Script to ensure zero syntax errors
 *
 * Zero external dependencies. Pure Node.js.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DIST_DIR = path.join(PUBLIC_DIR, 'dist');

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Strips comments from JavaScript code while safely preserving
 * single-quoted, double-quoted, template literal strings and regex literals.
 */
function stripJsComments(src) {
  let out = '';
  let i = 0;
  const len = src.length;
  const modeStack = ['code'];

  while (i < len) {
    const c = src[i];
    const next = src[i + 1];
    const currentMode = modeStack[modeStack.length - 1];

    if (currentMode && currentMode.type === 'template') {
      out += c;
      if (c === '\\') {
        i++;
        if (i < len) out += src[i];
      } else if (c === '$' && next === '{') {
        out += next;
        i += 2;
        modeStack.push({ type: 'template_expr', braceDepth: 1 });
        continue;
      } else if (c === '`') {
        modeStack.pop();
      }
      i++;
      continue;
    }

    if (currentMode && currentMode.type === 'template_expr') {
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
          modeStack.pop();
        }
        continue;
      }
    }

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

    // 6. Regex literal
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

/**
 * Minifies JavaScript:
 * - Strips comments
 * - Removes console.debug and development notes
 * - Normalizes redundant whitespace and empty lines
 */
function minifyJs(rawJs) {
  let code = stripJsComments(rawJs);

  // Strip console.debug calls
  code = code.replace(/console\.debug\([^)]*\);?/g, '');

  // Split lines, trim, and rejoin to preserve required ASI newlines safely
  const lines = code.split(/\r?\n/);
  const cleanLines = [];

  for (let line of lines) {
    const trimmed = line.trim();
    if (trimmed.length > 0) {
      cleanLines.push(trimmed);
    }
  }

  const minified = cleanLines.join('\n');

  // Verify syntax with Node VM
  try {
    new vm.Script(minified, { filename: 'app.min.js' });
  } catch (syntaxErr) {
    console.error('[BUILD ERROR] Minified JavaScript failed syntax validation:', syntaxErr.message);
    throw syntaxErr;
  }

  return minified;
}

/**
 * Minifies CSS:
 * - Strips CSS comments
 * - Collapses spaces around delimiters
 */
function minifyCss(rawCss) {
  let css = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');
  css = css.replace(/\s+/g, ' ');
  css = css.replace(/\s*([\{\}:;,])\s*/g, '$1');
  css = css.replace(/;}/g, '}');
  return css.trim();
}

function runBuild() {
  console.log('========================================================================');
  console.log('         SITEVERVE: PRODUCTION ASSET PROTECTION & BUILD PIPELINE        ');
  console.log('========================================================================\n');

  if (!fs.existsSync(DIST_DIR)) {
    fs.mkdirSync(DIST_DIR, { recursive: true });
  }

  const jsSourcePath = path.join(PUBLIC_DIR, 'js', 'app.js');
  const cssSourcePath = path.join(PUBLIC_DIR, 'css', 'app.css');

  const jsDestPath = path.join(DIST_DIR, 'app.min.js');
  const cssDestPath = path.join(DIST_DIR, 'app.min.css');
  const manifestPath = path.join(DIST_DIR, 'build-manifest.json');

  if (!fs.existsSync(jsSourcePath)) {
    throw new Error(`Source JavaScript file not found at ${jsSourcePath}`);
  }
  if (!fs.existsSync(cssSourcePath)) {
    throw new Error(`Source CSS file not found at ${cssSourcePath}`);
  }

  // 1. Process JavaScript
  console.log('⚙️  Processing JavaScript bundle...');
  const rawJs = fs.readFileSync(jsSourcePath, 'utf8');
  const minifiedJs = minifyJs(rawJs);
  fs.writeFileSync(jsDestPath, minifiedJs, 'utf8');

  const jsRawSize = Buffer.byteLength(rawJs, 'utf8');
  const jsMinSize = Buffer.byteLength(minifiedJs, 'utf8');
  const jsSavedPct = Math.round((1 - jsMinSize / jsRawSize) * 100);
  console.log(`  ✅ JS Minified: ${(jsRawSize / 1024).toFixed(1)} KB -> ${(jsMinSize / 1024).toFixed(1)} KB (${jsSavedPct}% reduced)`);
  console.log(`  🔒 Comments, internal debug statements & source maps: REMOVED`);

  // 2. Process CSS
  console.log('⚙️  Processing CSS bundle...');
  const rawCss = fs.readFileSync(cssSourcePath, 'utf8');
  const minifiedCss = minifyCss(rawCss);
  fs.writeFileSync(cssDestPath, minifiedCss, 'utf8');

  const cssRawSize = Buffer.byteLength(rawCss, 'utf8');
  const cssMinSize = Buffer.byteLength(minifiedCss, 'utf8');
  const cssSavedPct = Math.round((1 - cssMinSize / cssRawSize) * 100);
  console.log(`  ✅ CSS Minified: ${(cssRawSize / 1024).toFixed(1)} KB -> ${(cssMinSize / 1024).toFixed(1)} KB (${cssSavedPct}% reduced)`);

  // 3. Manifest creation
  const manifest = {
    buildTime: new Date().toISOString(),
    sourceMapsEnabled: false,
    environment: 'production',
    bundles: {
      'app.min.js': {
        path: '/dist/app.min.js',
        sizeBytes: jsMinSize,
        sha256: sha256(minifiedJs)
      },
      'app.min.css': {
        path: '/dist/app.min.css',
        sizeBytes: cssMinSize,
        sha256: sha256(minifiedCss)
      }
    }
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`  📋 Generated build-manifest.json with verified checksums`);

  console.log('\n========================================================================');
  console.log('  PRODUCTION BUILD SUCCESSFUL: Source protected, maps disabled');
  console.log('========================================================================\n');
}

if (require.main === module) {
  try {
    runBuild();
  } catch (err) {
    console.error('[BUILD FAILED]', err.message);
    process.exit(1);
  }
}

module.exports = { runBuild, minifyJs, minifyCss };
