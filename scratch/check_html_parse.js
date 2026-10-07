const cheerio = require('cheerio');
const fs = require('fs');

const html = fs.readFileSync('public/index.html', 'utf8');
const $ = cheerio.load(html);

console.log('Sections count:', $('section').length);
console.log('Cards count:', $('.card').length);
console.log('llmsTxtCard exists:', $('#llmsTxtCard').length > 0);
console.log('linkOpportunitiesCard exists:', $('#linkOpportunitiesCard').length > 0);
console.log('Global footer exists:', $('global-footer').length > 0);
console.log('✅ HTML parsed cleanly with Cheerio!');
