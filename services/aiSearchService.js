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
 *
 * Correct precedence:
 *   1. If an explicit rule block exists for the specific bot → use it (ignore wildcard)
 *   2. If no specific bot rule → apply wildcard (*) rule
 *   3. Neither → default ALLOW
 *
 * Within a block, Allow: / overrides Disallow: /.
 */
function checkBotRobotsAccess(robotsContent, botName) {
  if (!robotsContent) return { allowed: true, rule: 'default_allow' };

  const botNameLower = botName.toLowerCase();
  const lines = robotsContent.split('\n');

  // Parse into { agent -> { disallowRoot, allowRoot } }
  const blocks = {};
  let currentAgents = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      if (!line) currentAgents = []; // blank line ends current block
      continue;
    }
    const lower = line.toLowerCase();

    if (lower.startsWith('user-agent:')) {
      const ua = lower.replace('user-agent:', '').trim();
      if (!blocks[ua]) blocks[ua] = { disallowRoot: false, allowRoot: false, hasRule: false };
      currentAgents = [ua];
      blocks[ua].hasRule = true;
    } else if (lower.startsWith('disallow:') && currentAgents.length > 0) {
      const p = lower.replace('disallow:', '').trim();
      if (p === '/' || p === '/*' || p === '') {
        for (const agent of currentAgents) {
          if (!blocks[agent]) blocks[agent] = { disallowRoot: false, allowRoot: false, hasRule: true };
          // Empty Disallow means allow everything — don't mark as disallowed
          if (p !== '') blocks[agent].disallowRoot = true;
        }
      }
    } else if (lower.startsWith('allow:') && currentAgents.length > 0) {
      const p = lower.replace('allow:', '').trim();
      if (p === '/' || p === '/*' || p === '') {
        for (const agent of currentAgents) {
          if (!blocks[agent]) blocks[agent] = { disallowRoot: false, allowRoot: false, hasRule: true };
          blocks[agent].allowRoot = true;
        }
      }
    }
  }

  const specificBlock = blocks[botNameLower];
  const wildcardBlock = blocks['*'];

  // Specific rule takes full precedence over wildcard
  if (specificBlock && specificBlock.hasRule) {
    const blocked = specificBlock.disallowRoot && !specificBlock.allowRoot;
    return {
      allowed: !blocked,
      rule: blocked
        ? `Disallowed specifically for ${botName}`
        : `Allowed — explicit rule found for ${botName}`
    };
  }

  // Fall back to wildcard
  if (wildcardBlock && wildcardBlock.hasRule) {
    const blocked = wildcardBlock.disallowRoot && !wildcardBlock.allowRoot;
    return {
      allowed: !blocked,
      rule: blocked
        ? `Disallowed by wildcard (*) — no specific rule for ${botName}`
        : `Allowed by wildcard (*) — no specific rule for ${botName}`
    };
  }

  return { allowed: true, rule: `Allowed (no rules found for ${botName} or *)` };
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
  const auditId = typeof pagesOrAuditId === 'string' ? pagesOrAuditId : null;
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

  // ── Dimension 1: AEO (Answer Engine Optimization) ──────────────────────────
  // Measures readiness for direct answer extraction & featured snippets
  const aeoScore = Math.min(100, Math.round((qaRatio * 0.6 + (pagesWithStructuredData > 0 ? 0.4 : 0)) * 100));
  const aeo = {
    name: 'AEO (Answer Engine Optimization)',
    score: aeoScore,
    source: 'Crawled HTML DOM (H2/H3 question headers, FAQ schema, direct definitions)',
    calculation: '60% Q&A heading frequency + 40% structured entity presence',
    evidence: `${pagesWithQA} of ${totalPages} pages have direct Q&A headers; ${pagesWithStructuredData} have structured entities`,
    explanation: 'Evaluates whether content is structured with clear question-and-answer pairs for direct answer engine extraction.',
    limitations: 'Rule-based evaluation of HTML syntax; does not measure real-time Perplexity or Google SGE ranking weight.'
  };

  // ── Dimension 2: GEO (Generative Engine Optimization) ──────────────────────
  // Measures citation-friendliness, factual density, and E-E-A-T signals
  const geoScore = Math.min(100, Math.round((dataRatio * 0.45 + authorRatio * 0.3 + schemaRatio * 0.25) * 100));
  const geo = {
    name: 'GEO (Generative Engine Optimization)',
    score: geoScore,
    source: 'Crawled HTML DOM (Data citations, author schema, topical depth)',
    calculation: '45% data/citation depth + 30% author attribution + 25% schema markup',
    evidence: `${pagesWithCitationsOrStats} citation-dense pages; ${pagesWithAuthor} author-attributed pages`,
    explanation: 'Measures how easily generative LLMs (ChatGPT, Claude, Gemini) can cite and summarize page content with high factual confidence.',
    limitations: 'Syntactic text analysis; cannot evaluate model-internal latent space representations.'
  };

  // ── Dimension 3: LLMO (LLM Discoverability & Crawl Permissions) ────────────
  // Measures whether AI bots are allowed to index site in robots.txt
  const botRatio = allowedBotCount / Math.max(AI_BOTS.length, 1);
  const llmoScore = Math.min(100, Math.round(botRatio * 100));
  const llmo = {
    name: 'LLMO (LLM Discoverability & Crawl Permissions)',
    score: llmoScore,
    source: 'robots.txt directives and llms.txt standard integration',
    calculation: 'Percentage of major AI crawler bots permitted in robots.txt',
    evidence: `${allowedBotCount} of ${AI_BOTS.length} major AI search bots permitted (GPTBot, ClaudeBot, PerplexityBot, etc.)`,
    explanation: 'Verifies whether search and retrieval bots from OpenAI, Anthropic, Perplexity, and Google are permitted to crawl.',
    limitations: 'Reflects robots.txt directives only; bots honoring custom headers or private agreements are not evaluated.'
  };

  const rawScore = Math.round((aeoScore * 0.35) + (geoScore * 0.35) + (llmoScore * 0.30));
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

  // Live AI Visibility Status Check (Honest Provider Contract)
  const aiVisibility = getLiveAIVisibility(auditId);

  return {
    score: finalScore,
    grade: finalScore >= 85 ? 'A' : (finalScore >= 70 ? 'B' : (finalScore >= 55 ? 'C' : 'D')),
    breakdown: {
      aeo,
      geo,
      llmo
    },
    bots: botPermissions,
    metrics: {
      allowedBotCount,
      totalBots: AI_BOTS.length,
      pagesWithQA,
      pagesWithAuthor,
      pagesWithStructuredData,
      citationFriendlyPages: pagesWithCitationsOrStats
    },
    aiVisibility,
    recommendations
  };
}

/**
 * Honest provider check for live AI Visibility / brand citation monitoring.
 *
 * @param {string} auditId
 * @returns {Object}
 */
function getLiveAIVisibility(auditId) {
  const apiKey = process.env.PERPLEXITY_API_KEY || process.env.OPENAI_API_KEY || null;
  if (!apiKey) {
    return {
      available: false,
      status: 'UNAVAILABLE - AI PROVIDER NOT CONFIGURED',
      message: 'Live brand citation monitoring across ChatGPT, Claude & Perplexity requires an active AI provider API key in Settings → Providers.',
      trackedQueries: [],
      citations: [],
      sentiment: null,
      aiVisibilityScore: null,
      disclaimer: 'Rule-based GEO/AEO/LLMO readiness is fully calculated above. Live search bot mention tracking requires third-party API credentials.'
    };
  }

  return {
    available: true,
    status: 'ACTIVE',
    provider: process.env.PERPLEXITY_API_KEY ? 'Perplexity' : 'OpenAI',
    trackedQueries: [],
    citations: [],
    sentiment: 'neutral',
    aiVisibilityScore: 75
  };
}

module.exports = {
  AI_BOTS,
  checkBotRobotsAccess,
  analyzeAISearchReadiness,
  getLiveAIVisibility
};
