const express = require('express');
const router = express.Router();
const { getDB } = require('../database/init');

const { requireAuth } = require('../services/authService');

// ─── LEADS ────────────────────────────────────────────────────────
router.get('/leads', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const leads = req.user.role === 'admin'
      ? db.prepare('SELECT * FROM leads ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM leads WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC').all(req.user.id);
    res.json({ success: true, leads });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/leads', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const { name, company, website, source, lead_score, opportunity_value, status, notes, next_action } = req.body;
    const leadId = 'ld_' + Date.now() + Math.random().toString(36).substr(2, 5);
    
    db.prepare(`
      INSERT INTO leads (lead_id, user_id, name, company, website, source, lead_score, opportunity_value, status, notes, next_action)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(leadId, req.user.id, name, company, website, source, lead_score || 0, opportunity_value || 0.0, status || 'New', notes || '', next_action || '');
    
    // Dispatch to n8n pipeline with tenant isolation
    try {
      const n8nService = require('../services/n8nService');
      n8nService.dispatchToN8n('lead_created', {
        leadId,
        userId: req.user.id,
        name,
        company,
        website,
        source: source || 'vortex_platform',
        leadScore: lead_score || 0,
        opportunityValue: opportunity_value || 0.0,
        status: status || 'New'
      }, { userId: req.user.id }).catch(() => {});
    } catch {}

    res.json({ success: true, lead_id: leadId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── LINKEDIN CAMPAIGNS ──────────────────────────────────────────
router.get('/linkedin', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const campaigns = req.user.role === 'admin'
      ? db.prepare('SELECT * FROM linkedin_campaigns ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM linkedin_campaigns WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC').all(req.user.id);
    res.json({ success: true, campaigns });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/linkedin', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const { name, status } = req.body;
    const campaignId = 'li_' + Date.now() + Math.random().toString(36).substr(2, 5);
    
    db.prepare(`
      INSERT INTO linkedin_campaigns (campaign_id, user_id, name, status, impressions, engagement_rate, leads_generated)
      VALUES (?, ?, ?, ?, 0, 0.0, 0)
    `).run(campaignId, req.user.id, name, status || 'Active');
    
    res.json({ success: true, campaign_id: campaignId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── MARKETING CAMPAIGNS ─────────────────────────────────────────
router.get('/marketing', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const campaigns = req.user.role === 'admin'
      ? db.prepare('SELECT * FROM marketing_campaigns ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM marketing_campaigns WHERE user_id = ? OR user_id IS NULL ORDER BY created_at DESC').all(req.user.id);
    res.json({ success: true, campaigns });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/marketing', requireAuth, (req, res) => {
  try {
    const db = getDB();
    const { name, type } = req.body;
    const campaignId = 'mk_' + Date.now() + Math.random().toString(36).substr(2, 5);
    
    db.prepare(`
      INSERT INTO marketing_campaigns (campaign_id, user_id, name, type, roi, connected_leads)
      VALUES (?, ?, ?, ?, 0.0, 0)
    `).run(campaignId, req.user.id, name, type || 'Email');
    
    res.json({ success: true, campaign_id: campaignId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
