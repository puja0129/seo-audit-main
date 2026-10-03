/**
 * Backlink API Service — Provider Abstraction
 *
 * Supported providers (via api_providers):
 *   - Ahrefs
 *   - Moz
 *   - Majestic
 *   - DataForSEO Backlinks
 *   - None → "Backlink data unavailable"
 *
 * RULES:
 * - NEVER fabricates backlink counts, DR, DA, or referring domains
 * - If no provider configured: returns clear unavailability message
 * - All data labeled by source (FACT / AI_INFERENCE / NOT_AVAILABLE)
 * - Existing AI backlink analysis continues to work with available data
 */

'use strict';

const axios   = require('axios');
const { getDB } = require('../database/init');
const { callAI, buildSystemPrompt } = require('./aiService');

// ─── Provider Configuration ───────────────────────────────────────────────────

function getBacklinkProvider() {
  const db = getDB();
  const setting = db.prepare("SELECT value FROM settings WHERE key = 'backlink_provider'").get();
  const name = setting?.value || 'none';
  if (name === 'none') return { name: 'none', configured: false };

  const provider = db.prepare('SELECT * FROM api_providers WHERE name = ?').get(name);
  const apiKey = process.env[`${name.toUpperCase()}_API_KEY`] || provider?.api_key || null;
  return { name, configured: !!(apiKey && provider?.is_enabled), apiKey, provider };
}

// ─── Ahrefs Provider ───────────────────────────────────────────────────────────

async function fetchAhrefsBacklinks(domain, apiKey) {
  const resp = await axios.get('https://apiv2.ahrefs.com/', {
    params: {
      from:   'overview',
      target:  domain,
      mode:   'domain',
      token:   apiKey,
      output:  'json'
    },
    timeout: 20000
  });
  const data = resp.data?.refdomains?.[0] || {};
  return {
    totalBacklinks:     data.backlinks || null,
    referringDomains:   data.refdomains || null,
    domainRating:       data.ahrefs_rank || null,
    dataSource:         'Ahrefs',
    dataSourceLabel:    'FACT'
  };
}

// ─── Moz Provider ─────────────────────────────────────────────────────────────

async function fetchMozBacklinks(domain, apiKey) {
  const [accessId, secretKey] = apiKey.split(':');
  const resp = await axios.post(
    'https://lsapi.seomoz.com/v2/url_metrics',
    { targets: [`https://${domain}`] },
    {
      auth: { username: accessId, password: secretKey },
      timeout: 20000
    }
  );
  const data = resp.data?.results?.[0] || {};
  return {
    totalBacklinks:   data.linking_pages || null,
    referringDomains: data.linking_root_domains || null,
    domainAuthority:  data.domain_authority || null,
    pageAuthority:    data.page_authority || null,
    spamScore:        data.spam_score || null,
    dataSource:       'Moz',
    dataSourceLabel:  'FACT'
  };
}

// ─── DataForSEO Backlinks ──────────────────────────────────────────────────────

async function fetchDataForSEOBacklinks(domain, apiKey) {
  const [login, password] = apiKey.split(':');
  const resp = await axios.post(
    'https://api.dataforseo.com/v3/backlinks/summary/live',
    [{ target: domain, include_subdomains: true, include_indirect_links: true }],
    { auth: { username: login, password }, timeout: 25000 }
  );
  const data = resp.data?.tasks?.[0]?.result?.[0] || {};
  return {
    totalBacklinks:   data.backlinks || null,
    referringDomains: data.referring_domains || null,
    newBacklinks:     data.new_backlinks_14d || null,
    lostBacklinks:    data.lost_backlinks_14d || null,
    brokenBacklinks:  data.broken_backlinks || null,
    nofollowLinks:    data.nofollow_links || null,
    dataSource:       'DataForSEO',
    dataSourceLabel:  'FACT'
  };
}

// ─── Main: Run Backlink Analysis ───────────────────────────────────────────────

