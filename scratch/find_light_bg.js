const fs = require('fs');
const css = fs.readFileSync('public/css/app.css', 'utf8');

const lines = css.split('\n');
const hardcodedBackgrounds = [];

lines.forEach((l, i) => {
  const line = l.trim();
  if ((line.includes('background:') || line.includes('background-color:')) && 
      (line.includes('#FFF') || line.includes('#fff') || line.includes('#F') || line.includes('white') || line.includes('255, 255, 255')) &&
      !line.includes('var(')) {
    hardcodedBackgrounds.push((i+1) + ': ' + line);
  }
});

console.log('Found', hardcodedBackgrounds.length, 'hardcoded light backgrounds:');
console.log(hardcodedBackgrounds.slice(0, 50).join('\n'));
