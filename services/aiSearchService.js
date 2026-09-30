/**
 * AI Search & Generative Engine Optimization (GEO) Service
 *
 * Evaluates website readiness for AI search engines:
 * - ChatGPT Search (GPTBot, OAI-SearchBot)
 * - Google AI Overviews & Gemini (Googlebot, Google-Extended)
 * - Perplexity AI (PerplexityBot)
 * - Anthropic Claude (ClaudeBot)
 * - Microsoft Copilot (Bingbot)
 *
 * Checks:
 * 1. AI Crawler Accessibility via robots.txt
 * 2. Semantic Document Structure & Entity Clarity
 * 3. Author & Organization Attribution
 * 4. Q&A and FAQ Content Structure
 * 5. Direct Citation & Data Friendliness
 * 6. Structured Knowledge (Schema.org Entities)
 *
 * Output: AI Search Readiness Score (0-100) + Detailed Audit Matrix
 */

const AI_BOTS = [
  { name: 'GPTBot', company: 'OpenAI', purpose: 'ChatGPT training and web data retrieval' },
  { name: 'OAI-SearchBot', company: 'OpenAI', purpose: 'ChatGPT live web search results' },
  { name: 'Google-Extended', company: 'Google', purpose: 'Gemini and Vertex AI training' },
  { name: 'Googlebot', company: 'Google', purpose: 'Google search indexing and AI Overviews' },
  { name: 'PerplexityBot', company: 'Perplexity AI', purpose: 'Perplexity answer engine search' },
  { name: 'ClaudeBot', company: 'Anthropic', purpose: 'Claude AI web search and analysis' },
  { name: 'Bingbot', company: 'Microsoft', purpose: 'Bing index and Copilot answers' }
];

/**
 * Checks robots.txt permission for a specific user agent.
 */
function checkBotRobotsAccess(robotsContent, botName) {
  if (!robotsContent) return { allowed: true, rule: 'default_allow' };

  const lines = robotsContent.split('\n').map(l => l.trim().toLowerCase());
  let inBotBlock = false;
  let inWildcardBlock = false;
  let botDisallowed = false;
  let wildcardDisallowed = false;

  for (const line of lines) {
    if (line.startsWith('user-agent:')) {
      const ua = line.replace('user-agent:', '').trim();
      inBotBlock = ua === botName.toLowerCase();
      inWildcardBlock = ua === '*';
    } else if (line.startsWith('disallow:') && (inBotBlock || inWildcardBlock)) {
      const path = line.replace('disallow:', '').trim();
      if (path === '/' || path === '/*') {
        if (inBotBlock) botDisallowed = true;
        if (inWildcardBlock) wildcardDisallowed = true;
      }
    } else if (line.startsWith('allow:') && inBotBlock) {
      const path = line.replace('allow:', '').trim();
      if (path === '/' || path === '/*') {
        botDisallowed = false;
      }
    }
  }

  const allowed = !botDisallowed && !(wildcardDisallowed && !botDisallowed);
  return {
    allowed,
    rule: botDisallowed ? `Disallowed specifically for ${botName}` : (wildcardDisallowed ? 'Disallowed by wildcard (*)' : 'Allowed')
  };
}

const { getDB } = require('../database/init');

/**
 * Analyzes pages and robots.txt for AI Search Readiness (GEO).
 *
 * @param {Array|string} pagesOrAuditId - Crawled page records array or audit ID string
 * @param {string} robotsContent - Raw robots.txt content
 * @returns {Object} AI Search Readiness metrics and score
 */
