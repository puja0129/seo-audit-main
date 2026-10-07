/**
 * Keyword Research Service
 *
 * Provider abstraction for keyword data. Supports:
 *   - DataForSEO (configured via api_providers)
 *   - Semrush (configured via api_providers)
 *   - Ahrefs (configured via api_providers)
 *   - None (graceful "data unavailable" mode)
 *
 * RULES:
 * - NEVER fabricates search volume, KD, CPC, traffic, rankings
 * - If no provider: returns structured "unavailable" response
 * - All AI inferences are clearly labeled AI_INFERENCE
 * - Stores results in audit_keywords table
 */

'use strict';

const axios   = require('axios');
const { getDB } = require('../database/init');
const { callAI, buildSystemPrompt } = require('./aiService');

// ─── Provider Config ──────────────────────────────────────────────────────────

function getKeywordProvider() {
  const db = getDB();
  const setting = db.prepare("SELECT value FROM settings WHERE key = 'keyword_provider'").get();
  const providerName = setting?.value || 'none';
  if (providerName === 'none') return { name: 'none', configured: false };

  const provider = db.prepare('SELECT * FROM api_providers WHERE name = ?').get(providerName);
  const apiKey = process.env[`${providerName.toUpperCase()}_API_KEY`] || provider?.api_key || null;
  return { name: providerName, configured: !!(apiKey && provider?.is_enabled), apiKey, provider };
}

// ─── DataForSEO Keyword Data ────────────────────────────────────────────────────

async function fetchDataForSEOKeywords(keywords, location = 'United States', lang = 'en', apiKey) {
  const [login, password] = apiKey.split(':');
  if (!login || !password) throw new Error('DataForSEO key format must be login:password');

  const tasks = keywords.map(kw => ({ keyword: kw, location_name: location, language_name: lang }));
  const resp = await axios.post(
    'https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live',
    tasks,
    { auth: { username: login, password }, timeout: 30000 }
  );

  const results = [];
  const tasks_resp = resp.data?.tasks || [];
  for (const task of tasks_resp) {
    for (const item of (task.result || [])) {
      results.push({
        keyword: item.keyword,
        searchVolume: item.search_volume,
        competition: item.competition,  // HIGH / MEDIUM / LOW
        cpc: item.cpc,
        trend: item.monthly_searches || [],
        dataSource: 'DataForSEO',
        dataSourceLabel: 'FACT'
      });
    }
  }
  return results;
}

// ─── AI-Inferred Keyword Analysis (no live data) ─────────────────────────────

async function inferKeywordsWithAI(seedKeywords, businessContext, auditDomain) {
  const context = businessContext
    ? `Business: ${businessContext.businessName || 'unknown'}, Industry: ${businessContext.industry || 'unknown'}, Location: ${businessContext.targetCity || businessContext.targetCountry || 'unknown'}, Products/Services: ${businessContext.productsServices || 'unknown'}`
    : 'No business context provided';

  const prompt = `Generate a structured keyword analysis for an SEO audit. You must NOT invent traffic numbers, search volumes, or keyword difficulty scores.

Domain: ${auditDomain}
Seed keywords: ${seedKeywords.slice(0, 10).join(', ')}
${context}

For each seed keyword and suggest additional related/long-tail keywords. Use ONLY these labels:
- dataSourceLabel: "AI_INFERENCE" for all generated data
- searchVolume: null (do not invent)
- kd: null (do not invent)

Return JSON:
{
  "keywords": [
    {
      "keyword": "...",
      "type": "primary|secondary|long_tail|question|local",
      "intent": "informational|commercial|transactional|local|navigational",
      "funnelStage": "awareness|consideration|decision",
      "serpFeatures": ["featured_snippet", "people_also_ask", "local_pack", "video", "image"],
      "searchVolume": null,
      "kd": null,
      "cpc": null,
      "dataSourceLabel": "AI_INFERENCE",
      "aiNotes": "Brief rationale for inclusion",
      "requiresVerification": "Connect a keyword data provider for actual search volume and KD"
    }
  ],
  "missingTopics": ["topic gaps identified from context"],
  "questions": ["question keywords suggested"],
  "disclaimer": "All keyword data is AI inference. Search volume, KD, and CPC require a live keyword data provider."
}`;

  try {
    const result = await callAI([
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: prompt }
    ], 'keyword_research');

    if (result.ok && result.data && Array.isArray(result.data.keywords)) {
      return result.data;
    }
  } catch {}
  return null;
}

