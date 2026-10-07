const { findInternalLinkOpportunities } = require('../services/keywordService');
const opps = findInternalLinkOpportunities('2569fd56-33ad-4df0-b765-72dd4f1622a6');
console.log('Total:', opps.totalOpportunities);
console.log(JSON.stringify(opps.opportunities.slice(0, 3), null, 2));
