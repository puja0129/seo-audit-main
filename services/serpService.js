/**
 * SERP Analysis Service
 *
 * Provider abstraction for SERP (Search Engine Results Page) data.
 * Supported providers (configured via api_providers):
 *   - ValueSERP (valueserp)
 *   - SerpAPI (serpapi)
 *   - DataForSEO SERP (dataforseo)
 *   - None → returns "unavailable" with clear message
 *
 * RULES:
 * - NEVER scrapes search engines directly
 * - NEVER fabricates rankings, URLs, or SERP features
 * - If no provider: "SERP data unavailable — requires configured SERP provider"
 * - AI analysis only runs on real SERP data — never on invented data
 */

'use strict';

const axios   = require('axios');
const { getDB } = require('../database/init');
const { callAI, buildSystemPrompt } = require('./aiService');

// ─── Provider Configuration ───────────────────────────────────────────────────

function getSERPProvider() {
  const db = getDB();
  const setting = db.prepare("SELECT value FROM settings WHERE key = 'serp_provider'").get();
  const name = setting?.value || 'none';
  if (name === 'none') return { name: 'none', configured: false };

  const provider = db.prepare('SELECT * FROM api_providers WHERE name = ?').get(name);
  const apiKey = process.env[`${name.toUpperCase()}_API_KEY`] || provider?.api_key || null;
  return { name, configured: !!(apiKey && provider?.is_enabled), apiKey, provider };
}

// ─── ValueSERP Provider ────────────────────────────────────────────────────────

async function fetchValueSERP(keyword, location, apiKey) {
  const resp = await axios.get('https://api.valueserp.com/search', {
    params: { api_key: apiKey, q: keyword, location: location || 'United States', output: 'json', num: 10 },
    timeout: 20000
  });
  return parseSERPResponse(resp.data, 'valueserp');
}

// ─── SerpAPI Provider ──────────────────────────────────────────────────────────

async function fetchSerpAPI(keyword, location, apiKey) {
  const resp = await axios.get('https://serpapi.com/search.json', {
    params: { api_key: apiKey, q: keyword, location: location || 'United States', engine: 'google', num: 10 },
    timeout: 20000
  });
  return parseSERPResponse(resp.data, 'serpapi');
}

// ─── DataForSEO SERP Provider ──────────────────────────────────────────────────

async function fetchDataForSEOSERP(keyword, location, apiKey) {
  const [login, password] = apiKey.split(':');
  const resp = await axios.post(
    'https://api.dataforseo.com/v3/serp/google/organic/live/advanced',
    [{ keyword, location_name: location || 'United States', language_name: 'English', device: 'desktop', depth: 10 }],
    { auth: { username: login, password }, timeout: 25000 }
  );
  const result = resp.data?.tasks?.[0]?.result?.[0];
  if (!result) return null;

  const organic = (result.items || []).filter(i => i.type === 'organic');
  return {
    keyword,
    organic: organic.map((item, idx) => ({
      position: item.rank_group || idx + 1,
      url: item.url,
      title: item.title,
      description: item.description,
      domain: item.domain
    })),
    features: detectSERPFeatures(result.items || []),
    totalResults: result.items_count,
    source: 'DataForSEO'
  };
}

// ─── Generic SERP Response Parser ─────────────────────────────────────────────

function parseSERPResponse(data, source) {
  const organic = (data.organic_results || data.organic || []).map((item, idx) => ({
    position:    item.position || idx + 1,
    url:         item.link || item.url,
    title:       item.title,
    description: item.snippet || item.description,
    domain:      item.displayed_link || item.domain || (item.link ? new URL(item.link).hostname : null)
  }));

  const featureKeys = ['featured_snippet', 'people_also_ask', 'local_results', 'video_results',
    'image_results', 'shopping_results', 'knowledge_graph'];
  const features = {};
  for (const key of featureKeys) {
    features[key] = !!(data[key] || data[key.replace(/_/g, ' ')]);
  }

  return { keyword: data.search_parameters?.q, organic, features, totalResults: data.search_information?.total_results, source };
}

function detectSERPFeatures(items) {
  const types = items.map(i => i.type);
  return {
    featured_snippet: types.includes('featured_snippet'),
    people_also_ask:  types.includes('people_also_ask'),
    local_pack:       types.includes('local_pack'),
    video:            types.includes('video'),
    image:            types.includes('images'),
    shopping:         types.includes('shopping')
  };
}

// ─── AI Analysis of SERP Data ──────────────────────────────────────────────────

