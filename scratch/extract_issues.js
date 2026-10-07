const fs = require('fs');
const path = require('path');

const code = fs.readFileSync(path.join(__dirname, '..', 'services', 'issueEngine.js'), 'utf8');

const issues = [];
const blocks = code.split('createIssue(');
for (let i = 1; i < blocks.length; i++) {
  const block = blocks[i].split('});')[0];
  const codeMatch = block.match(/code:\s*['"]([^'"]+)['"]/);
  const catMatch = block.match(/category:\s*['"]([^'"]+)['"]/);
  const titleMatch = block.match(/title:\s*['"`]([^'"`]+)['"`]/);
  const sevMatch = block.match(/severity:\s*['"]([^'"]+)['"]/);

  if (codeMatch) {
    issues.push({
      code: codeMatch[1],
      category: catMatch ? catMatch[1] : 'technical',
      title: titleMatch ? titleMatch[1] : codeMatch[1],
      severity: sevMatch ? sevMatch[1] : 'medium'
    });
  }
}

console.log('Total issues in issueEngine:', issues.length);
fs.writeFileSync(path.join(__dirname, 'parsed_issues.json'), JSON.stringify(issues, null, 2));
