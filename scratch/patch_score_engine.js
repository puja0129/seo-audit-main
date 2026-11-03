const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'services', 'scoreEngine.js');
let c = fs.readFileSync(file, 'utf8');
const target = `  return {
    overall: finalOverall,
    categoryScores,
    breakdown,
    indexableCount,
    totalPages: pages.length
  };`;
const replacement = `  return {
    overall: finalOverall,
    scoreStatus,
    scoreConfidence,
    categoryScores,
    breakdown,
    indexableCount,
    totalPages: pages.length
  };`;
const normC = c.replace(/\r\n/g, '\n');
const normT = target.replace(/\r\n/g, '\n');
const normR = replacement.replace(/\r\n/g, '\n');
if (normC.includes(normT)) {
  const updated = normC.replace(normT, normR);
  fs.writeFileSync(file, c.includes('\r\n') ? updated.replace(/\n/g, '\r\n') : updated, 'utf8');
  console.log('scoreEngine.js updated successfully');
} else {
  console.error('Target not found in scoreEngine.js');
}

