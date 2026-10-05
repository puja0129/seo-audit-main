const fs = require('fs');
const initJs = fs.readFileSync('database/init.js', 'utf8');
const matches = initJs.match(/CREATE TABLE IF NOT EXISTS [a-z_]+/g);
if (matches) {
  matches.forEach(m => console.log(m));
} else {
  console.log('No tables found with CREATE TABLE syntax.');
}
