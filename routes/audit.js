const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const uuidv4 = () => crypto.randomUUID();
const { URL } = require('url');
const { getDB } = require('../database/init');
const { runCrawl, isBlockedUrl, cancelCrawl } = require('../services/crawler');
const { runAIAnalysis } = require('../services/aiAnalyzer');
const { buildNormalizedAudit } = require('../services/auditModel');
const { compareAudits } = require('../services/historyService');
const { compareWithCompetitor } = require('../services/competitorService');
const { getAuditChecks, runDetailedCheckEngine } = require('../services/detailedCheckEngine');
const { generateLlmsTxt, validateLlmsTxt } = require('../services/llmsTxtService');
const { findInternalLinkOpportunities } = require('../services/keywordService');
const {
  requireAuth,
  validateDeviceForAudit,
  claimAuditSlot,
  releaseAuditLock,
  lockUserAudit
} = require('../services/authService');

const DEVICE_COOKIE_NAME = 'seo_device_token';

// Helper: Verify audit ownership (admin can view all, users can only view their own)
function checkAuditAccess(auditId, user) {
  if (!user) return { allowed: false, status: 401, error: 'Authentication required. Please sign in.' };
  if (user.role === 'admin') return { allowed: true };
  const db = getDB();
  const audit = db.prepare('SELECT user_id FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { allowed: false, status: 404, error: 'Audit not found' };
  if (audit.user_id && audit.user_id !== user.id) {
    try {
      const { logSecurityEvent } = require('../services/securityLogger');
      logSecurityEvent({
        event: 'TENANT_VIOLATION_BLOCKED',
        userId: user.id,
        details: { targetAuditId: auditId, resource: 'audit' },
        severity: 'HIGH'
      });
    } catch {}
    return { allowed: false, status: 403, error: 'Access denied: You do not have permission to access this audit.' };
  }
  return { allowed: true };
}

/**
 * Universal cascade delete for an audit:
 * - Removes child records from all 15 DB tables
 * - Removes generated PDF & Excel files from disk
 * - Restores user quota & status if limited
 */
function deleteAuditCascade(auditId, currentUserId = null, userRole = 'user') {
  const db = getDB();
  const audit = db.prepare('SELECT id, user_id FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { success: false, status: 404, error: 'Audit not found' };

  // Enforce ownership: only the owner or an admin can delete
  if (audit.user_id && userRole !== 'admin' && currentUserId && audit.user_id !== currentUserId) {
    return { success: false, status: 403, error: 'Forbidden: You do not have permission to delete this audit' };
  }

  // 1. Clean up physical report files from disk
  try {
    const reports = db.prepare('SELECT file_path FROM audit_reports WHERE audit_id = ?').all(auditId);
    for (const r of (reports || [])) {
      if (r.file_path && fs.existsSync(r.file_path)) {
        try { fs.unlinkSync(r.file_path); } catch (e) {}
      }
    }
  } catch (fe) {
    console.warn('Report file cleanup warning:', fe.message);
  }

  // 2. Cascade delete all child database tables
  db.prepare('DELETE FROM audits WHERE id = ?').run(auditId);
  db.prepare('DELETE FROM audit_pages WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM seo_issues WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM ai_insights WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM ai_page_analysis WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM sitemap_results WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM robots_results WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM performance_results WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM audit_reports WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM page_links WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM page_images WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM page_schema WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM ai_chat_messages WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM backlinks WHERE audit_id = ?').run(auditId);
  db.prepare('DELETE FROM ai_usage WHERE audit_id = ?').run(auditId);

  // 3. Quota restoration: Decrement audit_used and unlock user if under limit
  if (audit.user_id) {
    try {
      const owner = db.prepare('SELECT id, audit_used, audit_limit, role FROM users WHERE id = ?').get(audit.user_id);
      if (owner) {
        const currentUsed = parseInt(owner.audit_used || 0, 10);
        const newUsed = Math.max(0, currentUsed - 1);
        const limit = parseInt(owner.audit_limit || 1, 10);
        const newStatus = (owner.role === 'admin' || newUsed < limit) ? 'available' : 'locked';
        db.prepare('UPDATE users SET audit_used = ?, audit_status = ? WHERE id = ?').run(newUsed, newStatus, owner.id);
      }
    } catch (ue) {
      console.warn('User quota restoration warning:', ue.message);
    }
  }

  return { success: true, message: 'Audit permanently deleted and workspace quota updated' };
}

// GET /api/audits - List all audits (Protected: regular users see own audits, admin sees all)
router.get('/', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const isAdmin = req.user && req.user.role === 'admin';
    const query = isAdmin
      ? `SELECT 
        id, url, domain, business_name, target_country, target_city,
        status, pages_discovered, pages_analyzed, issues_found,
        overall_score, technical_score, onpage_score, content_score,
        indexability_score, error_message, created_at, finished_at
        FROM audits ORDER BY created_at DESC LIMIT 50`
      : `SELECT 
        id, url, domain, business_name, target_country, target_city,
        status, pages_discovered, pages_analyzed, issues_found,
        overall_score, technical_score, onpage_score, content_score,
        indexability_score, error_message, created_at, finished_at
        FROM audits WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`;
    const audits = isAdmin ? db.prepare(query).all() : db.prepare(query).all(req.user.id);
    res.json({ success: true, audits });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/audits - Create and trigger new audit
// PROTECTED: Requires auth + device validation + one-time usage enforcement
router.post('/', requireAuth, async (req, res) => {
  const userId = req.user.id;

  try {
    const { url, business_name, target_country, target_city, target_keywords,
      industry, target_audience, products_services, competitors,
      brand_positioning, brand_voice, business_goals, seo_constraints,
      max_pages, max_depth, audit_mode } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    // ─── Step 1: URL validation & SSRF check ─────────────────────────────────
    let parsedUrl;
    try {
      parsedUrl = new URL(url.startsWith('http') ? url : `https://${url}`);
    } catch {
      return res.status(400).json({ error: 'Invalid URL format' });
    }

    const allowLocal = (process.env.ALLOW_LOCAL_CRAWL === '1' || process.env.ALLOW_LOCAL_CRAWL === 'true' || (req.user && req.user.role === 'admin'));

    if (audit_mode === 'local' && !allowLocal) {
      return res.status(403).json({
        error: 'Local audit mode is restricted to administrators or requires ALLOW_LOCAL_CRAWL=true.'
      });
    }

    const isPrivate = isBlockedUrl(parsedUrl.href, false);

    if (isPrivate && audit_mode !== 'local') {
      return res.status(400).json({
        error: 'Blocked URL: Scanning internal or private network addresses (192.168.x.x, 10.x.x.x, 127.0.0.1, localhost) is prohibited.'
      });
    }

    // ─── Step 2: Account status check ─────────────────────────────────────────
    if (req.user.accountStatus === 'disabled') {
      return res.status(403).json({
        success: false,
        accountDisabled: true,
        error: 'Your account has been disabled. Please contact support.'
      });
    }

    const isAdmin = req.user && req.user.role === 'admin';

    // ─── Step 3: Device authorization check ───────────────────────────────────
    const incomingDeviceToken = req.cookies?.[DEVICE_COOKIE_NAME] || req.headers?.['x-device-token'] || null;
    const deviceValid = isAdmin || validateDeviceForAudit(userId, incomingDeviceToken);

    if (!deviceValid) {
      return res.status(403).json({
        success: false,
        deviceBlocked: true,
        error: 'Device not authorized. This account is already linked to another device. For security reasons, the SEO Audit Tool cannot be accessed from this device.'
      });
    }

    // ─── Step 4: Audit usage check + atomic claim ──────────────────────────────
    const claim = claimAuditSlot(userId);

    if (!claim.success) {
      if (claim.reason === 'inProgress') {
        return res.status(429).json({
          success: false,
          auditLocked: true,
          error: 'An audit is already in progress for this account. Please wait.'
        });
      }
      if (claim.reason === 'alreadyUsed') {
        return res.status(403).json({
          success: false,
          auditLocked: true,
          error: 'Your SEO audit has already been used. This account includes one SEO audit. Your audit was already completed and this account is now locked for further audits.'
        });
      }
      if (claim.reason === 'disabled') {
        return res.status(403).json({
          success: false,
          accountDisabled: true,
          error: 'Your account has been disabled.'
        });
      }
      return res.status(403).json({
        success: false,
        auditLocked: true,
        error: 'Unable to start audit. Please contact support.'
      });
    }

    // ─── Step 5: Create and launch audit ──────────────────────────────────────
    const mode = (audit_mode === 'local' && allowLocal) ? 'local' : 'live';
    const auditId = uuidv4();
    const db = getDB();
    const now = new Date().toISOString();

    db.prepare(`INSERT INTO audits 
      (id, url, domain, business_name, target_country, target_city, target_keywords,
       industry, target_audience, products_services, competitors,
       brand_positioning, brand_voice, business_goals, seo_constraints,
       max_pages, max_depth, audit_mode, status, user_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`).run(
      auditId,
      parsedUrl.href,
      parsedUrl.hostname,
      business_name || null,
      target_country || null,
      target_city || null,
      target_keywords || null,
      industry || null,
      target_audience || null,
      products_services || null,
      competitors || null,
      brand_positioning || null,
      brand_voice || null,
      business_goals || null,
      seo_constraints || null,
      parseInt(max_pages) || 50,
      parseInt(max_depth) || 3,
      mode,
      userId,
      now
    );

    // ── Asynchronous Pipeline: CRAWL → AI (independent stages) ─────────────
    // Technical crawl runs first. AI analysis starts AFTER crawl completes.
    // Users can see technical results without waiting for AI.
    (async () => {
      try {
        // Stage 1: Technical crawl (fast, deterministic)
        await runCrawl(auditId);

        // Stage 2: AI analysis (async, after crawl — audit never fails if AI fails)
        const auditRecord = db.prepare('SELECT status FROM audits WHERE id = ?').get(auditId);
        if (auditRecord && (auditRecord.status === 'completed' || auditRecord.status === 'partial' || auditRecord.status === 'blocked')) {
          db.prepare('UPDATE audits SET current_stage = ?, current_activity = ? WHERE id = ?')
            .run('AI Analysis', 'Running intelligent SEO analysis in background...', auditId);
          try {
            await runAIAnalysis(auditId);
          } catch (aiErr) {
            console.warn(`AI analysis warning for ${auditId}:`, aiErr.message);
            db.prepare('UPDATE audits SET current_activity = ? WHERE id = ?')
              .run(`AI analysis skipped: ${aiErr.message}`, auditId);
          }
        }

        // Lock audit slot permanently
        lockUserAudit(userId);
      } catch (e) {
        console.error(`Audit pipeline error for ${auditId}:`, e);
        releaseAuditLock(userId);
        try { lockUserAudit(userId); } catch {}
      }
    })();

    res.json({
      success: true,
      auditId,
      message: 'Audit started — technical crawl running, AI analysis will follow automatically',
      url: parsedUrl.href
    });
  } catch (err) {
    // Release in-progress lock on unexpected error
    releaseAuditLock(userId);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/:id - Get full audit summary
router.get('/:id', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }

    const db = getDB();
    const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(req.params.id);
    if (!audit) return res.status(404).json({ error: 'Audit not found' });

    const issuesCount = db.prepare(`SELECT 
      SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical,
      SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high,
      SUM(CASE WHEN severity = 'medium' THEN 1 ELSE 0 END) as medium,
      SUM(CASE WHEN severity = 'low' THEN 1 ELSE 0 END) as low,
      COUNT(*) as total
      FROM seo_issues WHERE audit_id = ?`).get(req.params.id);

    const sitemap = db.prepare('SELECT * FROM sitemap_results WHERE audit_id = ?').get(req.params.id);
    const robots = db.prepare('SELECT * FROM robots_results WHERE audit_id = ?').get(req.params.id);

    // Actual indexable page count (not just pages_analyzed)
    const indexableCount = db.prepare(
      'SELECT COUNT(*) as cnt FROM audit_pages WHERE audit_id = ? AND is_indexable = 1'
    ).get(req.params.id)?.cnt || 0;

    // Parse score breakdown if stored as JSON string
    let scoreBreakdown = null;
    if (audit.score_breakdown) {
      try { scoreBreakdown = JSON.parse(audit.score_breakdown); } catch {}
    }

    // Performance score source label
    let perfScoreSource = 'unavailable';
    if (scoreBreakdown?.performance?.source) {
      perfScoreSource = scoreBreakdown.performance.source;
    }

    res.json({
      success: true,
      audit: {
        ...audit,
        pages_discovered: Math.max(audit.pages_discovered || 0, audit.pages_analyzed || 0),
        pages_skipped: audit.pages_skipped != null ? audit.pages_skipped : Math.max(0, (audit.pages_discovered || 0) - (audit.pages_analyzed || 0)),
        crawl_coverage: (audit.pages_discovered || 0) > 0 ? Math.min(100, Math.round(((audit.pages_analyzed || 0) / audit.pages_discovered) * 100)) : 100,
        indexable_pages_count: indexableCount,
        perf_score_source: perfScoreSource
      },
      issuesCount: issuesCount || { critical: 0, high: 0, medium: 0, low: 0, total: 0 },
      sitemap,
      robots,
      scoreBreakdown
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/:id/progress - Polling endpoint for live crawl status
router.get('/:id/progress', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const db = getDB();
    const audit = db.prepare(`SELECT id, url, domain, status, pages_discovered, pages_analyzed,
      issues_found, overall_score, error_message, current_url, current_stage, current_activity,
      started_at, finished_at, max_pages, technical_score, onpage_score, content_score,
      indexability_score, links_score, performance_score, schema_score, images_score,
      accessibility_score, security_score, ai_search_score
      FROM audits WHERE id = ?`).get(req.params.id);

    if (!audit) return res.status(404).json({ error: 'Audit not found' });

    const db2 = db;

    // Real-time page counts by status
    const pageCounts = db2.prepare(`SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'analyzed' THEN 1 ELSE 0 END) as analyzed,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'robots_blocked' THEN 1 ELSE 0 END) as robots_blocked,
      SUM(CASE WHEN http_status = 404 THEN 1 ELSE 0 END) as not_found,
      SUM(CASE WHEN http_status >= 500 THEN 1 ELSE 0 END) as server_errors,
      SUM(CASE WHEN is_redirect_loop = 1 THEN 1 ELSE 0 END) as redirect_loops
      FROM audit_pages WHERE audit_id = ?`).get(req.params.id) || {};

    const recentPages = db2.prepare(`SELECT url, http_status, page_title, page_score, response_time, crawl_depth
      FROM audit_pages WHERE audit_id = ? AND status = 'analyzed' ORDER BY id DESC LIMIT 8`).all(req.params.id);

    const issueCounts = db2.prepare(`SELECT
      SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical,
      SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high,
      SUM(CASE WHEN severity = 'medium' THEN 1 ELSE 0 END) as medium,
      SUM(CASE WHEN severity = 'low' THEN 1 ELSE 0 END) as low,
      COUNT(*) as total
      FROM seo_issues WHERE audit_id = ?`).get(req.params.id) || {};

    // Calculate real progress percentage and coverage
    const maxPg  = audit.max_pages || 50;
    const crawled = pageCounts.analyzed || audit.pages_analyzed || 0;
    const discovered = Math.max(audit.pages_discovered || 0, crawled);
    const pagesSkipped = audit.pages_skipped != null ? audit.pages_skipped : Math.max(0, discovered - crawled);
    const crawlCoverage = discovered > 0 ? Math.min(100, Math.round((crawled / discovered) * 100)) : 100;

    let progressPct = 0;
    if (audit.status === 'completed' || audit.status === 'partial' || audit.status === 'blocked') {
      progressPct = 100;
    } else if (discovered > 0) {
      progressPct = Math.min(99, Math.round((crawled / Math.min(discovered, maxPg)) * 100));
    } else if (crawled > 0) {
      progressPct = Math.min(99, Math.round((crawled / maxPg) * 100));
    }

    // Elapsed time
    const startedAt = audit.started_at ? new Date(audit.started_at).getTime() : Date.now();
    const elapsedMs = Date.now() - startedAt;

    // Estimated remaining (based on current crawl rate)
    let estimatedRemainingMs = null;
    if (crawled > 0 && progressPct > 0 && progressPct < 100) {
      estimatedRemainingMs = Math.round((elapsedMs / progressPct) * (100 - progressPct));
    }

    res.json({
      success: true,
      progress: {
        ...audit,
        pages_discovered: discovered,
        pages_analyzed: crawled,
        pages_skipped: pagesSkipped,
        crawl_coverage: crawlCoverage,
        progress_percent: progressPct,
        elapsed_ms: elapsedMs,
        estimated_remaining_ms: estimatedRemainingMs,
        page_counts: pageCounts,
        issues: issueCounts,
        recent_pages: recentPages || []
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/audits/:id/cancel - Cancel a running audit (actually stops the crawler)
router.post('/:id/cancel', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const db = getDB();
    const audit = db.prepare('SELECT status, user_id FROM audits WHERE id = ?').get(req.params.id);
    if (!audit) return res.status(404).json({ error: 'Audit not found' });

    const cancellable = ['crawling', 'pending', 'analyzing', 'queued'];
    if (!cancellable.includes(audit.status)) {
      return res.status(400).json({ error: `Audit cannot be cancelled in '${audit.status}' status` });
    }

    // 1. Mark DB status as cancelled (crawler checks this)
    db.prepare(`UPDATE audits SET status = 'cancelling', current_stage = 'Cancelling',
      current_activity = 'Cancellation requested — stopping crawler workers' WHERE id = ?`)
      .run(req.params.id);

    // 2. Signal the running crawl loop to stop
    cancelCrawl(req.params.id);

    // 3. Finalize status (the crawl loop will also set 'cancelled' but this covers race)
    setTimeout(() => {
      try {
        const current = db.prepare('SELECT status FROM audits WHERE id = ?').get(req.params.id);
        if (current && (current.status === 'cancelling' || current.status === 'crawling')) {
          db.prepare(`UPDATE audits SET status = 'cancelled', current_stage = 'Cancelled',
            current_activity = 'Audit cancelled by user', finished_at = ? WHERE id = ?`)
            .run(new Date().toISOString(), req.params.id);
          if (typeof db.forceSave === 'function') db.forceSave();
        }
      } catch {}
    }, 2000);

    // 4. Release audit lock so user can start a new audit
    if (audit.user_id) {
      try { releaseAuditLock(audit.user_id); } catch {}
    }

    res.json({ success: true, message: 'Cancellation signal sent — crawler will stop at next safe checkpoint' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/:id/issues - Get filterable issues list
router.get('/:id/issues', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }

    const db = getDB();
    const { category, severity, status } = req.query;

    let query = `SELECT i.*, p.url as page_url 
      FROM seo_issues i 
      LEFT JOIN audit_pages p ON i.page_id = p.id 
      WHERE i.audit_id = ?`;
    const params = [req.params.id];

    if (category && category !== 'all') {
      query += ` AND i.category = ?`;
      params.push(category);
    }
    if (severity && severity !== 'all') {
      query += ` AND i.severity = ?`;
      params.push(severity);
    }
    if (status && status !== 'all') {
      if (status === 'open') {
        query += ` AND (i.status = 'open' OR i.status IS NULL)`;
      } else {
        query += ` AND i.status = ?`;
        params.push(status);
      }
    }

    query += ` ORDER BY CASE i.severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END`;

    const issues = db.prepare(query).all(...params);
    res.json({ success: true, issues });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/:id/pages - Get all crawled pages
router.get('/:id/pages', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }

    const db = getDB();
    const pages = db.prepare(`SELECT 
      id, url, http_status, response_time, page_title, title_length,
      meta_description, h1, canonical, word_count, images_count, images_without_alt,
      internal_links_count, external_links_count, is_indexable, page_type,
      page_score, issues_count, schema_types
      FROM audit_pages WHERE audit_id = ? ORDER BY id ASC`).all(req.params.id);

    res.json({ success: true, pages });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/audits/:id - Update audit metadata (Edit details)
router.put('/:id', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { business_name, target_country, target_city, target_keywords,
      industry, target_audience, products_services, competitors,
      brand_positioning, brand_voice, business_goals, seo_constraints } = req.body;
    const db = getDB();

    db.prepare(`UPDATE audits SET
      business_name = COALESCE(?, business_name),
      target_country = COALESCE(?, target_country),
      target_city = COALESCE(?, target_city),
      target_keywords = COALESCE(?, target_keywords),
      industry = COALESCE(?, industry),
      target_audience = COALESCE(?, target_audience),
      products_services = COALESCE(?, products_services),
      competitors = COALESCE(?, competitors),
      brand_positioning = COALESCE(?, brand_positioning),
      brand_voice = COALESCE(?, brand_voice),
      business_goals = COALESCE(?, business_goals),
      seo_constraints = COALESCE(?, seo_constraints)
      WHERE id = ?`).run(
      business_name !== undefined ? (business_name || null) : null,
      target_country !== undefined ? (target_country || null) : null,
      target_city !== undefined ? (target_city || null) : null,
      target_keywords !== undefined ? (target_keywords || null) : null,
      industry !== undefined ? (industry || null) : null,
      target_audience !== undefined ? (target_audience || null) : null,
      products_services !== undefined ? (products_services || null) : null,
      competitors !== undefined ? (competitors || null) : null,
      brand_positioning !== undefined ? (brand_positioning || null) : null,
      brand_voice !== undefined ? (brand_voice || null) : null,
      business_goals !== undefined ? (business_goals || null) : null,
      seo_constraints !== undefined ? (seo_constraints || null) : null,
      req.params.id
    );

    const updated = db.prepare('SELECT * FROM audits WHERE id = ?').get(req.params.id);
    res.json({ success: true, message: 'Audit metadata updated successfully', audit: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/audits/:id/rerun - Re-crawl target URL & refresh audit
router.post('/:id/rerun', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const db = getDB();
    const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(req.params.id);
    if (!audit) return res.status(404).json({ error: 'Audit not found' });

    const now = new Date().toISOString();
    db.prepare(`UPDATE audits SET 
      status = 'pending',
      started_at = ?,
      finished_at = NULL,
      error_message = NULL,
      current_stage = 'Re-crawling Target Domain',
      current_activity = 'Initializing crawler worker'
      WHERE id = ?`).run(now, audit.id);

    // Run crawler then AI analysis (split pipeline)
    (async () => {
      try {
        await runCrawl(audit.id);
        const freshRecord = db.prepare('SELECT status FROM audits WHERE id = ?').get(audit.id);
        if (freshRecord && (freshRecord.status === 'completed' || freshRecord.status === 'partial' || freshRecord.status === 'blocked')) {
          db.prepare('UPDATE audits SET current_stage = ?, current_activity = ? WHERE id = ?')
            .run('AI Analysis', 'Running AI analysis in background...', audit.id);
          try { await runAIAnalysis(audit.id); } catch (aiErr) {
            console.warn(`Re-run AI warning for ${audit.id}:`, aiErr.message);
          }
        }
      } catch (e) {
        console.error(`Audit re-run error for ${audit.id}:`, e);
      }
    })();

    res.json({ success: true, message: 'Audit re-scan initiated successfully', auditId: audit.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/audits/:id/issues/:issueId - Update issue status (open, resolved, ignored)
router.patch('/:id/issues/:issueId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { status } = req.body;
    if (!['open', 'resolved', 'ignored'].includes(status)) {
      return res.status(400).json({ error: "Invalid status. Must be 'open', 'resolved', or 'ignored'." });
    }

    const db = getDB();
    const issue = db.prepare('SELECT * FROM seo_issues WHERE id = ? AND audit_id = ?').get(req.params.issueId, req.params.id);
    if (!issue) return res.status(404).json({ error: 'Issue not found' });

    db.prepare('UPDATE seo_issues SET status = ? WHERE id = ? AND audit_id = ?').run(status, req.params.issueId, req.params.id);

    // Recalculate open issues count on audit
    const openCount = db.prepare("SELECT COUNT(*) as cnt FROM seo_issues WHERE audit_id = ? AND (status = 'open' OR status IS NULL)").get(req.params.id)?.cnt || 0;
    db.prepare('UPDATE audits SET issues_found = ? WHERE id = ?').run(openCount, req.params.id);

    res.json({ success: true, message: `Issue marked as ${status}`, openIssuesCount: openCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/audits/:id - Delete audit (Requires authentication & ownership)
router.delete('/:id', requireAuth, (req, res) => {
  try {
    const result = deleteAuditCascade(req.params.id, req.user.id, req.user.role);
    if (!result.success) {
      return res.status(result.status || 500).json({ error: result.error });
    }
    res.json({ success: true, message: result.message });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/audits/bulk-delete - Delete multiple audits
router.post('/bulk-delete', requireAuth, (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Array of audit IDs is required' });
    }

    let deletedCount = 0;
    for (const id of ids) {
      const result = deleteAuditCascade(id, req.user.id, req.user.role);
      if (result.success) deletedCount++;
    }

    res.json({ success: true, message: `${deletedCount} audit(s) permanently deleted`, deletedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/:id/normalized - Canonical normalized audit object (Single Source of Truth)
router.get('/:id/normalized', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const normalized = buildNormalizedAudit(req.params.id);
    res.json({ success: true, audit: normalized });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/:id/checks - Granular benchmark SEO checks (PASS / WARNING / FAIL)
router.get('/:id/checks', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    let result = getAuditChecks(req.params.id);
    if (!result || result.checks.length === 0) {
      // Evaluate on the fly if audit pages exist
      try {
        await runDetailedCheckEngine(req.params.id);
        result = getAuditChecks(req.params.id);
      } catch (genErr) {
        console.warn('[AuditRoute] Generate checks warning:', genErr.message);
      }
    }
    res.json({
      success: true,
      auditId: req.params.id,
      summary: result.summary,
      categories: result.categories,
      checks: result.checks
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/audits/:id/checks/run - Force re-evaluation of detailed checks
router.post('/:id/checks/run', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = await runDetailedCheckEngine(req.params.id);
    res.json({
      success: true,
      message: 'Detailed checks re-evaluated successfully',
      summary: result.summary,
      checksCount: result.checks.length
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/compare/:id1/:id2 - Historical snapshot comparison & regression tracking
// Requires authentication + ownership of both audits (admin bypasses)
router.get('/compare/:id1/:id2', requireAuth, (req, res) => {
  try {
    const access1 = checkAuditAccess(req.params.id1, req.user);
    if (!access1.allowed) return res.status(access1.status).json({ error: access1.error });

    const access2 = checkAuditAccess(req.params.id2, req.user);
    if (!access2.allowed) return res.status(access2.status).json({ error: access2.error });

    const comparison = compareAudits(req.params.id1, req.params.id2);
    res.json({ success: true, comparison });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/:id/history-deltas - Historical deltas comparison alias
router.get('/:id/history-deltas', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const compareId = req.query.compare_id || req.params.id;
    const comparison = compareAudits(req.params.id, compareId);
    res.json({ success: true, comparison });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/:id/competitor-compare/:competitorId - Side-by-side competitor benchmarking
router.get('/:id/competitor-compare/:competitorId', requireAuth, (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const comparison = compareWithCompetitor(req.params.id, req.params.competitorId);
    res.json({ success: true, comparison });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/audits/:id/competitor-crawl - Crawl competitor and return comparison
router.post('/:id/competitor-crawl', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { competitorUrl, maxPages, sync } = req.body;
    if (!competitorUrl) return res.status(400).json({ error: 'Competitor URL is required' });

    let parsedUrl;
    try {
      parsedUrl = new URL(competitorUrl.startsWith('http') ? competitorUrl : `https://${competitorUrl}`);
    } catch {
      return res.status(400).json({ error: 'Invalid competitor URL format' });
    }

    const competitorAuditId = uuidv4();
    const db = getDB();

    db.prepare(`INSERT INTO audits 
      (id, url, domain, business_name, max_pages, max_depth, audit_mode, status, user_id)
      VALUES (?, ?, ?, ?, ?, ?, 'live', 'pending', ?)`).run(
      competitorAuditId,
      parsedUrl.href,
      parsedUrl.hostname,
      `Competitor (${parsedUrl.hostname})`,
      parseInt(maxPages, 10) || 15,
      2,
      req.user.id
    );

    // If caller explicitly requested sync mode (e.g. CLI or integration test), wait for completion
    if (sync === true || req.query.sync === '1') {
      await runCrawl(competitorAuditId);
      const comparison = compareWithCompetitor(req.params.id, competitorAuditId);
      return res.json({ success: true, competitorAuditId, comparison });
    }

    // Default: Run crawl asynchronously in background so HTTP response is non-blocking
    (async () => {
      try {
        await runCrawl(competitorAuditId);
      } catch (err) {
        console.error(`[CompetitorCrawl] Error crawling ${competitorAuditId}:`, err.message);
      }
    })();

    res.json({
      success: true,
      status: 'crawling',
      competitorAuditId,
      message: 'Competitor crawl started in background'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/:id/llms-txt - Get structured JSON preview & validation for llms.txt
router.get('/:id/llms-txt', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const result = generateLlmsTxt(req.params.id);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/audits/:id/llms.txt - Get raw standard Markdown formatted llms.txt
router.get('/:id/llms.txt', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).send(`Error: ${access.error}`);

    const result = generateLlmsTxt(req.params.id);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(result.rawMarkdown);
  } catch (err) {
    res.status(500).send(`Error generating llms.txt: ${err.message}`);
  }
});

// GET /api/audits/:id/link-opportunities - Get contextual internal link suggestions
router.get('/:id/link-opportunities', requireAuth, async (req, res) => {
  try {
    const access = checkAuditAccess(req.params.id, req.user);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const opportunities = findInternalLinkOpportunities(req.params.id);
    res.json({ success: true, auditId: req.params.id, ...opportunities });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.deleteAuditCascade = deleteAuditCascade;
module.exports = router;
