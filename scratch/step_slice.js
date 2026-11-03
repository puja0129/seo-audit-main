const slice = `    baseUrl: 'https://api.groq.com/openai/v1',`;

let out = '';
let i = 0;
const len = slice.length;

while (i < len) {
  const c = slice[i];
  const next = slice[i + 1];
  console.log(`i=${i}, c=${JSON.stringify(c)}, next=${JSON.stringify(next)}`);

  if (c === "'") {
    out += c;
    i++;
    while (i < len) {
      const sc = slice[i];
      out += sc;
      if (sc === '\\') {
        i++;
        if (i < len) out += slice[i];
      } else if (sc === "'") {
        break;
      }
      i++;
    }
    i++;
    continue;
  }

  if (c === '/' && next === '/') {
    console.log('Entered single line comment at i =', i);
    i += 2;
    while (i < len && slice[i] !== '\n' && slice[i] !== '\r') {
      i++;
    }
    continue;
  }

  out += c;
  i++;
}

console.log('Output:', JSON.stringify(out));

