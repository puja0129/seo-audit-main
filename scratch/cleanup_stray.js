const fs = require('fs');
const files = ['c.command))', 'console.error(e.message))', 'console.log(u', '{'];
for (const f of files) {
  if (fs.existsSync(f)) {
    fs.unlinkSync(f);
    console.log('Removed:', f);
  }
}
