/**
 * Search Intent Classification Service
 *
 * Classifies the search intent for each crawled page using signals from:
 * - URL patterns
 * - Page title
 * - H1 and headings
 * - Page type
 * - Word count / content signals
 * - Target keywords from business context
 *
 * Supported intents:
 *   informational, navigational, commercial, transactional, local, mixed, unknown
 *
 * Sources:
 *   RULE   - determined purely by deterministic rule signals
 *   AI     - determined by LLM (when AI is enabled and page is ambiguous)
 *   HYBRID - rule pre-classification confirmed/refined by AI
 *
 * IMPORTANT: Never invents intent. If signals conflict or are absent → Mixed/Unknown.
 */

'use strict';

const { getDB } = require('../database/init');
const { callAI, buildSystemPrompt, tryParse } = require('./aiService');

// ─── Signal Dictionaries ──────────────────────────────────────────────────────

const INFORMATIONAL_SIGNALS = [
  /\b(what|how|why|when|where|who|which|guide|tutorial|tips|learn|understand|explained|definition|meaning|examples?|faq|help|overview|introduction|beginner|basics|complete guide|step.by.step|everything you need)\b/i
];

const NAVIGATIONAL_SIGNALS = [
  /\b(login|sign.in|register|sign.up|my.account|dashboard|portal|home|about.us|contact.us|careers|team|partners|support|help.center)\b/i
];

const COMMERCIAL_SIGNALS = [
  /\b(best|top|vs\.?|versus|review|compare|comparison|alternatives?|pros?.and.cons?|worth.it|should.i.buy|recommendation|rated|2024|2025|2026)\b/i
];

const TRANSACTIONAL_SIGNALS = [
  /\b(buy|purchase|order|checkout|add.to.cart|shop|price|pricing|cost|discount|deal|offer|free.trial|get.started|download|subscribe|book|reserve|hire|quote)\b/i
];

const LOCAL_SIGNALS = [
  /\b(near.me|in\s+[A-Z][a-z]+|local|location|directions?|map|hours?|open.now|store|office|branch|city|state|county|district)\b/i,
  /\b(restaurant|plumber|electrician|dentist|doctor|lawyer|salon|gym|hotel|clinic)\b/i
];

// URL path patterns
const TRANSACTIONAL_URL = /\/(buy|shop|cart|checkout|order|pricing|subscribe|download|trial|purchase|booking)/i;
const COMMERCIAL_URL    = /\/(review|compare|vs|best|top|alternatives?|recommendation)/i;
const INFORMATIONAL_URL = /\/(blog|article|guide|tutorial|how-to|faq|news|learn|resources?|tips?)/i;
const NAVIGATIONAL_URL  = /\/(about|contact|team|login|register|dashboard|careers|support|help)/i;
const LOCAL_URL         = /\/(location|store|directions?|find-us|contact|map|branch)/i;

// ─── Rule-Based Classifier ────────────────────────────────────────────────────

function classifyIntentByRules(page, businessContext) {
  const url        = (page.url || '').toLowerCase();
  const title      = (page.page_title || '').toLowerCase();
  const h1         = (page.h1 || '').toLowerCase();
  const text       = `${title} ${h1}`.trim();
  const pageType   = (page.page_type || '').toLowerCase();
  const wordCount  = page.word_count || 0;
  const targetCity = (businessContext?.targetCity || '').toLowerCase();
  const targetKws  = (businessContext?.targetKeywords || '').toLowerCase();

  const scores = {
    informational: 0,
    navigational: 0,
    commercial: 0,
    transactional: 0,
    local: 0
  };

  // URL signals
  if (TRANSACTIONAL_URL.test(url)) scores.transactional += 3;
  if (COMMERCIAL_URL.test(url))    scores.commercial    += 3;
  if (INFORMATIONAL_URL.test(url)) scores.informational += 3;
  if (NAVIGATIONAL_URL.test(url))  scores.navigational  += 3;
  if (LOCAL_URL.test(url))         scores.local         += 2;

  // Text signals
  INFORMATIONAL_SIGNALS.forEach(r => { if (r.test(text)) scores.informational += 2; });
  NAVIGATIONAL_SIGNALS.forEach(r  => { if (r.test(text)) scores.navigational  += 2; });
  COMMERCIAL_SIGNALS.forEach(r    => { if (r.test(text)) scores.commercial    += 2; });
  TRANSACTIONAL_SIGNALS.forEach(r => { if (r.test(text)) scores.transactional += 2; });
  LOCAL_SIGNALS.forEach(r         => { if (r.test(text)) scores.local         += 2; });

  // Page type boost
  if (pageType === 'homepage')  scores.navigational  += 2;
  if (pageType === 'blog')      scores.informational += 3;
  if (pageType === 'product')   scores.transactional += 3;
  if (pageType === 'service')   scores.commercial    += 2;
  if (pageType === 'contact')   scores.navigational  += 3;
  if (pageType === 'landing')   scores.transactional += 2;

  // Local business context boost
  if (targetCity && (url.includes(targetCity) || text.includes(targetCity))) {
    scores.local += 2;
  }

  // Keyword context
  if (targetKws) {
    const kws = targetKws.split(/[,\n;]+/).map(k => k.trim()).filter(Boolean);
    for (const kw of kws.slice(0, 5)) {
      TRANSACTIONAL_SIGNALS.forEach(r => { if (r.test(kw)) scores.transactional += 1; });
      INFORMATIONAL_SIGNALS.forEach(r => { if (r.test(kw)) scores.informational += 1; });
      LOCAL_SIGNALS.forEach(r => { if (r.test(kw)) scores.local += 1; });
    }
  }

  // Content depth signal
  if (wordCount > 800) scores.informational += 1;
  if (wordCount < 100) scores.transactional += 1;

  // Find winner
  const maxScore = Math.max(...Object.values(scores));
  const topIntents = Object.entries(scores).filter(([, v]) => v >= maxScore * 0.7 && v > 0);

  if (maxScore === 0 || topIntents.length === 0) {
    return { intent: 'unknown', confidence: 0.3, signals: scores };
  }

  if (topIntents.length === 1) {
    const confidence = Math.min(0.95, 0.5 + (maxScore / 10) * 0.4);
    return { intent: topIntents[0][0], confidence: Math.round(confidence * 100) / 100, signals: scores };
  }

  // Multiple dominant intents
  if (topIntents.length >= 2) {
    return { intent: 'mixed', confidence: 0.5, signals: scores, topIntents: topIntents.map(t => t[0]) };
  }

  return { intent: 'unknown', confidence: 0.2, signals: scores };
}

