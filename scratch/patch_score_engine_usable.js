const fs = require('fs');

let content = fs.readFileSync('services/scoreEngine.js', 'utf8');
const target = "const usablePages = pages.filter(p => p.http_status >= 200 && p.http_status < 400 && p.status === 'analyzed');";
const replacement = `const usablePages = pages.filter(p => {
    const isSuccessHttp = p.http_status >= 200 && p.http_status < 400;
    const isNotFailed = p.status !== 'robots_blocked' && p.status !== 'error' && p.status !== 'failed' && p.status !== 'timeout';
    return isSuccessHttp && isNotFailed;
  });`;

if (!content.includes(target)) {
  console.error('Target not found!');
  process.exit(1);
}
content = content.replace(target, replacement);
fs.writeFileSync('services/scoreEngine.js', content, 'utf8');
console.log('Successfully updated usablePages condition in services/scoreEngine.js');

