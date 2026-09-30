const express = require('express');
const router = express.Router();
const { getDB } = require('../database/init');
const { extractPageEvidence, tryParse } = require('../services/aiService');
const { requireAuth } = require('../services/authService');

// GET /api/pages/:id - Full page detail (Protected)
router.get('/:id', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const page = db.prepare('SELECT * FROM audit_pages WHERE id = ?').get(req.params.id);
    if (!page) return res.status(404).json({ error: 'Page not found' });

    // Enforce ownership
    if (req.user.role !== 'admin') {
      const audit = db.prepare('SELECT user_id FROM audits WHERE id = ?').get(page.audit_id);
      if (audit && audit.user_id && audit.user_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied: You do not have permission to view this page.' });
      }
    }

    const issues = db.prepare('SELECT * FROM seo_issues WHERE page_id = ?').all(req.params.id);
    const images = db.prepare('SELECT * FROM page_images WHERE page_id = ?').all(req.params.id);
    const links = db.prepare('SELECT * FROM page_links WHERE source_page_id = ?').all(req.params.id);
    const schemas = db.prepare('SELECT * FROM page_schema WHERE page_id = ?').all(req.params.id);
    const aiAnalysis = db.prepare('SELECT * FROM ai_page_analysis WHERE page_id = ?').get(req.params.id);

    res.json({
      success: true,
      page: {
        ...page,
        h2_tags: tryParse(page.h2_tags, []),
        h3_tags: tryParse(page.h3_tags, []),
        schema_types: tryParse(page.schema_types, []),
        open_graph: tryParse(page.open_graph, {}),
        twitter_card: tryParse(page.twitter_card, {})
      },
      issues,
      images,
      links,
      schemas,
      aiAnalysis: aiAnalysis ? {
        ...aiAnalysis,
        secondary_keywords: tryParse(aiAnalysis.secondary_keywords, []),
        content_gaps: tryParse(aiAnalysis.content_gaps, []),
        title_options: tryParse(aiAnalysis.title_options, []),
        meta_options: tryParse(aiAnalysis.meta_options, []),
        suggested_headings: tryParse(aiAnalysis.suggested_headings, []),
        internal_link_opportunities: tryParse(aiAnalysis.internal_link_opportunities, []),
        missing_sections: tryParse(aiAnalysis.missing_sections, []),
        suggested_faq: tryParse(aiAnalysis.suggested_faq, []),
        strengths: tryParse(aiAnalysis.strengths, []),
        weaknesses: tryParse(aiAnalysis.weaknesses, []),
        improvements: tryParse(aiAnalysis.improvements, []),
        schema_recommendations: tryParse(aiAnalysis.schema_recommendations, [])
      } : null
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
