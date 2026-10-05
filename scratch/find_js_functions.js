const fs = require('fs');
const lines = fs.readFileSync('public/js/app.js', 'utf8').split('\n');

const keywordView = lines.findIndex(l => l.includes('function loadKeywordsAndSerpView'));
const compView = lines.findIndex(l => l.includes('function handleCompetitorSelect') || l.includes('function crawlAndCompareCompetitor'));

console.log('loadKeywordsAndSerpView line:', keywordView + 1);
console.log('handleCompetitorSelect line:', compView + 1);
