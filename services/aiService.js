/**
 * AI Service — Provider Abstraction Layer
 * Supports: OpenAI, Anthropic, Google Gemini, Custom
 * 
 * IMPORTANT: AI never invents SEO data. It receives only verified DB facts.
 */

const axios = require('axios');
const { getDB } = require('../database/init');

// ─── Provider Configs ────────────────────────────────────────────────────────

const PROVIDERS = {
  openai: {
    name: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    costPer1kTokens: { input: 0.00015, output: 0.0006 }
  },
  anthropic: {
    name: 'Anthropic',
    endpoint: 'https://api.anthropic.com/v1/messages',
    defaultModel: 'claude-3-haiku-20240307',
    costPer1kTokens: { input: 0.00025, output: 0.00125 }
  },
  gemini: {
    name: 'Google Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
    defaultModel: 'gemini-flash-latest',
    costPer1kTokens: { input: 0.000075, output: 0.0003 }
  },
  groq: {
    name: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    costPer1kTokens: { input: 0.00005, output: 0.00008 }
  }
};

// ─── Settings Loader ─────────────────────────────────────────────────────────

function getAISettings() {
  const db = getDB();
  const rows = db.prepare("SELECT key, value FROM settings WHERE key LIKE 'ai_%'").all();
  const s = {};
  for (const r of rows) s[r.key] = r.value;

  const providerName = s.ai_provider || 'openai';
  const providers = db.prepare("SELECT * FROM api_providers WHERE name IN ('openai','anthropic','gemini','groq')").all();
  const providerRow = providers.find(p => p.name === providerName) || {};

  // Check process.env first for secure credential configuration, fallback to database api_providers table
  let envKey = '';
  if (providerName === 'groq') {
    envKey = process.env.GROQ_API_KEY || '';
  } else if (providerName === 'openai') {
    envKey = process.env.OPENAI_API_KEY || '';
  } else if (providerName === 'anthropic') {
    envKey = process.env.ANTHROPIC_API_KEY || '';
  } else if (providerName === 'gemini') {
    envKey = process.env.GEMINI_API_KEY || '';
  }

  const apiKey = envKey || providerRow.api_key || '';
  const defaultModel = PROVIDERS[providerName]?.defaultModel || (providerName === 'groq' ? 'openai/gpt-oss-120b' : 'gpt-4o-mini');

  return {
    provider: providerName,
    apiKey: apiKey,
    model: s.ai_model || defaultModel,
    temperature: parseFloat(s.ai_temperature || '0.3'),
    maxTokens: parseInt(s.ai_max_tokens || '2000'),
    monthlyTokenLimit: parseInt(s.ai_monthly_token_limit || '1000000'),
    enabled: s.ai_enabled === '1' && !!apiKey,
    autoAnalyze: s.ai_auto_analyze === '1'
  };
}

// ─── Token Usage Tracking ─────────────────────────────────────────────────────

