/**
 * Content Refresh Service
 *
 * Analyzes existing page content and recommends targeted refresh actions.
 * Actions: KEEP | UPDATE | EXPAND | REMOVE | REPLACE | ADD
 *
 * Uses existing page crawl data + AI analysis.
 * Never invents historical changes. If no history, clearly states that.
 */

'use strict';

const { getDB }   = require('../database/init');
const { callAI, buildSystemPrompt, tryParse } = require('./aiService');

async function analyzeContentRefresh(pageId, options = {}) {
  const db    = getDB();
  const page  = db.prepare('SELECT * FROM audit_pages WHERE id = ?').get(pageId);
  if (!page) return { status: 'error', reason: 'Page not found' };

  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(page.audit_id);

  const targetKeyword = options.targetKeyword || audit?.target_keywords?.split(',')[0]?.trim() || null;
  const businessContext = {
    businessName:    audit?.business_name,
    industry:        audit?.industry,
    targetAudience:  audit?.target_audience,
    brandVoice:      audit?.brand_voice,
    productsServices: audit?.products_services,
    businessGoals:   audit?.business_goals
  };

  const issues = db.prepare('SELECT title, severity, recommendation FROM seo_issues WHERE page_id = ?').all(page.id);
  const h2s = tryParse(page.h2_tags || '[]', []);
  const h3s = tryParse(page.h3_tags || '[]', []);

  const prompt = `You are an SEO content strategist. Analyze the following page data and recommend specific content refresh actions.

Page URL: ${page.url}
Page Title: ${page.page_title || 'Missing'}
H1: ${page.h1 || 'Missing'}
H2 Sections: ${h2s.slice(0, 10).join(' | ')}
H3 Sub-sections: ${h3s.slice(0, 8).join(' | ')}
Meta Description: ${page.meta_description || 'Missing'}
Word Count: ${page.word_count || 0}
Page Type: ${page.page_type || 'unknown'}
Search Intent: ${page.search_intent || 'unknown'}
Target Keyword: ${targetKeyword || 'Not specified'}
Open Graph: ${page.open_graph ? 'Present' : 'Missing'}
Schema Types: ${page.schema_types || 'None'}
Business Context: ${JSON.stringify(businessContext)}
Existing SEO Issues: ${issues.slice(0, 5).map(i => i.title).join(', ')}
${options.historicalData ? `Historical Context: ${JSON.stringify(options.historicalData)}` : 'Historical data: Not available — do not invent historical changes'}

Analyze and return a structured refresh plan. For every section/element, specify an action.
Do NOT invent historical changes if no historical data is provided.
Do NOT fabricate metrics.

Return JSON:
{
  "overallAssessment": "...",
  "contentFreshness": "fresh|stale|dated|unknown",
  "intentAlignment": "aligned|misaligned|partial|unknown",
  "refreshActions": [
    {
      "section": "Title Tag",
      "currentState": "current value or description",
      "action": "KEEP|UPDATE|EXPAND|REMOVE|REPLACE|ADD",
      "reason": "specific evidence-based reason",
      "priority": "critical|high|medium|low",
      "humanReviewRequired": false,
      "reviewReason": null
    }
  ],
  "missingTopics": ["topics to add based on intent and keywords"],
  "missingEntities": ["entities/concepts that should be covered"],
  "internalLinkOpportunities": ["suggestions for internal linking"],
  "disclaimer": "Analysis based on available crawl data only"
}`;

  const aiSettings = db.prepare("SELECT value FROM settings WHERE key = 'ai_enabled'").get();
  if (aiSettings?.value !== '1') {
    const defaultActions = [
      { section: 'Title Tag', currentState: page.page_title || 'Missing', action: page.page_title ? 'KEEP' : 'ADD', reason: 'Basic title inspection', priority: 'medium', humanReviewRequired: false },
      { section: 'H1', currentState: page.h1 || 'Missing', action: page.h1 ? 'KEEP' : 'ADD', reason: 'Basic H1 inspection', priority: 'medium', humanReviewRequired: false }
    ];
    return {
      status: 'ai_disabled',
      reason: 'Content Refresh analysis requires AI to be enabled. Configure an AI provider in Settings.',
      actions: defaultActions,
      refreshActions: defaultActions,
      pageData: {
        url: page.url, title: page.page_title, h1: page.h1,
        wordCount: page.word_count, intent: page.search_intent
      }
    };
  }

  const result = await callAI([
    { role: 'system', content: buildSystemPrompt() },
    { role: 'user', content: prompt }
  ], 'content_refresh', page.audit_id);

  if (!result.ok || !result.data) {
    const defaultActions = [
      { section: 'Title Tag', currentState: page.page_title || 'Missing', action: 'UPDATE', reason: 'Review title optimization', priority: 'medium', humanReviewRequired: false }
    ];
    return {
      status: 'ai_failed',
      reason: result.error || 'AI analysis failed',
      actions: defaultActions,
      refreshActions: defaultActions,
      pageData: { url: page.url }
    };
  }

  // Store result
  try {
    db.prepare(`INSERT OR REPLACE INTO content_refresh_cache
      (page_id, audit_id, analysis, created_at)
      VALUES (?, ?, ?, ?)`).run(
      page.id, page.audit_id, JSON.stringify(result.data), new Date().toISOString()
    );
  } catch {}

  // Flag high-risk actions for human review
  const highRiskActions = (result.data.refreshActions || []).filter(a =>
    ['REMOVE', 'REPLACE'].includes(a.action) && !a.humanReviewRequired
  );
  for (const action of highRiskActions) {
    action.humanReviewRequired = true;
    action.reviewReason = action.reviewReason || `${action.action} is a significant content change — verify impact before executing.`;
  }

  return {
    status: 'completed',
    url: page.url,
    analysis: result.data,
    actions: result.data.refreshActions || [],
    refreshActions: result.data.refreshActions || []
  };
}

function getContentRefreshCache(pageId) {
  const db = getDB();
  try {
    const cached = db.prepare('SELECT * FROM content_refresh_cache WHERE page_id = ? ORDER BY id DESC LIMIT 1').get(pageId);
    if (!cached) return null;
    return { ...cached, analysis: tryParse(cached.analysis, null) };
  } catch { return null; }
}

module.exports = { analyzeContentRefresh, getContentRefreshCache };
