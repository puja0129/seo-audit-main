/**
 * Content Routes — SEO Content Machine, Content Refresh, SERP, Keywords, Backlinks
 *
 * Mounts under /api/content
 *
 * All new features use existing auth, AI provider abstraction, and DB.
 * Existing routes (/api/audits, /api/ai, /api/report) are UNCHANGED.
 */

'use strict';

const express = require('express');
const router  = express.Router();
const { getDB }  = require('../database/init');
const { requireAuth } = require('../services/authService');

const { generateContentBrief, generateContentDraft, runSEOQualityCheck } = require('../services/contentMachineService');
const { analyzeContentRefresh, getContentRefreshCache }  = require('../services/contentRefreshService');
const { runKeywordResearch, mapKeywordsToPages, getKeywordSummary } = require('../services/keywordService');
const { runSERPAnalysis, getSERPSummary }  = require('../services/serpService');
const { runBacklinkAnalysis, analyzeBacklinkGap, getBacklinkSummary } = require('../services/backlinkApiService');
const { runPageSpeedAnalysis, getPageSpeedSummary } = require('../services/pageSpeedService');
const { runExternalLinkAnalysis, getExternalLinkSummary } = require('../services/externalLinkService');
const { classifyAuditPageIntents, classifyPageIntent } = require('../services/intentService');
const { runSEOChain } = require('../services/seoChainService');
const { listWorkflows, runWorkflow } = require('../services/promptLibraryService');

// ─── Helper ───────────────────────────────────────────────────────────────────