async function analyzeSERPWithAI(serpData, pageData, businessContext) {
  if (!serpData || !serpData.organic || serpData.organic.length === 0) return null;

  const prompt = `Analyze this SERP data for SEO insights. Only analyze the data provided — do not invent any metrics.

Keyword: ${serpData.keyword}
Top ranking pages: ${JSON.stringify(serpData.organic.slice(0, 5), null, 2)}
SERP features present: ${JSON.stringify(serpData.features)}
Our page: ${JSON.stringify(pageData || {})}
Business context: ${businessContext ? JSON.stringify(businessContext) : 'Not provided'}

Return JSON:
{
  "competitorInsights": [
    {"url": "...", "title": "...", "strengths": ["..."], "contentType": "..."}
  ],
  "contentGaps": ["topics ranking competitors cover that our page doesn't"],
  "serpFeatureOpportunities": ["which features our page could target and why"],
  "recommendedContentStructure": "brief description of what type of content performs best",
  "ranking_url": "the URL from our domain if present in results, or null",
  "our_position": null_or_number,
  "disclaimer": "Based on provided SERP snapshot only — rankings change constantly"
}`;

  try {
    const result = await callAI([
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: prompt }
    ], 'serp_analysis');
    return result.ok ? result.data : null;
  } catch { return null; }
}

// ─── Main: Run SERP Analysis for Audit Keywords ────────────────────────────────

async function runSERPAnalysis(auditId) {
  const db = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { status: 'error', reason: 'Audit not found' };

  const provider = getSERPProvider();
  if (!provider.configured) {
    return {
      status: 'unavailable',
      reason: `SERP data unavailable — requires configured SERP provider. Go to Settings → Providers and configure ${provider.name === 'none' ? 'ValueSERP, SerpAPI, or DataForSEO' : provider.name}.`,
      data: null
    };
  }

  const keywords = db.prepare('SELECT keyword FROM audit_keywords WHERE audit_id = ? AND type = ? LIMIT 10')
    .all(auditId, 'primary');

  const seedKeywords = keywords.map(k => k.keyword);
  if (seedKeywords.length === 0) {
    const kws = (audit.target_keywords || '').split(/[,\n;]+/).map(k => k.trim()).filter(Boolean).slice(0, 3);
    if (kws.length > 0) seedKeywords.push(...kws);
  }
  if (seedKeywords.length === 0) {
    return { status: 'skipped', reason: 'No keywords to analyze. Add target keywords to the audit.' };
  }

  const location = audit.target_city || audit.target_country || 'United States';
  const results = [];

  for (const kw of seedKeywords.slice(0, 5)) {
    try {
      let serpData;
      if (provider.name === 'valueserp') {
        serpData = await fetchValueSERP(kw, location, provider.apiKey);
      } else if (provider.name === 'serpapi') {
        serpData = await fetchSerpAPI(kw, location, provider.apiKey);
      } else if (provider.name === 'dataforseo') {
        serpData = await fetchDataForSEOSERP(kw, location, provider.apiKey);
      } else if (provider.name === 'brightdata') {
        return { status: 'unavailable', reason: 'BrightData SERP integration is not implemented. Please use ValueSERP, SerpAPI, or DataForSEO.', data: null };
      }

      if (serpData) {
        // AI analysis of this SERP (if enabled)
        const aiSettings = db.prepare("SELECT value FROM settings WHERE key = 'ai_enabled'").get();
        let aiAnalysis = null;
        if (aiSettings?.value === '1') {
          const homePage = db.prepare("SELECT page_title, h1, meta_description FROM audit_pages WHERE audit_id = ? AND page_type = 'homepage' LIMIT 1").get(auditId);
          aiAnalysis = await analyzeSERPWithAI(serpData, homePage, {
            businessName: audit.business_name, industry: audit.industry
          });
        }

        const record = { keyword: kw, serpData, aiAnalysis, analyzedAt: new Date().toISOString() };
        results.push(record);

        // Persist to serp_results table
        try {
          db.prepare(`INSERT OR REPLACE INTO serp_results
            (audit_id, keyword, organic_results, features, ai_analysis, provider, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
            auditId, kw,
            JSON.stringify(serpData.organic || []),
            JSON.stringify(serpData.features || {}),
            JSON.stringify(aiAnalysis || {}),
            provider.name,
            new Date().toISOString()
          );
        } catch {}
      }

      await new Promise(r => setTimeout(r, 500));
    } catch (err) {
      console.warn(`[SERPService] Error for keyword "${kw}":`, err.message);
    }
  }

  return {
    status: results.length > 0 ? 'completed' : 'failed',
    provider: provider.name,
    keywordsAnalyzed: results.length,
    results
  };
}

function getSERPSummary(auditId) {
  const db = getDB();
  try {
    const results = db.prepare('SELECT * FROM serp_results WHERE audit_id = ? ORDER BY id ASC').all(auditId);
    if (!results.length) {
      return {
        available: false,
        keywords: 0,
        queries: [],
        results: [],
        reason: 'No SERP data collected. Configure a SERP provider in Settings.'
      };
    }
    const mapped = results.map(r => ({
      ...r,
      organic_results: (() => { try { return JSON.parse(r.organic_results); } catch { return []; } })(),
      features:        (() => { try { return JSON.parse(r.features); } catch { return {}; } })(),
      ai_analysis:     (() => { try { return JSON.parse(r.ai_analysis); } catch { return null; } })()
    }));
    return {
      available: true,
      keywords: results.length,
      queries: mapped,
      results: mapped
    };
  } catch {
    return { available: false, keywords: 0, queries: [], results: [] };
  }
}

module.exports = { runSERPAnalysis, getSERPSummary, getSERPProvider };
