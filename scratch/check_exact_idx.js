const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');

let i = 154400;
while (i < 154425) {
  console.log(`i=${i}: ${JSON.stringify(src[i])} (code ${src.charCodeAt(i)})`);
  i++;
}

