/**
 * SEO Content Machine Service
 *
 * Generates full SEO content briefs and drafts using AI.
 * All content returned as DRAFT for human review — never auto-published.
 *
 * Uses the existing AI provider abstraction (callAI).
 * Uses business context to preserve brand voice.
 * Flags factual claims for human verification.
 */

'use strict';

const { getDB }   = require('../database/init');
const { callAI, buildSystemPrompt, tryParse } = require('./aiService');

// ─── Content Brief Generator ──────────────────────────────────────────────────

async function generateContentBrief(options) {
  const {
    primaryKeyword, secondaryKeywords = [], intent, businessContext = {},
    targetAudience, competitors = [], auditId = null
  } = options;

  if (!primaryKeyword) return { status: 'error', reason: 'Primary keyword is required' };

  const db = getDB();
  const aiSettings = db.prepare("SELECT value FROM settings WHERE key = 'ai_enabled'").get();
  if (aiSettings?.value !== '1') {
    return { status: 'ai_disabled', reason: 'Content Machine requires AI to be enabled. Configure an AI provider in Settings.' };
  }

  const prompt = `Create a comprehensive SEO content brief. 

Primary Keyword: ${primaryKeyword}
Secondary Keywords: ${secondaryKeywords.join(', ') || 'None'}
Search Intent: ${intent || 'unknown - classify from keyword'}
Target Audience: ${targetAudience || businessContext.targetAudience || 'Not specified'}
Industry: ${businessContext.industry || 'Not specified'}
Brand Voice: ${businessContext.brandVoice || 'Not specified'}
Business Goals: ${businessContext.businessGoals || 'Not specified'}
Competitor domains to differentiate from: ${competitors.join(', ') || 'None'}
SEO Constraints: ${businessContext.seoConstraints || 'None'}

Generate a full content brief. Mark any factual claims as REQUIRES_VERIFICATION.
Do NOT stuff keywords. Brand voice must be preserved if specified.
This is a DRAFT for human review — do not treat it as final.

Return JSON:
{
  "brief": {
    "title": "recommended title tag (50-60 chars)",
    "metaTitle": "SEO meta title",
    "metaDescription": "compelling meta description (150-160 chars)",
    "h1": "primary H1",
    "intent": "classified intent",
    "wordCountTarget": 0,
    "outline": [
      { "level": "H2", "text": "...", "purpose": "...", "keywords": [] },
      { "level": "H3", "text": "...", "purpose": "..." }
    ],
    "questions": ["questions the content should answer"],
    "entities": ["key entities to mention for topical authority"],
    "internalLinkOpportunities": ["suggest relevant internal page topics to link"],
    "externalSourceRecommendations": ["types of authoritative sources to cite"],
    "faqItems": [{ "question": "...", "answer": "..." }],
    "schemaRecommendation": "recommended schema type and why",
    "serpFeatureTargets": ["featured_snippet", "people_also_ask"],
    "contentGuidelines": "brand voice and tone instructions",
    "qualityChecklist": ["things to verify before publishing"],
    "flaggedClaims": ["any claims that require factual verification before publishing"],
    "disclaimer": "This is an AI-generated DRAFT. All factual claims must be verified by a human before publishing."
  }
}`;

  const result = await callAI([
    { role: 'system', content: buildSystemPrompt() },
    { role: 'user', content: prompt }
  ], 'content_brief', auditId);

  if (!result.ok || !result.data?.brief) {
    return { status: 'ai_failed', reason: result.error || 'AI content brief generation failed' };
  }

  return { status: 'completed', brief: result.data.brief };
}

// ─── Full Content Draft Generator ─────────────────────────────────────────────

async function generateContentDraft(brief, businessContext = {}, auditId = null) {
  if (!brief || !brief.h1) return { status: 'error', reason: 'Content brief with H1 is required' };

  const db = getDB();
  const aiSettings = db.prepare("SELECT value FROM settings WHERE key = 'ai_enabled'").get();
  if (aiSettings?.value !== '1') {
    return { status: 'ai_disabled', reason: 'Content draft generation requires AI to be enabled.' };
  }

  const prompt = `Write a complete SEO content draft based on this brief. 

H1: ${brief.h1}
Meta Description: ${brief.metaDescription}
Target Keyword: ${brief.primaryKeyword || 'see outline'}
Word Count Target: ${brief.wordCountTarget || 800}
Brand Voice: ${businessContext.brandVoice || brief.contentGuidelines || 'professional and helpful'}
Outline: ${JSON.stringify(brief.outline || [])}
Questions to Answer: ${(brief.questions || []).join(', ')}
Entities to Include: ${(brief.entities || []).join(', ')}
FAQ items: ${JSON.stringify(brief.faqItems || [])}

RULES:
- Do NOT keyword stuff
- Mark any factual claim with [REQUIRES_VERIFICATION] if it needs confirmation
- Preserve the brand voice exactly
- Do NOT auto-publish — this is a draft
- Include recommended internal link placements as [INTERNAL_LINK: topic]
- Write real, useful content — no filler

Return JSON:
{
  "draft": {
    "title": "...",
    "metaDescription": "...",
    "h1": "...",
    "sections": [
      {
        "heading": "H2 text",
        "level": "H2",
        "content": "full paragraph content",
        "internalLinkSuggestion": null
      }
    ],
    "faq": [{ "question": "...", "answer": "..." }],
    "conclusion": "closing paragraph",
    "wordCount": 0,
    "seoQualityCheck": {
      "keywordDensity": "estimate",
      "readabilityLevel": "estimate",
      "intentAlignment": "aligned|partial|misaligned",
      "missingElements": []
    },
    "humanReviewRequired": true,
    "reviewNotes": ["specific things the human editor should verify"],
    "flaggedClaims": ["[REQUIRES_VERIFICATION] items found in content"]
  }
}`;

  const result = await callAI([
    { role: 'system', content: buildSystemPrompt() },
    { role: 'user', content: prompt }
  ], 'content_draft', auditId);

  if (!result.ok || !result.data?.draft) {
    return { status: 'ai_failed', reason: result.error || 'AI content draft generation failed' };
  }

  // Always flag as human review required
  result.data.draft.humanReviewRequired = true;

  return { status: 'completed', draft: result.data.draft };
}