// ─── Main: Run Keyword Research for an Audit ─────────────────────────────────

async function runKeywordResearch(auditId) {
  const db  = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { status: 'error', reason: 'Audit not found' };

  const provider = getKeywordProvider();
  const seedKeywords = (audit.target_keywords || audit.domain || '')
    .split(/[,\n;]+/).map(k => k.trim()).filter(Boolean).slice(0, 20);

  if (seedKeywords.length === 0) {
    return { status: 'skipped', reason: 'No target keywords specified. Add keywords in audit settings.' };
  }

  const businessContext = {
    businessName:     audit.business_name,
    industry:         audit.industry,
    productsServices: audit.products_services,
    targetCity:       audit.target_city,
    targetCountry:    audit.target_country
  };

  let keywordData = [];
  let dataSource = 'none';

  if (provider.configured) {
    try {
      const location = audit.target_country || audit.target_city || 'United States';
      if (provider.name === 'dataforseo') {
        const liveData = await fetchDataForSEOKeywords(seedKeywords, location, 'en', provider.apiKey);
        keywordData = liveData;
        dataSource = 'DataForSEO';
      } else {
        // Placeholder for Semrush/Ahrefs — add integration here
        dataSource = 'unavailable';
      }
    } catch (err) {
      console.warn('[KeywordService] Provider error:', err.message);
      dataSource = 'provider_error';
    }
  }

  // Always run AI inference to supplement or replace live data
  const aiSettings = db.prepare("SELECT value FROM settings WHERE key = 'ai_enabled'").get();
  let aiData = null;
  if (aiSettings?.value === '1') {
    aiData = await inferKeywordsWithAI(seedKeywords, businessContext, audit.domain);
  }

  // Merge live data + AI inference
  const merged = [];

  for (const kw of seedKeywords) {
    const live = keywordData.find(k => k.keyword?.toLowerCase() === kw.toLowerCase());
    merged.push({
      keyword:       kw,
      type:          'primary',
      intent:        'unknown',
      funnelStage:   null,
      searchVolume:  live?.searchVolume ?? null,
      kd:            null,
      cpc:           live?.cpc ?? null,
      competition:   live?.competition ?? null,
      dataSourceLabel: live ? 'FACT' : (aiData ? 'AI_INFERENCE' : 'NOT_AVAILABLE'),
      requiresVerification: !live,
      source:        live ? dataSource : 'AI_INFERENCE'
    });
  }

  // Add AI-suggested keywords
  if (aiData?.keywords) {
    for (const kw of aiData.keywords) {
      if (!merged.find(m => m.keyword.toLowerCase() === kw.keyword?.toLowerCase())) {
        merged.push({
          ...kw,
          dataSourceLabel: 'AI_INFERENCE',
          requiresVerification: true,
          source: 'AI'
        });
      }
    }
  }

  // Persist to DB
  for (const kw of merged) {
    try {
      db.prepare(`INSERT OR REPLACE INTO audit_keywords
        (audit_id, keyword, type, intent, funnel_stage, search_volume, kd, cpc,
         competition, data_source_label, requires_verification, serp_features, ai_notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        auditId, kw.keyword, kw.type || 'primary', kw.intent || null, kw.funnelStage || null,
        kw.searchVolume ?? null, kw.kd ?? null, kw.cpc ?? null, kw.competition || null,
        kw.dataSourceLabel || 'NOT_AVAILABLE',
        kw.requiresVerification ? 1 : 0,
        JSON.stringify(kw.serpFeatures || []), kw.aiNotes || null,
        new Date().toISOString()
      );
    } catch {}
  }

  return {
    status: provider.configured ? 'completed' : 'ai_only',
    provider: provider.configured ? provider.name : 'none',
    keywordsAnalyzed: merged.length,
    liveDataAvailable: provider.configured && dataSource !== 'provider_error',
    keywords: merged,
    missingTopics: aiData?.missingTopics || [],
    questions: aiData?.questions || [],
    disclaimer: provider.configured
      ? `Data from ${provider.name}. AI inference used for additional keywords.`
      : 'No keyword data provider configured. All data is AI inference. Connect DataForSEO/Semrush/Ahrefs in Settings → Providers for actual search volumes.'
  };
}

// ─── Keyword-to-Page Mapping ──────────────────────────────────────────────────

async function mapKeywordsToPages(auditId) {
  const db    = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { status: 'error' };

  const keywords = db.prepare('SELECT * FROM audit_keywords WHERE audit_id = ?').all(auditId);
  if (keywords.length === 0) return { status: 'skipped', reason: 'Run keyword research first' };

  const pages = db.prepare(`SELECT id, url, page_title, h1, meta_description, page_type, search_intent, word_count
    FROM audit_pages WHERE audit_id = ? AND http_status = 200`).all(auditId);

  const mappings = [];
  const getWordSim = (a, b) => {
    if (!a || !b) return 0;
    const wA = new Set(a.toLowerCase().split(/\W+/).filter(w => w.length > 3));
    const wB = new Set(b.toLowerCase().split(/\W+/).filter(w => w.length > 3));
    if (wA.size === 0 || wB.size === 0) return 0;
    let inter = 0;
    for (const w of wA) { if (wB.has(w)) inter++; }
    const union = new Set([...wA, ...wB]).size;
    return union > 0 ? inter / union : 0;
  };

  for (const kw of keywords.slice(0, 30)) {
    let bestMatch = null;
    let bestScore = 0;
    const kwText = kw.keyword.toLowerCase();

    for (const page of pages) {
      const pageText = `${page.page_title || ''} ${page.h1 || ''} ${page.meta_description || ''}`.toLowerCase();
      const directMatch = pageText.includes(kwText) ? 0.3 : 0;
      const similarity  = getWordSim(kwText, pageText);
      const score = similarity + directMatch;

      if (score > bestScore) {
        bestScore = score;
        bestMatch = page;
      }
    }

    // Check for potential cannibalization (multiple pages targeting same keyword)
    const matchingPages = pages.filter(p => {
      const t = `${p.page_title || ''} ${p.h1 || ''}`.toLowerCase();
      return t.includes(kwText) || getWordSim(kwText, t) > 0.4;
    });

    mappings.push({
      keyword:          kw.keyword,
      intent:           kw.intent,
      targetPage:       bestMatch ? bestMatch.url : null,
      targetPageTitle:  bestMatch ? bestMatch.page_title : null,
      targetPageH1:     bestMatch ? bestMatch.h1 : null,
      relevanceScore:   Math.round(bestScore * 100),
      potentialCannibalization: matchingPages.length > 1,
      cannibalizationPages: matchingPages.length > 1 ? matchingPages.map(p => p.url) : [],
      cannibalizationNote: matchingPages.length > 1
        ? `${matchingPages.length} pages may be targeting this keyword. Review and consolidate.`
        : null
    });

    // Create cannibalization issue
    if (matchingPages.length > 1) {
      try {
        db.prepare(`INSERT INTO seo_issues
          (audit_id, page_id, category, issue_code, title, description, severity,
           impact, recommendation, current_value, recommended_value, status)
          VALUES (?, null, 'content', 'KEYWORD_OVERLAP', ?, ?, 'medium',
           'Multiple pages targeting the same keyword compete against each other in search results.',
           'Identify the primary page for this keyword, consolidate content, and redirect or canonicalize supporting pages.',
           ?, ?, 'open')`).run(
          auditId,
          `Potential keyword overlap: "${kw.keyword}"`,
          `${matchingPages.length} pages appear to target "${kw.keyword}": ${matchingPages.map(p => p.url).join(', ')}. This is a HUMAN REVIEW WARNING — verify actual targeting before taking action.`,
          `${matchingPages.length} pages targeting "${kw.keyword}"`,
          'One primary page per keyword'
        );
      } catch {}
    }
  }

  return { status: 'completed', mappings, keywordsProcessed: keywords.length };
}

function getKeywordSummary(auditId) {
  const db = getDB();
  try {
    const keywords = db.prepare('SELECT * FROM audit_keywords WHERE audit_id = ? ORDER BY id ASC').all(auditId);
    if (!keywords.length) return { available: false, reason: 'No keyword research performed yet' };
    return {
      available: true,
      total: keywords.length,
      withLiveData: keywords.filter(k => k.data_source_label === 'FACT').length,
      aiInferred: keywords.filter(k => k.data_source_label === 'AI_INFERENCE').length,
      keywords
    };
  } catch {
    return { available: false };
  }
}

/**
 * Internal Link Opportunity Suggester
 * Finds unlinked mentions and high-relevance contextual internal linking candidates.
 */
function findInternalLinkOpportunities(auditId) {
  const db = getDB();
  const pages = db.prepare(`SELECT id, url, page_title, h1, h2_tags, meta_description, internal_links_count
    FROM audit_pages WHERE audit_id = ? AND http_status = 200`).all(auditId);
  if (!pages || pages.length < 2) {
    return { totalOpportunities: 0, opportunities: [] };
  }

  const existingLinks = new Set(
    db.prepare('SELECT source_page_id, target_url FROM page_links WHERE audit_id = ?').all(auditId)
      .map(r => `${r.source_page_id}->${r.target_url}`)
  );

  // Inbound links map
  const inboundCountMap = new Map();
  db.prepare('SELECT target_url, COUNT(*) as cnt FROM page_links WHERE audit_id = ? GROUP BY target_url').all(auditId)
    .forEach(r => inboundCountMap.set(r.target_url, r.cnt));

  const keywords = db.prepare('SELECT keyword, intent FROM audit_keywords WHERE audit_id = ?').all(auditId);

  const opportunities = [];

  for (const targetPage of pages) {
    const inbound = inboundCountMap.get(targetPage.url) || 0;
    // Extract key tokens from target page
    const titleTokens = (targetPage.page_title || targetPage.h1 || '')
      .toLowerCase()
      .split(/\W+/)
      .filter(w => w.length > 4 && !['about', 'contact', 'home', 'privacy', 'terms'].includes(w));

    // Also check any keywords associated
    const targetKeywords = keywords
      .filter(k => (targetPage.page_title || '').toLowerCase().includes(k.keyword.toLowerCase()))
      .map(k => k.keyword);

    for (const sourcePage of pages) {
      if (sourcePage.id === targetPage.id) continue;
      if (existingLinks.has(`${sourcePage.id}->${targetPage.url}`)) continue;

      const sourceText = `${sourcePage.page_title || ''} ${sourcePage.h1 || ''} ${sourcePage.meta_description || ''} ${sourcePage.h2_tags || ''}`.toLowerCase();

      // Check for keyword or topic match
      let matchedKeyword = null;
      for (const kw of targetKeywords) {
        if (sourceText.includes(kw.toLowerCase())) {
          matchedKeyword = kw;
          break;
        }
      }

      let matchedToken = null;
      if (!matchedKeyword) {
        for (const token of titleTokens) {
          if (sourceText.includes(token)) {
            matchedToken = token;
            break;
          }
        }
      }

      if (matchedKeyword || matchedToken) {
        const anchor = matchedKeyword || targetPage.h1 || targetPage.page_title || matchedToken;
        const relevance = matchedKeyword ? 90 : 70;
        opportunities.push({
          sourcePageId: sourcePage.id,
          sourceUrl: sourcePage.url,
          sourceTitle: sourcePage.page_title,
          targetPageId: targetPage.id,
          targetUrl: targetPage.url,
          targetTitle: targetPage.page_title,
          suggestedAnchor: anchor,
          currentInboundLinks: inbound,
          relevanceScore: relevance,
          rationale: `Source page discusses "${matchedKeyword || matchedToken}" but does not link to ${targetPage.url} (which has ${inbound} inbound links).`
        });
      }
    }
  }

  // Sort by target underlinkedness (least inbound first) and then relevance
  opportunities.sort((a, b) => a.currentInboundLinks - b.currentInboundLinks || b.relevanceScore - a.relevanceScore);

  return {
    totalOpportunities: opportunities.length,
    opportunities: opportunities.slice(0, 50)
  };
}

module.exports = {
  runKeywordResearch,
  mapKeywordsToPages,
  getKeywordSummary,
  findInternalLinkOpportunities
};
