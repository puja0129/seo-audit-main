const { checkBotRobotsAccess } = require('../../services/aiSearchService');
const { getDB, initDatabase } = require('../../database/init');

async function testPhase7And8() {
  console.log('========================================================================');
  console.log('   PHASE 7 & 8: SEO ENGINE VERIFICATION & ROBOTS.TXT (RFC 9309)         ');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(name, condition, details = '') {
    if (condition) {
      console.log(`  ✅ [PASS] ${name} ${details ? '(' + details + ')' : ''}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${name} ${details ? '(' + details + ')' : ''}`);
      failed++;
    }
  }

  // ==========================================================================
  // PHASE 8: ROBOTS.TXT RFC 9309 SPECIFICITY & PRECEDENCE TESTING
  // ==========================================================================
  console.log('--- 1. Robots.txt RFC 9309 Rules ---');

  // Case 1: Wildcard Disallowed, but GPTBot specifically Allowed
  const robots1 = `
User-agent: *
Disallow: /

User-agent: GPTBot
Allow: /
`;
  const res1GPT = checkBotRobotsAccess(robots1, 'GPTBot');
  const res1CC = checkBotRobotsAccess(robots1, 'ClaudeBot');
  assert('GPTBot allowed when wildcard disallows', res1GPT.allowed === true, res1GPT.rule);
  assert('ClaudeBot blocked by wildcard fallback', res1CC.allowed === false, res1CC.rule);

  // Case 2: Wildcard Allowed, but CCBot specifically Disallowed
  const robots2 = `
User-agent: *
Allow: /

User-agent: CCBot
Disallow: /
`;
  const res2CC = checkBotRobotsAccess(robots2, 'CCBot');
  const res2Google = checkBotRobotsAccess(robots2, 'Googlebot');
  assert('CCBot blocked by explicit specific rule', res2CC.allowed === false, res2CC.rule);
  assert('Googlebot allowed by wildcard rule', res2Google.allowed === true, res2Google.rule);

  // Case 3: Same block Allow vs Disallow precedence (Allow: / must take precedence)
  const robots3 = `
User-agent: GPTBot
Disallow: /
Allow: /
`;
  const res3 = checkBotRobotsAccess(robots3, 'GPTBot');
  assert('Allow takes precedence over Disallow in same block', res3.allowed === true, res3.rule);

  // Case 4: Empty robots.txt -> default allow
  const res4 = checkBotRobotsAccess('', 'PerplexityBot');
  assert('Empty robots content defaults to allow', res4.allowed === true, res4.rule);

  // ==========================================================================
  // PHASE 7: SEO ENGINE RULES VERIFICATION
  // ==========================================================================
  console.log('\n--- 2. SEO Issue Engine Rules Verification ---');
  initDatabase();
  const db = getDB();

  // Query issues detected in existing database
  const issueTypes = db.prepare('SELECT DISTINCT issue_code, category, severity FROM seo_issues ORDER BY category ASC').all();
  console.log(`  Total Unique Issue Rule Types Detected in Database: ${issueTypes.length}`);

  const requiredCategories = ['technical', 'onpage', 'content', 'indexability'];
  const foundCategories = new Set(issueTypes.map(i => i.category.toLowerCase()));

  for (const reqCat of requiredCategories) {
    const present = foundCategories.has(reqCat);
    assert(`Category "${reqCat}" present in issue engine output`, present);
  }

  // Check critical technical SEO rule coverage
  const issueCodes = new Set(issueTypes.map(i => i.issue_code));
  const expectedCodes = ['MISSING_TITLE', 'TITLE_TOO_SHORT', 'MISSING_H1', 'MISSING_META_DESCRIPTION'];
  for (const code of expectedCodes) {
    assert(`Core rule "${code}" active in issue catalog`, issueCodes.has(code));
  }

  console.log('\n========================================================================');
  console.log(`PHASE 7 & 8 SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('========================================================================\n');
}

testPhase7And8().catch(console.error);
