const fs = require('fs');

console.log('Files in directory:');
fs.readdirSync('.').forEach(f => {
  if (f.endsWith('.db') || f.endsWith('.sqlite') || f.endsWith('.json')) {
    console.log(f);
  }
});
if (fs.existsSync('storage')) {
  console.log('Files in storage:');
  fs.readdirSync('storage').forEach(f => {
    console.log('storage/' + f);
  });
}
if (fs.existsSync('database')) {
  console.log('Files in database:');
  fs.readdirSync('database').forEach(f => {
    console.log('database/' + f);
  });
}