// ─── AI-Assisted Classification (for uncertain/important pages) ────────────────

async function classifyIntentWithAI(page, businessContext) {
  const context = businessContext
    ? `Business: ${businessContext.businessName || 'unknown'}, Industry: ${businessContext.industry || 'unknown'}, Keywords: ${businessContext.targetKeywords || 'none provided'}`
    : 'No business context provided';

  const prompt = `Classify the search intent of this webpage. Use ONLY the signals provided. Do not invent data.

URL: ${page.url}
Page Title: ${page.page_title || 'Missing'}
H1: ${page.h1 || 'Missing'}
Page Type: ${page.page_type || 'unknown'}
Word Count: ${page.word_count || 0}
Business Context: ${context}

Return JSON:
{
  "intent": "informational|navigational|commercial|transactional|local|mixed|unknown",
  "confidence": 0.0-1.0,
  "reasoning": "brief 1-2 sentence explanation citing specific signals",
  "human_review_required": true|false,
  "review_reason": "if human_review_required is true, explain why"
}`;

  try {
    const result = await callAI([
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: prompt }
    ], 'intent_classification');

    if (result.ok && result.data && result.data.intent) {
      return {
        intent: result.data.intent,
        confidence: result.data.confidence || 0.7,
        source: 'AI',
        reasoning: result.data.reasoning || '',
        humanReviewRequired: result.data.human_review_required || false,
        reviewReason: result.data.review_reason || null
      };
    }
  } catch {}
  return null;
}

// ─── Main: Classify All Pages in an Audit ─────────────────────────────────────

async function classifyAuditPageIntents(auditId) {
  const db = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) return;

  const settings = db.prepare("SELECT key, value FROM settings WHERE key IN ('intent_engine', 'ai_enabled')").all();
  const settingsMap = Object.fromEntries(settings.map(r => [r.key, r.value]));
  const intentEngine = settingsMap.intent_engine || 'rule';
  const aiEnabled    = settingsMap.ai_enabled === '1';

  const businessContext = {
    businessName:    audit.business_name    || null,
    industry:        audit.industry         || null,
    targetKeywords:  audit.target_keywords  || null,
    targetCity:      audit.target_city      || null,
    targetCountry:   audit.target_country   || null
  };

  // Pages eligible for intent classification (crawled successfully)
  const pages = db.prepare(`SELECT id, url, page_title, h1, page_type, word_count
    FROM audit_pages WHERE audit_id = ? AND http_status = 200 LIMIT 200`)
    .all(auditId);

  let aiCallsUsed = 0;
  const MAX_AI_CALLS = 10; // Only call AI for ambiguous/important pages

  for (const page of pages) {
    let classification = classifyIntentByRules(page, businessContext);
    let source = 'RULE';

    // Use AI for uncertain/mixed pages (only if AI enabled and budget remains)
    if (aiEnabled && intentEngine !== 'rule' &&
        (classification.intent === 'unknown' || classification.intent === 'mixed' || classification.confidence < 0.6) &&
        aiCallsUsed < MAX_AI_CALLS) {
      const aiResult = await classifyIntentWithAI(page, businessContext);
      if (aiResult) {
        classification = aiResult;
        source = 'AI';
        aiCallsUsed++;
      }
    }

    // Store intent on page record (safe — these fields may not exist yet, PureJS DB handles gracefully)
    try {
      db.prepare(`UPDATE audit_pages SET
        search_intent = ?,
        intent_confidence = ?,
        intent_source = ?,
        intent_signals = ?,
        intent_review_required = ?
        WHERE id = ?`).run(
        classification.intent,
        Math.round((classification.confidence || 0.5) * 100),
        source,
        JSON.stringify(classification.signals || {}),
        (classification.humanReviewRequired || classification.intent === 'unknown' || classification.intent === 'mixed') ? 1 : 0,
        page.id
      );
    } catch {}
  }

  return { classified: pages.length, aiCallsUsed };
}

// ─── Single-Page Intent Classification API ────────────────────────────────────

function classifyPageIntent(pageId) {
  const db = getDB();
  const page = db.prepare('SELECT * FROM audit_pages WHERE id = ?').get(pageId);
  if (!page) return null;
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(page.audit_id);
  const bc = audit ? {
    businessName: audit.business_name, industry: audit.industry,
    targetKeywords: audit.target_keywords, targetCity: audit.target_city
  } : {};
  return classifyIntentByRules(page, bc);
}

module.exports = {
  classifyAuditPageIntents,
  classifyPageIntent,
  classifyIntentByRules
};