function trackUsage(auditId, provider, model, operation, promptTokens, completionTokens) {
  const db = getDB();
  const cfg = PROVIDERS[provider] || {};
  const pTokens = parseInt(promptTokens, 10) || 0;
  const cTokens = parseInt(completionTokens, 10) || 0;
  const cost = cfg.costPer1kTokens
    ? (pTokens * cfg.costPer1kTokens.input / 1000) + (cTokens * cfg.costPer1kTokens.output / 1000)
    : 0;

  db.prepare(`INSERT INTO ai_usage (audit_id, provider, model, operation, prompt_tokens, completion_tokens, total_tokens, estimated_cost_usd)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
    auditId, provider, model, operation,
    pTokens, cTokens, pTokens + cTokens,
    Math.round(cost * 100000) / 100000
  );
}

function getMonthlyUsage() {
  const db = getDB();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  return db.prepare(`SELECT 
    SUM(total_tokens) as total_tokens,
    SUM(estimated_cost_usd) as total_cost,
    COUNT(*) as total_requests
    FROM ai_usage WHERE created_at >= ?`).get(monthStart) || {};
}

// ─── LLM Call — OpenAI ───────────────────────────────────────────────────────

async function callOpenAI(apiKey, model, messages, temperature, maxTokens) {
  const response = await axios.post(
    PROVIDERS.openai.endpoint,
    { model, messages, temperature, max_tokens: maxTokens, response_format: { type: 'json_object' } },
    { headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, timeout: 60000 }
  );
  const choice = response.data.choices?.[0];
  return {
    content: choice?.message?.content || '{}',
    promptTokens: response.data.usage?.prompt_tokens || 0,
    completionTokens: response.data.usage?.completion_tokens || 0
  };
}

// ─── LLM Call — Groq (OpenAI-Compatible) ──────────────────────────────────────

async function callGroq(apiKey, model, messages, temperature, maxTokens) {
  const targetModel = model || PROVIDERS.groq.defaultModel;
  const payload = {
    model: targetModel,
    messages,
    temperature: temperature !== undefined ? temperature : 0.3,
    max_tokens: maxTokens || 2000
  };

  const headers = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json'
  };

  let response;
  try {
    response = await axios.post(
      PROVIDERS.groq.endpoint,
      { ...payload, response_format: { type: 'json_object' } },
      { headers, timeout: 60000 }
    );
  } catch (err) {
    // If model does not support response_format: json_object, fallback to standard payload
    if (err.response?.status === 400 && /response_format|json_object/i.test(JSON.stringify(err.response?.data || ''))) {
      response = await axios.post(
        PROVIDERS.groq.endpoint,
        payload,
        { headers, timeout: 60000 }
      );
    } else {
      throw err;
    }
  }

  const choice = response.data?.choices?.[0];
  return {
    content: choice?.message?.content || '{}',
    promptTokens: response.data?.usage?.prompt_tokens || 0,
    completionTokens: response.data?.usage?.completion_tokens || 0
  };
}

// ─── LLM Call — Anthropic ────────────────────────────────────────────────────

async function callAnthropic(apiKey, model, messages, temperature, maxTokens) {
  const systemMsg = messages.find(m => m.role === 'system')?.content || '';
  const userMsgs = messages.filter(m => m.role !== 'system');
  const response = await axios.post(
    PROVIDERS.anthropic.endpoint,
    { model, system: systemMsg, messages: userMsgs, temperature, max_tokens: maxTokens },
    { headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' }, timeout: 60000 }
  );
  return {
    content: response.data.content?.[0]?.text || '{}',
    promptTokens: response.data.usage?.input_tokens || 0,
    completionTokens: response.data.usage?.output_tokens || 0
  };
}

// ─── LLM Call — Gemini ───────────────────────────────────────────────────────

async function callGemini(apiKey, model, messages, temperature, maxTokens) {
  const activeModel = (!model || model === 'gemini-1.5-flash' || model === 'gemini-1.5-pro' || model === 'gemini-2.5-flash')
    ? 'gemini-flash-latest'
    : model;
  const url = PROVIDERS.gemini.endpoint.replace('{model}', activeModel) + `?key=${apiKey}`;
  const parts = messages.map(m => ({ text: `[${m.role.toUpperCase()}] ${m.content}` }));
  const response = await axios.post(
    url,
    {
      contents: [{ parts }],
      generationConfig: { temperature, maxOutputTokens: maxTokens, responseMimeType: 'application/json' }
    },
    { headers: { 'Content-Type': 'application/json' }, timeout: 60000 }
  );
  const text = response.data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const usage = response.data.usageMetadata || {};
  return {
    content: text,
    promptTokens: usage.promptTokenCount || 0,
    completionTokens: usage.candidatesTokenCount || 0
  };
}

// ─── Main AI Call ─────────────────────────────────────────────────────────────

async function callAI(messages, operation = 'general', auditId = null) {
  const settings = getAISettings();

  if (!settings.apiKey) {
    if (settings.provider === 'groq') {
      return { ok: false, error: 'Groq API key is not configured.' };
    }
    return { ok: false, error: 'AI not configured. Add an API key in Settings → AI Providers.' };
  }

  if (!settings.enabled) {
    return { ok: false, error: 'AI not configured or disabled. Add an API key in Settings → AI Providers.' };
  }

  // Monthly limit check
  const usage = getMonthlyUsage();
  if (usage.total_tokens >= settings.monthlyTokenLimit) {
    return { ok: false, error: 'Monthly AI token limit reached. Adjust in Settings.' };
  }

  let result;
  try {
    if (settings.provider === 'openai') {
      result = await callOpenAI(settings.apiKey, settings.model, messages, settings.temperature, settings.maxTokens);
    } else if (settings.provider === 'groq') {
      result = await callGroq(settings.apiKey, settings.model, messages, settings.temperature, settings.maxTokens);
    } else if (settings.provider === 'anthropic') {
      result = await callAnthropic(settings.apiKey, settings.model, messages, settings.temperature, settings.maxTokens);
    } else if (settings.provider === 'gemini') {
      result = await callGemini(settings.apiKey, settings.model, messages, settings.temperature, settings.maxTokens);
    } else {
      return { ok: false, error: `Unknown AI provider: ${settings.provider}` };
    }

    // Parse JSON response
    let parsed;
    try {
      parsed = JSON.parse(result.content);
    } catch {
      // Try to extract JSON from markdown code blocks
      const jsonMatch = result.content.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) {
        try { parsed = JSON.parse(jsonMatch[1]); } catch { parsed = { raw: result.content }; }
      } else {
        parsed = { raw: result.content };
      }
    }

    // Track usage
    if (auditId) {
      trackUsage(auditId, settings.provider, settings.model, operation, result.promptTokens, result.completionTokens);
    }

    return {
      ok: true,
      data: parsed,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      provider: settings.provider,
      model: settings.model
    };
  } catch (err) {
    const safeError = sanitizeAiError(err, settings.apiKey);
    console.error('[AI Service] Error:', safeError);
    return { ok: false, error: safeError };
  }
}

// ─── Evidence Extractor (Hallucination Protection) ────────────────────────────
// Only extracts verified crawl data from DB — AI never invents facts

function extractAuditEvidence(auditId) {
  const db = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) return null;

  const pages = db.prepare(`SELECT url, page_title, meta_description, h1, h1_count, h2_tags, 
    canonical, robots_meta, word_count, images_count, images_without_alt,
    internal_links_count, external_links_count, schema_types, open_graph,
    http_status, is_indexable, indexability_reason, page_type, page_score,
    crawl_depth, is_in_sitemap
    FROM audit_pages WHERE audit_id = ? AND http_status > 0 LIMIT 100`).all(auditId);

  const issues = db.prepare(`SELECT category, issue_code, title, severity, description, 
    recommendation, current_value, recommended_value, page_id
    FROM seo_issues WHERE audit_id = ? ORDER BY 
    CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END
    LIMIT 100`).all(auditId);

  const sitemap = db.prepare('SELECT * FROM sitemap_results WHERE audit_id = ?').get(auditId);
  const robots = db.prepare('SELECT * FROM robots_results WHERE audit_id = ?').get(auditId);

  const issueSummary = {
    critical: issues.filter(i => i.severity === 'critical').length,
    high: issues.filter(i => i.severity === 'high').length,
    medium: issues.filter(i => i.severity === 'medium').length,
    low: issues.filter(i => i.severity === 'low').length
  };

  const categoryCounts = {};
  for (const i of issues) {
    categoryCounts[i.category] = (categoryCounts[i.category] || 0) + 1;
  }

  return {
    domain: audit.domain,
    url: audit.url,
    crawledAt: audit.finished_at || audit.started_at,
    totalPages: pages.length,
    // ── Business Context (only pass what user actually provided) ──────────────
    businessContext: {
      businessName:    audit.business_name    || null,
      industry:        audit.industry         || null,
      targetAudience:  audit.target_audience  || null,
      productsServices: audit.products_services || null,
      competitors:     audit.competitors      || null,
      brandPositioning: audit.brand_positioning || null,
      brandVoice:      audit.brand_voice      || null,
      targetKeywords:  audit.target_keywords  || null,
      targetCountry:   audit.target_country   || null,
      targetCity:      audit.target_city      || null,
      businessGoals:   audit.business_goals   || null,
      seoConstraints:  audit.seo_constraints  || null
    },
    scores: {
      overall: audit.overall_score,
      technical: audit.technical_score,
      onpage: audit.onpage_score,
      content: audit.content_score,
      indexability: audit.indexability_score,
      links: audit.links_score,
      performance: audit.performance_score,
      schema: audit.schema_score,
      images: audit.images_score
    },
    issueSummary,
    categoryCounts,
    topIssues: issues.slice(0, 20),
    pages: pages.slice(0, 50).map(p => ({
      url: p.url,
      title: p.page_title,
      meta: p.meta_description,
      h1: p.h1,
      wordCount: p.word_count,
      indexable: p.is_indexable,
      pageType: p.page_type,
      schemaTypes: tryParse(p.schema_types, []),
      imagesWithoutAlt: p.images_without_alt,
      httpStatus: p.http_status,
      canonical: p.canonical,
      inSitemap: p.is_in_sitemap
    })),
    sitemap: sitemap ? {
      exists: sitemap.exists,
      totalUrls: sitemap.total_urls,
      validUrls: sitemap.valid_urls,
      redirectUrls: sitemap.redirect_urls,
      notFoundUrls: sitemap.not_found_urls
    } : null,
    robots: robots ? {
      exists: robots.exists,
      issues: tryParse(robots.issues, [])
    } : null
  };
}

function extractPageEvidence(pageId) {
  const db = getDB();
  const page = db.prepare('SELECT * FROM audit_pages WHERE id = ?').get(pageId);
  if (!page) return null;

  const images = db.prepare('SELECT src, alt, filename, issues FROM page_images WHERE page_id = ? LIMIT 30').all(pageId);
  const schemas = db.prepare('SELECT schema_type, raw_json FROM page_schema WHERE page_id = ?').all(pageId);
  const links = db.prepare('SELECT target_url, anchor_text, link_type FROM page_links WHERE source_page_id = ? LIMIT 50').all(pageId);
  const issues = db.prepare('SELECT * FROM seo_issues WHERE page_id = ?').all(pageId);

  return {
    url: page.url,
    pageType: page.page_type,
    title: page.page_title,
    titleLength: page.title_length,
    meta: page.meta_description,
    metaLength: page.meta_description_length,
    h1: page.h1,
    h1Count: page.h1_count,
    h2s: tryParse(page.h2_tags, []),
    h3s: tryParse(page.h3_tags, []),
    canonical: page.canonical,
    robotsMeta: page.robots_meta,
    wordCount: page.word_count,
    paragraphCount: page.paragraph_count,
    headingCount: page.heading_count,
    language: page.language,
    imagesCount: page.images_count,
    imagesWithoutAlt: page.images_without_alt,
    internalLinks: page.internal_links_count,
    externalLinks: page.external_links_count,
    schemaTypes: tryParse(page.schema_types, []),
    openGraph: tryParse(page.open_graph, {}),
    isIndexable: page.is_indexable,
    indexabilityReason: page.indexability_reason,
    score: page.page_score,
    images: images.map(i => ({ src: i.src, alt: i.alt, filename: i.filename, issues: tryParse(i.issues, []) })),
    schemas: schemas.map(s => ({ type: s.schema_type, data: tryParse(s.raw_json, {}) })),
    links: links.slice(0, 20),
    issues: issues.map(i => ({ code: i.issue_code, title: i.title, severity: i.severity, recommendation: i.recommendation }))
  };
}

function tryParse(str, fallback) {
  try { return JSON.parse(str); } catch { return fallback; }
}

// ─── Error Sanitizer (Prevents API key exposure) ──────────────────────────────

function sanitizeAiError(err, apiKey) {
  let msg = err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || 'Unknown error';
  if (typeof msg !== 'string') {
    try { msg = JSON.stringify(msg); } catch { msg = String(msg); }
  }
  if (apiKey && apiKey.length > 5) {
    msg = msg.split(apiKey).join('[REDACTED]');
  }
  msg = msg.replace(/Bearer\s+[A-Za-z0-9_\-]+/gi, 'Bearer [REDACTED]')
           .replace(/gsk_[A-Za-z0-9]+/gi, '[REDACTED_GROQ_KEY]')
           .replace(/sk-[A-Za-z0-9]+/gi, '[REDACTED_KEY]');
  return msg;
}

// ─── AI Provider Test ─────────────────────────────────────────────────────────

async function testProvider(providerName, apiKey, model) {
  if (!apiKey) {
    if (providerName === 'groq') return { ok: false, error: 'Groq API key is not configured.' };
    return { ok: false, error: 'API key is required for testing' };
  }

  const messages = [
    { role: 'system', content: 'You are a helpful SEO assistant. Respond with valid JSON only.' },
    { role: 'user', content: 'Respond with: {"status": "ok", "message": "AI connection successful"}' }
  ];

  const startTime = Date.now();
  const testModel = model || PROVIDERS[providerName]?.defaultModel || (providerName === 'groq' ? 'openai/gpt-oss-120b' : 'gpt-4o-mini');
  const providerDisplay = PROVIDERS[providerName]?.name || (providerName === 'groq' ? 'Groq' : providerName);

  try {
    let result;
    if (providerName === 'openai') result = await callOpenAI(apiKey, testModel, messages, 0.1, 200);
    else if (providerName === 'groq') result = await callGroq(apiKey, testModel, messages, 0.1, 200);
    else if (providerName === 'anthropic') result = await callAnthropic(apiKey, testModel, messages, 0.1, 200);
    else if (providerName === 'gemini') result = await callGemini(apiKey, testModel, messages, 0.1, 200);
    else return { ok: false, error: `Unknown provider: ${providerName}` };

    const durationMs = Date.now() - startTime;
    return {
      ok: true,
      provider: providerDisplay,
      model: testModel,
      message: `${providerDisplay} connection successful`,
      responseTimeMs: durationMs,
      tokens: (result.promptTokens || 0) + (result.completionTokens || 0)
    };
  } catch (err) {
    const durationMs = Date.now() - startTime;
    const safeError = sanitizeAiError(err, apiKey);
    return {
      ok: false,
      provider: providerDisplay,
      model: testModel,
      message: `${providerDisplay} connection failed`,
      error: safeError,
      responseTimeMs: durationMs
    };
  }
}

// ─── System Prompt Builder ────────────────────────────────────────────────────

function buildSystemPrompt() {
  return `You are a Senior SEO Intelligence Engine integrated into an SEO Audit Platform.

CRITICAL RULES:
1. You ONLY analyze data provided to you. You NEVER invent backlinks, traffic, rankings, keyword positions, Domain Authority, Domain Rating, or any metric not explicitly in the provided data.
2. If data is unavailable, state: "Data unavailable — requires [specific data source]."
3. All responses MUST be valid JSON matching the requested schema.
4. Confidence levels: "high" = based on clear measurable evidence; "medium" = reasonable inference; "low" = limited data.
5. Every recommendation must be actionable, specific, and tied to the provided evidence.
6. Never recommend buying backlinks, PBN links, or manipulative SEO tactics.
7. Do not copy competitor content — only identify topic gaps.
8. FINAL DECISION always belongs to the user. AI provides recommendations, not commands.`;
}

module.exports = {
  PROVIDERS,
  callAI,
  callGroq,
  getAISettings,
  extractAuditEvidence,
  extractPageEvidence,
  buildSystemPrompt,
  trackUsage,
  getMonthlyUsage,
  testProvider,
  sanitizeAiError,
  tryParse
};