function checkAuditAccess(auditId, user) {
  if (!user) return { allowed: false, status: 401, error: 'Authentication required' };
  if (user.role === 'admin') return { allowed: true };
  const db = getDB();
  const audit = db.prepare('SELECT user_id FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { allowed: false, status: 404, error: 'Audit not found' };
  if (audit.user_id && audit.user_id !== user.id)
    return { allowed: false, status: 403, error: 'Access denied' };
  return { allowed: true };
}

// ═══════════════════════════════════════════════════════════════════════════════
// KEYWORD RESEARCH
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/content/keywords/gaps/:auditId/:competitorId — Keyword & Content Gaps
router.get('/keywords/gaps/:auditId/:competitorId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });
    const { getGaps } = require('../services/gapAnalysisService');
    const gaps = getGaps(req.params.auditId, req.params.competitorId);
    res.json(gaps);
  } catch (error) {
    console.error('Gap analysis error:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/content/cannibalization/:auditId — Keyword Cannibalization
router.get('/cannibalization/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });
    const { getCannibalization } = require('../services/gapAnalysisService');
    const cannibalization = getCannibalization(req.params.auditId);
    res.json({ cannibalization });
  } catch (error) {
    console.error('Cannibalization error:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/content/keywords/research/:auditId — Run keyword research
router.post('/keywords/research/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await runKeywordResearch(req.params.auditId);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/content/keywords/map/:auditId — Map keywords to pages
router.post('/keywords/map/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await mapKeywordsToPages(req.params.auditId);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/content/keywords/:auditId — Get keyword summary
router.get('/keywords/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });
    res.json({ success: true, ...getKeywordSummary(req.params.auditId) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// SERP ANALYSIS
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/content/serp/analyze/:auditId — Run SERP analysis
router.post('/serp/analyze/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await runSERPAnalysis(req.params.auditId);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/content/serp/:auditId — Get SERP data
router.get('/serp/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });
    res.json({ success: true, ...getSERPSummary(req.params.auditId) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// BACKLINKS
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/content/backlinks/analyze/:auditId — Run backlink analysis
router.post('/backlinks/analyze/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await runBacklinkAnalysis(req.params.auditId);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/content/backlinks/gap/:auditId — Competitor backlink gap
router.post('/backlinks/gap/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { competitorDomains } = req.body;
    const result = await analyzeBacklinkGap(req.params.auditId, competitorDomains || []);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/content/backlinks/:auditId — Get backlink summary
router.get('/backlinks/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });
    res.json({ success: true, ...getBacklinkSummary(req.params.auditId) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// PAGESPEED / CORE WEB VITALS
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/content/pagespeed/analyze/:auditId — Run PageSpeed analysis
router.post('/pagespeed/analyze/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await runPageSpeedAnalysis(req.params.auditId);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/content/pagespeed/:auditId — Get PageSpeed summary
router.get('/pagespeed/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });
    res.json({ success: true, ...getPageSpeedSummary(req.params.auditId) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// EXTERNAL LINKS
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/content/external-links/check/:auditId — Run external link check
router.post('/external-links/check/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await runExternalLinkAnalysis(req.params.auditId);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/content/external-links/:auditId — Get external link summary
router.get('/external-links/:auditId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });
    res.json({ success: true, ...getExternalLinkSummary(req.params.auditId) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// SEARCH INTENT
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/content/intent/classify/:auditId — Classify all pages in an audit
router.post('/intent/classify/:auditId', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await classifyAuditPageIntents(req.params.auditId);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/content/intent/page/:pageId — Get intent for single page
router.get('/intent/page/:pageId', requireAuth, (req, res) => {
  try {
    const result = classifyPageIntent(req.params.pageId);
    res.json({ success: true, classification: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// CONTENT REFRESH
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/content/refresh — Analyze page for content refresh
router.post('/refresh', requireAuth, async (req, res) => {
  try {
    const { pageId, targetKeyword, historicalData } = req.body;
    if (!pageId) return res.status(400).json({ error: 'pageId is required' });

    // Verify access
    const db = getDB();
    const page = db.prepare('SELECT audit_id FROM audit_pages WHERE id = ?').get(pageId);
    if (!page) return res.status(404).json({ error: 'Page not found' });
    const access = checkAuditAccess(page.audit_id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await analyzeContentRefresh(pageId, { targetKeyword, historicalData });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/content/refresh/:pageId — Get cached refresh analysis
router.get('/refresh/:pageId', requireAuth, (req, res) => {
  try {
    const cached = getContentRefreshCache(req.params.pageId);
    if (!cached) return res.json({ success: true, available: false, reason: 'No content refresh analysis found for this page' });
    res.json({ success: true, available: true, ...cached });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// CONTENT MACHINE
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/content/machine/brief — Generate content brief
router.post('/machine/brief', requireAuth, async (req, res) => {
  try {
    const { primaryKeyword, secondaryKeywords, intent, auditId, targetAudience, competitors } = req.body;
    if (!primaryKeyword) return res.status(400).json({ error: 'primaryKeyword is required' });

    let businessContext = {};
    if (auditId) {
      const access = checkAuditAccess(auditId, req.user);
      if (!access.allowed) return res.status(access.status).json({ error: access.error });
      const db = getDB();
      const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
      if (audit) businessContext = {
        industry: audit.industry, brandVoice: audit.brand_voice,
        targetAudience: audit.target_audience, productsServices: audit.products_services,
        businessGoals: audit.business_goals, seoConstraints: audit.seo_constraints
      };
    }

    const result = await generateContentBrief({
      primaryKeyword, secondaryKeywords: secondaryKeywords || [], intent,
      businessContext: { ...businessContext, targetAudience: targetAudience || businessContext.targetAudience },
      competitors: competitors || [], auditId
    });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/content/machine/draft — Generate full content draft
router.post('/machine/draft', requireAuth, async (req, res) => {
  try {
    const { brief, auditId } = req.body;
    if (!brief) return res.status(400).json({ error: 'Content brief is required' });

    let businessContext = {};
    if (auditId) {
      const access = checkAuditAccess(auditId, req.user);
      if (!access.allowed) return res.status(access.status).json({ error: access.error });
      const db = getDB();
      const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
      if (audit) businessContext = { brandVoice: audit.brand_voice, seoConstraints: audit.seo_constraints };
    }

    const result = await generateContentDraft(brief, businessContext, auditId);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/content/machine/quality-check — SEO quality check on content
router.post('/machine/quality-check', requireAuth, async (req, res) => {
  try {
    const { content, keyword, auditId } = req.body;
    if (!content || !keyword) return res.status(400).json({ error: 'content and keyword are required' });

    const result = await runSEOQualityCheck(content, keyword, auditId);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// THE SEO CHAIN (§19)
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/content/chain/run — Execute 13-step SEO chain
router.post('/chain/run', requireAuth, async (req, res) => {
  try {
    const { keyword, targetUrl, auditId, competitors, includeDraft } = req.body;
    if (!keyword) return res.status(400).json({ error: 'Keyword is required' });

    if (auditId) {
      const access = checkAuditAccess(auditId, req.user);
      if (!access.allowed) return res.status(access.status).json({ error: access.error });
    }

    const result = await runSEOChain({ keyword, targetUrl, auditId, competitors: competitors || [], includeDraft });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT LIBRARY & WORKFLOW SELECTOR (§29)
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/content/workflows — List all 12 available workflows
router.get('/workflows', requireAuth, (req, res) => {
  try {
    res.json({ success: true, workflows: listWorkflows() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/content/workflows/run/:auditId — Run selected workflow for an audit
router.post('/workflows/run/:auditId', requireAuth, async (req, res) => {
  try {
    const { workflowId, options } = req.body;
    if (!workflowId) return res.status(400).json({ error: 'workflowId is required' });

    const access = checkAuditAccess(req.params.auditId, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await runWorkflow(workflowId, req.params.auditId, options || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
