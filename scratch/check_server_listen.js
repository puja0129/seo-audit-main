const fs = require('fs');

const srv = fs.readFileSync('server.js', 'utf8');
const lines = srv.split('\n');
lines.forEach((l, idx) => {
  if (l.includes('listen(') || l.includes('PORT')) {
    console.log(`Line ${idx+1}: ${l}`);
  }
});

