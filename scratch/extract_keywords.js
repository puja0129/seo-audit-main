const fs = require('fs');
const html = fs.readFileSync('public/index.html', 'utf8');
const start = html.indexOf('id="view-keywords-serp"');
if (start > -1) {
  const end = html.indexOf('</section>', start);
  console.log(html.substring(start, end + 10).substring(0, 1500));
} else {
  console.log('view-keywords-serp not found');
}
