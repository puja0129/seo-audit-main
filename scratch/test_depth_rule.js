'use strict';

const testPages = [
  { url: 'http://test.com/d0', crawl_depth: 0 },
  { url: 'http://test.com/d1', crawl_depth: 1 },
  { url: 'http://test.com/d2', crawl_depth: 2 },
  { url: 'http://test.com/d3', crawl_depth: 3 },
  { url: 'http://test.com/d4', crawl_depth: 4 },
  { url: 'http://test.com/d5', crawl_depth: 5 },
];

// detailedCheckEngine logic:
const deepPages = testPages.filter(p => ((p.crawl_depth ?? p.depth) || 0) > 3);
console.log('Total deep pages (>3):', deepPages.length);
console.log('Deep pages URLs and depths:', deepPages.map(p => ({ url: p.url, depth: p.crawl_depth })));

const status = deepPages.length === 0 ? 'PASS' : 'WARNING';
const score = deepPages.length === 0 ? 100 : Math.max(40, 100 - deepPages.length * 8);
console.log('Rule evaluation:', { status, score, affected: deepPages.length });