// ─── SEO Quality Check ─────────────────────────────────────────────────────────

function evaluateContentDeterministic(content, keyword) {
  const words = (content || '').trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const kwLower = (keyword || '').toLowerCase();
  const contentLower = (content || '').toLowerCase();
  const escapedKw = kwLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const kwOccurrences = escapedKw ? (contentLower.match(new RegExp(escapedKw, 'g')) || []).length : 0;
  const kwDensity = wordCount > 0 ? (kwOccurrences / wordCount) * 100 : 0;

  const checks = [
    {
      name: 'Keyword Presence',
      status: kwOccurrences > 0 ? 'pass' : 'fail',
      note: kwOccurrences > 0 ? `Target keyword occurs ${kwOccurrences} time(s).` : 'Target keyword is missing.'
    },
    {
      name: 'Content Depth',
      status: wordCount >= 300 ? 'pass' : (wordCount >= 50 ? 'warning' : 'fail'),
      note: `Content contains ${wordCount} words.`
    },
    {
      name: 'Keyword Density',
      status: kwDensity <= 3.5 ? 'pass' : 'warning',
      note: `Keyword density is ${kwDensity.toFixed(1)}% (recommended < 3.5%).`
    },
    {
      name: 'Human Review',
      status: 'warning',
      note: 'Editorial review and fact-checking required before publishing.'
    }
  ];

  const passCount = checks.filter(c => c.status === 'pass').length;
  const score = Math.round((passCount / checks.length) * 100);

  return {
    status: 'completed',
    score,
    qualityCheck: {
      score,
      passed: score >= 50,
      checks,
      criticalIssues: kwOccurrences === 0 ? ['Target keyword not found in text'] : [],
      recommendations: ['Ensure factual claims are human-verified.'],
      readyToPublish: false,
      humanReviewRequired: true,
      reviewNotes: ['All generated or draft content requires editorial human sign-off.']
    }
  };
}

async function runSEOQualityCheck(content, keyword, auditId = null) {
  const db = getDB();
  const aiSettings = db.prepare("SELECT value FROM settings WHERE key = 'ai_enabled'").get();
  if (aiSettings?.value !== '1') {
    return evaluateContentDeterministic(content, keyword);
  }

  const prompt = `Perform a final SEO quality check on this content draft.

Target Keyword: ${keyword}
Content (first 2000 chars): ${content.substring(0, 2000)}

Check for:
1. Keyword placement (title, H1, first paragraph, throughout)
2. Keyword density (should be natural, not stuffed)  
3. Heading hierarchy correctness
4. Missing schema recommendations
5. Internal linking opportunities
6. Missing entities or topics
7. Readability (is content useful and clear?)
8. Intent alignment
9. Any YMYL (health/legal/financial) claims needing expert review

Return JSON:
{
  "score": 0-100,
  "passed": true|false,
  "checks": [
    { "name": "...", "status": "pass|fail|warning", "note": "..." }
  ],
  "criticalIssues": [],
  "recommendations": [],
  "readyToPublish": false,
  "humanReviewRequired": true,
  "reviewNotes": ["always require human review before publishing"]
}`;

  const result = await callAI([
    { role: 'system', content: buildSystemPrompt() },
    { role: 'user', content: prompt }
  ], 'seo_quality_check', auditId);

  if (!result.ok || !result.data) {
    return evaluateContentDeterministic(content, keyword);
  }

  const score = result.data.score !== undefined ? result.data.score : 80;
  result.data.humanReviewRequired = true;
  return { status: 'completed', score, qualityCheck: result.data };
}

module.exports = { generateContentBrief, generateContentDraft, runSEOQualityCheck };
