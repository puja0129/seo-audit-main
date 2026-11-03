const fs = require('fs');

let src = fs.readFileSync('public/js/app.js', 'utf8');

// Replace regex with split.join
src = src.replace("const safeName = s.name.replace(/'/g, \"\\\\'\");", "const safeName = s.name.split(\"'\").join(\"\\\\'\");");
src = src.replace(".replace(/'/g, '&#39;');", ".split(\"'\").join('&#39;');");

fs.writeFileSync('public/js/app.js', src, 'utf8');
console.log('Updated public/js/app.js lines 3675 & 6136');

