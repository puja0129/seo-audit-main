const fs = require('fs');
const html = fs.readFileSync('public/index.html','utf8');
const matches = [...html.matchAll(/<section id="(view-[a-zA-Z\-]+)"/g)];
matches.forEach(m => console.log(m[1]));