async function runBacklinkAnalysis(auditId) {
  const db = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) return { status: 'error', reason: 'Audit not found' };

  const provider = getBacklinkProvider();

  if (!provider.configured) {
    return {
      status: 'unavailable',
      reason: `Backlink data unavailable — connect a backlink provider. Go to Settings → Providers and configure Ahrefs, Moz, Majestic, or DataForSEO.`,
      summary: {
        totalBacklinks:   null,
        referringDomains: null,
        dataSourceLabel:  'NOT_AVAILABLE',
        message:          'Connect a backlink provider to see real backlink data.'
      }
    };
  }

  let backlinkData = null;
  try {
    if (provider.name === 'ahrefs') {
      backlinkData = await fetchAhrefsBacklinks(audit.domain, provider.apiKey);
    } else if (provider.name === 'moz') {
      backlinkData = await fetchMozBacklinks(audit.domain, provider.apiKey);
    } else if (provider.name === 'dataforseo') {
      backlinkData = await fetchDataForSEOBacklinks(audit.domain, provider.apiKey);
    } else if (provider.name === 'majestic') {
      return { status: 'unavailable', reason: 'Majestic API integration is not implemented. Please use Ahrefs, Moz, or DataForSEO.', provider: provider.name };
    } else {
      return { status: 'unavailable', reason: `Provider "${provider.name}" integration pending configuration.` };
    }
  } catch (err) {
    return {
      status: 'provider_error',
      reason: `Backlink provider error: ${err.message}`,
      provider: provider.name
    };
  }

  if (!backlinkData) return { status: 'no_data', reason: 'Provider returned no data' };

  // Store backlinks summary in DB
  try {
    db.prepare(`INSERT OR REPLACE INTO backlinks
      (audit_id, source_url, target_url, anchor_text, is_nofollow, first_seen, link_type)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      auditId,
      `https://${audit.domain}`,
      `https://${audit.domain}`,
      `__SUMMARY__`,
      0,
      new Date().toISOString(),
      '__summary__'
    );

    // Store summary in ai_insights table (schema-safe across both SQLite and PureJsDatabase)
    try {
      db.prepare("DELETE FROM ai_insights WHERE audit_id = ? AND insight_type = 'backlink_summary'").run(auditId);
      db.prepare(`INSERT INTO ai_insights (audit_id, insight_type, category, title, summary, detail)
        VALUES (?, 'backlink_summary', 'backlinks', 'Backlink Profile Summary', ?, ?)`).run(
        auditId,
        `Discovered ${backlinkData.totalBacklinks || 0} backlinks across ${backlinkData.referringDomains || 0} referring domains`,
        JSON.stringify({ ...backlinkData, checkedAt: new Date().toISOString() })
      );
    } catch (e) {
      console.warn('ai_insights backlink summary save warning:', e.message);
    }

    // Also update audits table for backward compatibility if column exists
    try {
      db.prepare('UPDATE audits SET backlink_summary = ? WHERE id = ?').run(
        JSON.stringify({ ...backlinkData, checkedAt: new Date().toISOString() }),
        auditId
      );
    } catch {}
  } catch {}

  // Generate SEO issues if backlinks data supports it
  generateBacklinkIssues(db, auditId, backlinkData, audit.domain);

  return {
    status: 'completed',
    provider: provider.name,
    data: backlinkData
  };
}

// ─── Generate SEO Issues from Backlink Data ────────────────────────────────────

function generateBacklinkIssues(db, auditId, data, domain) {
  if (!data) return;

  function insertIssue(code, title, description, severity, current, recommended) {
    try {
      db.prepare(`INSERT INTO seo_issues
        (audit_id, page_id, category, issue_code, title, description, severity,
         impact, recommendation, current_value, recommended_value, status)
        VALUES (?, null, 'links', ?, ?, ?, ?,
         'Backlink profile quality directly affects domain authority and organic ranking potential.',
         'Review and disavow toxic backlinks. Build quality links from relevant, authoritative domains.',
         ?, ?, 'open')`).run(
        auditId, code, title, description, severity, current, recommended
      );
    } catch {}
  }

  // Very low referring domains warning
  if (data.referringDomains != null && data.referringDomains < 10) {
    insertIssue(
      'LOW_REFERRING_DOMAINS',
      `Low referring domain count: ${data.referringDomains} domains`,
      `Only ${data.referringDomains} unique domains link to this website. Low domain diversity limits authority signals sent to search engines.`,
      'medium',
      `${data.referringDomains} referring domains`,
      '50+ diverse referring domains'
    );
  }

  // High spam score (Moz)
  if (data.spamScore != null && data.spamScore > 30) {
    insertIssue(
      'HIGH_SPAM_SCORE',
      `High spam score: ${data.spamScore}% (Moz)`,
      `A spam score above 30% indicates a potentially problematic backlink profile. Review and disavow toxic links.`,
      'high',
      `Spam score: ${data.spamScore}%`,
      'Spam score below 10%'
    );
  }

  // Lost backlinks
  if (data.lostBacklinks != null && data.lostBacklinks > 10) {
    insertIssue(
      'LOST_BACKLINKS',
      `${data.lostBacklinks} backlinks lost in the last 14 days`,
      `Significant backlink loss may indicate content removal, site migration issues, or link decay.`,
      'medium',
      `${data.lostBacklinks} lost links (14d)`,
      'Stable or growing backlink profile'
    );
  }
}