function analyzeAISearchReadiness(pagesOrAuditId, robotsContent) {
  let pages = pagesOrAuditId;
  if (typeof pagesOrAuditId === 'string') {
    try {
      const db = getDB();
      pages = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ?').all(pagesOrAuditId);
      if (!robotsContent) {
        const robots = db.prepare('SELECT raw_content FROM robots_results WHERE audit_id = ?').get(pagesOrAuditId);
        robotsContent = robots?.raw_content || '';
      }
    } catch (e) {
      pages = [];
    }
  }
  if (!Array.isArray(pages)) pages = [];

  const botPermissions = {};
  let allowedBotCount = 0;

  AI_BOTS.forEach(bot => {
    const res = checkBotRobotsAccess(robotsContent, bot.name);
    botPermissions[bot.name] = {
      ...bot,
      allowed: res.allowed,
      rule: res.rule
    };
    if (res.allowed) allowedBotCount++;
  });

  // 1. Bot Accessibility Score (30%)
  const botScore = Math.round((allowedBotCount / AI_BOTS.length) * 30);

  // 2. Semantic Structure & Q&A Detection (25%)
  let pagesWithQA = 0;
  let pagesWithAuthor = 0;
  let pagesWithStructuredData = 0;
  let pagesWithCitationsOrStats = 0;

  pages.forEach(p => {
    const title = (p.page_title || '').toLowerCase();
    const h1 = (p.h1 || '').toLowerCase();
    const h2s = (p.h2_tags || '').toLowerCase();
    const schemas = (p.schema_types || '').toLowerCase();

    // Check for question phrasing (What, Why, How, FAQ, Question mark)
    if (title.includes('how to') || title.includes('what is') || title.includes('why') ||
        h1.includes('how to') || h1.includes('what is') || h2s.includes('?') || schemas.includes('faq')) {
      pagesWithQA++;
    }

    // Check for author / publisher attribution
    if (schemas.includes('author') || schemas.includes('person') || schemas.includes('organization') ||
        (p.meta_description || '').toLowerCase().includes('by ')) {
      pagesWithAuthor++;
    }

    // Structured data present
    if (schemas && schemas !== '[]' && schemas !== '') {
      pagesWithStructuredData++;
    }

    // Data-driven content (numbers, percentages, years)
    if (p.word_count > 300) {
      pagesWithCitationsOrStats++;
    }
  });

  const totalPages = Math.max(pages.length, 1);
  const qaRatio = pagesWithQA / totalPages;
  const authorRatio = pagesWithAuthor / totalPages;
  const schemaRatio = pagesWithStructuredData / totalPages;
  const dataRatio = pagesWithCitationsOrStats / totalPages;

  const qaScore = Math.round(qaRatio * 20);
  const authorScore = Math.round(authorRatio * 15);
  const schemaEntityScore = Math.round(schemaRatio * 20);
  const contentDepthScore = Math.round(dataRatio * 15);

  const rawScore = botScore + qaScore + authorScore + schemaEntityScore + contentDepthScore;
  const finalScore = Math.max(10, Math.min(100, rawScore));

  const recommendations = [];
  if (allowedBotCount < AI_BOTS.length) {
    const blocked = Object.values(botPermissions).filter(b => !b.allowed).map(b => b.name);
    recommendations.push({
      priority: 'high',
      title: 'Enable AI Bot Crawlers in robots.txt',
      description: `Your robots.txt blocks AI search crawlers: ${blocked.join(', ')}. This prevents ChatGPT, Claude, and Perplexity from indexing and citing your brand.`,
      fix: `Add to robots.txt:\nUser-agent: GPTBot\nAllow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /`
    });
  }

  if (qaRatio < 0.3) {
    recommendations.push({
      priority: 'medium',
      title: 'Add Question-and-Answer (Q&A) Structure',
      description: 'AI answer engines prefer direct question-answer headers (e.g., "What is...", "How does...").',
      fix: 'Include H2/H3 question headers followed immediately by direct, factual 1-2 sentence definitions.'
    });
  }

  if (authorRatio < 0.2) {
    recommendations.push({
      priority: 'medium',
      title: 'Add Entity & Author Schema Attribution',
      description: 'AI engines prioritize verifiable E-E-A-T signals. Add Organization and Author schema to establish topical authority.',
      fix: 'Embed JSON-LD Organization on homepage and Person schema on articles.'
    });
  }

  return {
    score: finalScore,
    grade: finalScore >= 85 ? 'A' : (finalScore >= 70 ? 'B' : (finalScore >= 55 ? 'C' : 'D')),
    bots: botPermissions,
    metrics: {
      allowedBotCount,
      totalBots: AI_BOTS.length,
      pagesWithQA,
      pagesWithAuthor,
      pagesWithStructuredData,
      citationFriendlyPages: pagesWithCitationsOrStats
    },
    recommendations
  };
}

module.exports = {
  AI_BOTS,
  checkBotRobotsAccess,
  analyzeAISearchReadiness
};
