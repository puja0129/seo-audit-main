const fs = require('fs');

const src = fs.readFileSync('public/js/app.js', 'utf8');

// Find the backtick before 153726
let lastBacktick = src.lastIndexOf('`', 153726);
console.log('Last backtick before 153726:', lastBacktick);
console.log('Snippet around lastBacktick:');
console.log(src.slice(lastBacktick - 20, lastBacktick + 50));