// ─── Competitor Backlink Gap Analysis (AI-assisted) ─────────────────────────────

async function analyzeBacklinkGap(auditId, competitorDomains) {
  const db  = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) return null;

  const provider = getBacklinkProvider();
  if (!provider.configured) {
    return {
      status: 'unavailable',
      reason: 'Backlink gap analysis requires a configured backlink provider.'
    };
  }

  const results = [];
  for (const domain of (competitorDomains || []).slice(0, 3)) {
    try {
      let data;
      if (provider.name === 'ahrefs')      data = await fetchAhrefsBacklinks(domain, provider.apiKey);
      if (provider.name === 'moz')         data = await fetchMozBacklinks(domain, provider.apiKey);
      if (provider.name === 'dataforseo')  data = await fetchDataForSEOBacklinks(domain, provider.apiKey);
      if (data) results.push({ domain, ...data });
      await new Promise(r => setTimeout(r, 500));
    } catch {}
  }

  // AI analysis of the gap
  const aiSettings = db.prepare("SELECT value FROM settings WHERE key = 'ai_enabled'").get();
  let aiGapAnalysis = null;
  if (aiSettings?.value === '1' && results.length > 0) {
    let ownData = {};
    try {
      const insight = db.prepare("SELECT detail FROM ai_insights WHERE audit_id = ? AND insight_type = 'backlink_summary'").get(auditId);
      if (insight?.detail) {
        ownData = JSON.parse(insight.detail);
      } else {
        const summaryRow = db.prepare('SELECT backlink_summary FROM audits WHERE id = ?').get(auditId);
        if (summaryRow?.backlink_summary) ownData = JSON.parse(summaryRow.backlink_summary);
      }
    } catch {}
    const prompt = `Analyze this backlink data. Do NOT invent any numbers not provided.

Our domain: ${audit.domain}
Our backlink data: ${JSON.stringify(ownData)}
Competitor data: ${JSON.stringify(results)}

Return JSON: { "gap_analysis": "2-3 sentence summary", "opportunities": ["specific link building opportunities based on data"], "disclaimer": "AI analysis based on provided data only" }`;
    const r = await callAI([{ role: 'system', content: buildSystemPrompt() }, { role: 'user', content: prompt }], 'backlink_gap');
    if (r.ok) aiGapAnalysis = r.data;
  }

  return { status: 'completed', competitorData: results, aiGapAnalysis };
}

function getBacklinkSummary(auditId) {
  const db = getDB();
  try {
    const insight = db.prepare("SELECT detail FROM ai_insights WHERE audit_id = ? AND insight_type = 'backlink_summary'").get(auditId);
    if (insight?.detail) {
      return { available: true, ...JSON.parse(insight.detail) };
    }
    const audit = db.prepare('SELECT backlink_summary FROM audits WHERE id = ?').get(auditId);
    if (audit?.backlink_summary) {
      return { available: true, ...JSON.parse(audit.backlink_summary) };
    }
    return { available: false, reason: 'No backlink data collected. Configure a backlink provider in Settings.' };
  } catch { return { available: false }; }
}

module.exports = {
  runBacklinkAnalysis,
  analyzeBacklinkGap,
  getBacklinkSummary,
  getBacklinkProvider
};
