const fs = require('fs');
const path = require('path');

const code = fs.readFileSync(path.join(__dirname, '..', 'services', 'detailedCheckEngine.js'), 'utf8');

// Match check_code
const checkCodeMatches = [...code.matchAll(/check_code:\s*['"]([^'"]+)['"]/g)].map(m => m[1]);
console.log('Total check_code instances:', checkCodeMatches.length);

// Extract full check objects
const checks = [];
const blocks = code.split('addCheck({');
for (let i = 1; i < blocks.length; i++) {
  const block = blocks[i].split('});')[0];
  const codeMatch = block.match(/check_code:\s*['"]([^'"]+)['"]/);
  const catMatch = block.match(/category:\s*['"]([^'"]+)['"]/);
  const subMatch = block.match(/subcategory:\s*['"]([^'"]+)['"]/);
  const nameMatch = block.match(/name:\s*['"]([^'"]+)['"]/);
  const statusMatch = block.match(/status:\s*([^,\n]+)/);
  const sevMatch = block.match(/severity:\s*([^,\n]+)/);
  const descMatch = block.match(/description:\s*['"]([^'"]+)['"]/);

  if (codeMatch) {
    checks.push({
      check_code: codeMatch[1],
      category: catMatch ? catMatch[1] : 'Technical SEO',
      subcategory: subMatch ? subMatch[1] : (catMatch ? catMatch[1] : ''),
      name: nameMatch ? nameMatch[1] : codeMatch[1],
      raw_status: statusMatch ? statusMatch[1].trim() : '',
      raw_severity: sevMatch ? sevMatch[1].trim() : '',
      description: descMatch ? descMatch[1] : ''
    });
  }
}

console.log('Parsed checks count:', checks.length);
fs.writeFileSync(path.join(__dirname, 'parsed_checks.json'), JSON.stringify(checks, null, 2));
