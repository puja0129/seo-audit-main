/**
 * Gap Analysis Service (Phase G & H Integration)
 * Computes Keyword Gaps, Content Gaps, and Cannibalization.
 */

const { getDB } = require('../database/init');
const { callAI, buildSystemPrompt } = require('./aiService');
const { buildNormalizedAudit } = require('./auditModel');

/**
 * Detect keyword cannibalization within a single audit.
 */
function getCannibalization(auditId) {
  const db = getDB();
  const pages = db.prepare(`SELECT * FROM audit_pages WHERE audit_id = ?`).all(auditId);
  const aiAnalysis = db.prepare(`SELECT * FROM ai_page_analysis WHERE audit_id = ?`).all(auditId);
  
  const keywordMap = {}; // keyword -> array of page URLs

  // Map from AI analysis topics/focus keywords
  aiAnalysis.forEach(ai => {
    try {
      const data = JSON.parse(ai.analysis_data);
      if (data.primary_topic) {
        const topic = data.primary_topic.toLowerCase();
        if (!keywordMap[topic]) keywordMap[topic] = [];
        keywordMap[topic].push(ai.url);
      }
    } catch(e){}
  });

  // Map from keyword_to_page mapping
  const mappedKw = db.prepare(`SELECT * FROM audit_keywords WHERE audit_id = ? AND mapped_page_url IS NOT NULL`).all(auditId);
  mappedKw.forEach(kw => {
    const k = kw.keyword.toLowerCase();
    if (!keywordMap[k]) keywordMap[k] = [];
    if (!keywordMap[k].includes(kw.mapped_page_url)) {
      keywordMap[k].push(kw.mapped_page_url);
    }
  });

  const cannibalization = [];
  for (const [kw, urls] of Object.entries(keywordMap)) {
    if (urls.length > 1) {
      cannibalization.push({
        keyword: kw,
        competing_pages: urls,
        severity: urls.length >= 3 ? 'high' : 'medium',
        recommendation: `Consolidate these ${urls.length} pages or differentiate their search intent (e.g., informational vs commercial).`
      });
    }
  }

  return cannibalization;
}

/**
 * Compute Keyword & Content Gaps between Target and Competitor
 */
function getGaps(targetAuditId, competitorAuditId) {
  const db = getDB();
  
  // 1. Keyword Gaps
  const targetKws = db.prepare(`SELECT keyword FROM audit_keywords WHERE audit_id = ?`).all(targetAuditId).map(k => k.keyword.toLowerCase());
  const compKws = db.prepare(`SELECT keyword, search_volume, difficulty FROM audit_keywords WHERE audit_id = ?`).all(competitorAuditId);
  
  const keywordGaps = [];
  compKws.forEach(kw => {
    if (!targetKws.includes(kw.keyword.toLowerCase())) {
      keywordGaps.push({
        keyword: kw.keyword,
        competitor_targets_this: true,
        search_volume: kw.search_volume || 'N/A',
        difficulty: kw.difficulty || 'N/A',
        opportunity: 'Target missing competitor keyword'
      });
    }
  });

  // 2. Content/Topic Gaps
  const targetAI = db.prepare(`SELECT analysis_data FROM ai_page_analysis WHERE audit_id = ?`).all(targetAuditId);
  const compAI = db.prepare(`SELECT analysis_data FROM ai_page_analysis WHERE audit_id = ?`).all(competitorAuditId);

  const extractTopics = (aiRows) => {
    const topics = new Set();
    aiRows.forEach(row => {
      try {
        const d = JSON.parse(row.analysis_data);
        if (d.primary_topic) topics.add(d.primary_topic.toLowerCase());
        if (Array.isArray(d.entities_detected)) d.entities_detected.forEach(e => topics.add(e.toLowerCase()));
      } catch(e){}
    });
    return Array.from(topics);
  };

  const targetTopics = extractTopics(targetAI);
  const compTopics = extractTopics(compAI);

  const contentGaps = compTopics.filter(t => !targetTopics.includes(t)).map(t => ({
    topic: t,
    competitor_has_coverage: true,
    recommendation: `Create dedicated content pillar or FAQ section for '${t}'.`
  }));

  // Limit to top 20 for UI
  return {
    keyword_gaps: keywordGaps.slice(0, 20),
    content_gaps: contentGaps.slice(0, 20)
  };
}

module.exports = { getCannibalization, getGaps };
