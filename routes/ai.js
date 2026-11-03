const express = require('express');
const router = express.Router();
const { getDB } = require('../database/init');
const { runAIAnalysis } = require('../services/aiAnalyzer');
const { handleChatMessage, getChatHistory } = require('../services/aiChatService');
const { callAI, getAISettings, extractPageEvidence, buildSystemPrompt, tryParse } = require('../services/aiService');
const { requireAuth } = require('../services/authService');

// Helper: Check audit ownership
function checkAuditAccess(auditId, user) {
  if (!user) return { allowed: false, status: 401, error: 'Authentication required' };
  if (user.role === 'admin') return { allowed: true };
  const db = getDB();
  const audit = db.prepare('SELECT user_id FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { allowed: false, status: 404, error: 'Audit not found' };
  if (audit.user_id && audit.user_id !== user.id) {
    return { allowed: false, status: 403, error: 'Access denied: You do not have permission to access this audit.' };
  }
  return { allowed: true };
}

function checkPageAccess(pageId, user) {
  if (!user) return { allowed: false, status: 401, error: 'Authentication required' };
  if (user.role === 'admin') return { allowed: true };
  const db = getDB();
  const page = db.prepare('SELECT audit_id FROM audit_pages WHERE id = ?').get(pageId);
  if (!page) return { allowed: false, status: 404, error: 'Page not found' };
  return checkAuditAccess(page.audit_id, user);
}

// POST /api/ai/analyze/:auditId - Run full AI analysis
router.post('/analyze/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await runAIAnalysis(req.params.auditId);
    res.json({ success: true, message: 'AI Analysis complete', result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/ai/insights/:auditId - Get all AI insights for audit
router.get('/insights/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const db = getDB();
    const insights = db.prepare('SELECT * FROM ai_insights WHERE audit_id = ? ORDER BY id ASC').all(req.params.auditId);
    
    const parsed = insights.map(i => ({
      ...i,
      detail: tryParse(i.detail, {}),
      evidence: tryParse(i.evidence, [])
    }));

    res.json({ success: true, insights: parsed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/chat - Chat message endpoint
router.post('/chat', requireAuth, async (req, res) => {
  try {
    const { auditId, message } = req.body;
    if (!auditId || !message) {
      return res.status(400).json({ error: 'auditId and message are required' });
    }
    const access = checkAuditAccess(auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const response = await handleChatMessage(auditId, message);
    res.json({ success: true, response });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/ai/chat/:auditId - Get chat history
router.get('/chat/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const history = getChatHistory(req.params.auditId);
    res.json({ success: true, history });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/generate/title - Generate better titles for a page
router.post('/generate/title', requireAuth, async (req, res) => {
  try {
    const { pageId } = req.body;
    const access = checkPageAccess(pageId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });
    const page = extractPageEvidence(pageId);
    if (!page) return res.status(404).json({ error: 'Page not found' });

    const prompt = `Current Page Title: "${page.title || 'Missing'}"
URL: ${page.url}
Page Type: ${page.pageType}
H1: ${page.h1 || 'Missing'}
Content Summary: ${page.wordCount} words

Generate 3 high-CTR, SEO-optimized title tag variations (50-60 chars). Explain why option 1 is best.
Format JSON:
{
  "current": "${page.title || ''}",
  "options": [
    { "title": "Option 1 text", "rationale": "Why this works" },
    { "title": "Option 2 text", "rationale": "Why this works" },
    { "title": "Option 3 text", "rationale": "Why this works" }
  ]
}`;

    const aiResult = await callAI([
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: prompt }
    ], 'title_generator');

    if (aiResult.ok && aiResult.data && aiResult.data.options) {
      return res.json({ success: true, ...aiResult.data });
    }

    // Fallback options
    const base = page.h1 || page.title || 'Quality Services';
    res.json({
      success: true,
      current: page.title || '',
      options: [
        { title: `${base} | Official Guide & Services`, rationale: 'Clear, concise, includes core brand and service intent' },
        { title: `Professional ${base} - Reliable Solutions`, rationale: 'Commercial framing with strong trust and quality signals' },
        { title: `Top-Rated ${base} | Expert Team`, rationale: 'Authority-driven title to improve organic CTR' }
      ]
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/generate/h1 - Generate H1 heading options for a page
router.post('/generate/h1', requireAuth, async (req, res) => {
  try {
    const { pageId, targetKeyword } = req.body;
    const access = checkPageAccess(pageId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });
    const db = getDB();
    const page = extractPageEvidence(pageId);
    if (!page) return res.status(404).json({ error: 'Page not found' });

    // Load business context from audit
    const auditPage = db.prepare('SELECT audit_id FROM audit_pages WHERE id = ?').get(pageId);
    let businessContext = {};
    if (auditPage) {
      const audit = db.prepare('SELECT business_name, industry, brand_voice, target_keywords, target_audience FROM audits WHERE id = ?').get(auditPage.audit_id);
      if (audit) businessContext = audit;
    }

    const prompt = `Generate 3 optimized H1 heading options for this page.

Current H1: "${page.h1 || 'Missing'}"
Page Title: "${page.title || 'Missing'}"
URL: ${page.url}
Page Type: ${page.pageType}
Meta Description: "${page.meta || 'Missing'}"
Word Count: ${page.wordCount}
Search Intent: ${page.issues?.find(i => i.code === 'SEARCH_INTENT')?.recommendation || 'unknown'}
Target Keyword: ${targetKeyword || businessContext.target_keywords || 'not specified'}
Business Name: ${businessContext.business_name || 'not specified'}
Industry: ${businessContext.industry || 'not specified'}
Brand Voice: ${businessContext.brand_voice || 'not specified'}
Target Audience: ${businessContext.target_audience || 'not specified'}

Rules:
- H1 must clearly match the page's search intent
- H1 must be unique per page (do not duplicate the title)
- If brand voice is specified, respect it
- If changing H1 could affect search intent, warn the user

Return JSON:
{
  "current": "${(page.h1 || '').replace(/"/g, "'")}",
  "options": [
    {
      "h1": "Option 1 text",
      "rationale": "Why this H1 works for this page",
      "intentAlignment": "aligned|partial|warning",
      "intentNote": "How this H1 aligns with or changes the search intent"
    },
    {
      "h1": "Option 2 text",
      "rationale": "...",
      "intentAlignment": "aligned",
      "intentNote": "..."
    },
    {
      "h1": "Option 3 text",
      "rationale": "...",
      "intentAlignment": "aligned",
      "intentNote": "..."
    }
  ],
  "recommended": 0,
  "recommendedReason": "Why option 1 is the best choice",
  "warnings": [],
  "humanReviewRequired": false,
  "reviewReason": null
}`;

    const aiResult = await callAI([
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: prompt }
    ], 'h1_generator');

    if (aiResult.ok && aiResult.data && aiResult.data.options) {
      return res.json({ success: true, ...aiResult.data });
    }

    // Deterministic fallback
    const base = page.title || page.h1 || 'Our Services';
    const kw   = targetKeyword || businessContext.target_keywords?.split(',')[0]?.trim() || '';
    res.json({
      success: true,
      current: page.h1 || '',
      options: [
        { h1: kw ? `${base} — ${kw}` : base, rationale: 'Incorporates primary keyword directly', intentAlignment: 'aligned', intentNote: 'Matches page purpose directly' },
        { h1: `The Complete Guide to ${base}`, rationale: 'Informational framing for broader reach', intentAlignment: 'partial', intentNote: 'Works best for informational intent pages' },
        { h1: `Professional ${base} You Can Trust`, rationale: 'Commercial/trust framing', intentAlignment: 'partial', intentNote: 'Works best for commercial investigation or service pages' }
      ],
      recommended: 0,
      recommendedReason: 'Directly incorporates the target keyword and matches page intent.',
      warnings: [],
      humanReviewRequired: false
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/generate/meta - Generate meta description
router.post('/generate/meta', requireAuth, async (req, res) => {
  try {
    const { pageId } = req.body;
    const access = checkPageAccess(pageId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });
    const page = extractPageEvidence(pageId);
    if (!page) return res.status(404).json({ error: 'Page not found' });

    const prompt = `Page Title: "${page.title || ''}"
URL: ${page.url}
H1: ${page.h1 || ''}
Word Count: ${page.wordCount}

Generate a natural, human-readable, non-spammy Meta Description (150-160 characters) aligned with search intent.
Format JSON:
{
  "meta_description": "150-160 char text here with clear CTA",
  "char_count": 155,
  "rationale": "Explanation"
}`;

    const aiResult = await callAI([
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: prompt }
    ], 'meta_generator');

    if (aiResult.ok && aiResult.data && aiResult.data.meta_description) {
      return res.json({ success: true, ...aiResult.data });
    }

    const topic = page.h1 || page.title || 'our offerings';
    const fallbackDesc = `Discover expert ${topic.toLowerCase()}. We deliver comprehensive solutions tailored to your needs. Contact our team today for a consultation.`;
    res.json({
      success: true,
      meta_description: fallbackDesc,
      char_count: fallbackDesc.length,
      rationale: 'Balanced, intent-matched meta description with a clear call-to-action.'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ai/insights/:id/status - Update insight status (accepted, rejected, edited, completed)
router.post('/insights/:id/status', requireAuth, (req, res) => {
  try {
    const db = getDB();
    if (req.user.role !== 'admin') {
      const insight = db.prepare('SELECT audit_id FROM ai_insights WHERE id = ?').get(req.params.id);
      if (insight) {
        const access = checkAuditAccess(insight.audit_id, req.user);
        if (!access.allowed) return res.status(access.status).json({ error: access.error });
      }
    }
    const { status, edited_content } = req.body;
    db.prepare('UPDATE ai_insights SET status = ?, edited_content = ? WHERE id = ?')
      .run(status, edited_content || null, req.params.id);
    res.json({ success: true, message: `Insight status updated to ${status}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/ai/usage - Usage statistics (Protected)
router.get('/usage', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const isAdmin = req.user && req.user.role === 'admin';
    let statsQuery, recentQuery;
    let params = [];
    if (isAdmin) {
      statsQuery = `SELECT COUNT(*) as total_requests, SUM(total_tokens) as total_tokens, SUM(estimated_cost_usd) as total_cost FROM ai_usage`;
      recentQuery = `SELECT * FROM ai_usage ORDER BY created_at DESC LIMIT 20`;
    } else {
      statsQuery = `SELECT COUNT(*) as total_requests, SUM(u.total_tokens) as total_tokens, SUM(u.estimated_cost_usd) as total_cost FROM ai_usage u JOIN audits a ON u.audit_id = a.id WHERE a.user_id = ?`;
      recentQuery = `SELECT u.* FROM ai_usage u JOIN audits a ON u.audit_id = a.id WHERE a.user_id = ? ORDER BY u.created_at DESC LIMIT 20`;
      params = [req.user.id];
    }
    const stats = db.prepare(statsQuery).get(...params);
    const recent = db.prepare(recentQuery).all(...params);
    res.json({ success: true, stats: stats || { total_requests: 0, total_tokens: 0, total_cost: 0 }, recent: recent || [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
