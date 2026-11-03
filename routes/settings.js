const express = require('express');
const router = express.Router();
const { getDB } = require('../database/init');
const { testProvider, sanitizeAiError } = require('../services/aiService');
const { requireAuth, requireAdmin } = require('../services/authService');
const { logSecurityEvent } = require('../services/securityLogger');

// GET /api/settings - Get application settings
// Public-safe subset returned for unauthenticated requests.
// Full settings (provider keys, AI config, weights) require auth.
router.get('/', (req, res) => {
  try {
    const db = getDB();
    const settingsRows = db.prepare('SELECT key, value FROM settings').all();
    const settings = Object.fromEntries(settingsRows.map(r => [r.key, r.value]));

    settings.weights = {
      technical: Number(settings.score_weight_technical || 15),
      onpage: Number(settings.score_weight_onpage || 15),
      content: Number(settings.score_weight_content || 10),
      indexability: Number(settings.score_weight_indexability || 12),
      links: Number(settings.score_weight_links || 10),
      performance: Number(settings.score_weight_performance || 10),
      schema: Number(settings.score_weight_schema || 8),
      images: Number(settings.score_weight_images || 5),
      accessibility: Number(settings.score_weight_accessibility || 5),
      security: Number(settings.score_weight_security || 5),
      aiSearch: Number(settings.score_weight_aiSearch || settings.score_weight_ai_search || 5)
    };

    // Provider list: strip api_key/api_secret from unauthenticated responses
    const isAdmin = !!(req.user && req.user.role === 'admin');
    const providerCols = isAdmin
      ? 'id, name, display_name, is_enabled, last_tested_at, last_test_status, config'
      : 'id, name, display_name, is_enabled, last_tested_at, last_test_status';
    const providers = db.prepare(`SELECT ${providerCols} FROM api_providers`).all();

    // Annotate implementation status for honest provider display
    const IMPLEMENTED_PROVIDERS = new Set([
      'openai', 'anthropic', 'gemini', 'groq',
      'valueserp', 'serpapi', 'dataforseo',
      'ahrefs', 'moz', 'pagespeed'
    ]);
    const annotatedProviders = providers.map(p => ({
      ...p,
      implementation_status: IMPLEMENTED_PROVIDERS.has(p.name) ? 'available' : 'not_implemented'
    }));

    // Strip sensitive keys from non-admin responses
    let safeSettings = settings;
    if (!isAdmin) {
      const SAFE_KEYS = new Set([
        'app_name', 'score_weight_technical', 'score_weight_onpage', 'score_weight_content',
        'score_weight_indexability', 'score_weight_links', 'score_weight_performance',
        'score_weight_schema', 'score_weight_images', 'score_weight_accessibility',
        'score_weight_security', 'score_weight_aiSearch', 'score_weight_ai_search', 'weights'
      ]);
      safeSettings = {};
      for (const [k, v] of Object.entries(settings)) {
        if (SAFE_KEYS.has(k)) safeSettings[k] = v;
      }
    }

    res.json({ success: true, settings: safeSettings, providers: annotatedProviders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// POST /api/settings - Update application settings (Requires Admin)
router.post('/', requireAdmin, (req, res) => {
  try {
    const db = getDB();
    const updates = req.body;

    const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)');
    const updateMany = db.transaction((data) => {
      for (const [k, v] of Object.entries(data)) {
        stmt.run(k, String(v));
      }
    });

    updateMany(updates);
    logSecurityEvent({
      event: 'SETTINGS_MODIFIED',
      userId: req.user.id,
      ip: req.ip,
      details: { updatedKeys: Object.keys(updates) },
      severity: 'INFO'
    });
    res.json({ success: true, message: 'Settings saved successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/settings/providers/:name - Update API provider credentials (Requires Admin)
router.post('/providers/:name', requireAdmin, (req, res) => {
  try {
    const { api_key, api_secret, is_enabled, config } = req.body;
    const db = getDB();

    db.prepare(`UPDATE api_providers SET
      api_key = COALESCE(?, api_key),
      api_secret = COALESCE(?, api_secret),
      is_enabled = COALESCE(?, is_enabled),
      config = COALESCE(?, config)
      WHERE name = ?`).run(
      api_key !== undefined ? api_key : null,
      api_secret !== undefined ? api_secret : null,
      is_enabled !== undefined ? (is_enabled ? 1 : 0) : null,
      config ? JSON.stringify(config) : null,
      req.params.name
    );

    res.json({ success: true, message: `Provider ${req.params.name} updated` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/settings/providers/:name/test - Test connection (Requires Admin)
router.post('/providers/:name/test', requireAdmin, async (req, res) => {
  const providerName = req.params.name;
  let apiKey = req.body.api_key;

  try {
    const db = getDB();
    const provider = db.prepare('SELECT * FROM api_providers WHERE name = ?').get(providerName);
    
    // Check request body, then environment variables, then database
    if (!apiKey) {
      if (providerName === 'groq') apiKey = process.env.GROQ_API_KEY;
      else if (providerName === 'openai') apiKey = process.env.OPENAI_API_KEY;
      else if (providerName === 'anthropic') apiKey = process.env.ANTHROPIC_API_KEY;
      else if (providerName === 'gemini') apiKey = process.env.GEMINI_API_KEY;
    }
    if (!apiKey && provider?.api_key) {
      apiKey = provider.api_key;
    }

    if (!apiKey) {
      if (providerName === 'groq') {
        return res.status(400).json({ ok: false, error: 'Groq API key is not configured.' });
      }
      return res.status(400).json({ ok: false, error: 'API key is required for testing' });
    }

    const result = await testProvider(providerName, apiKey, req.body.model);

    if (provider) {
      db.prepare('UPDATE api_providers SET last_tested_at = CURRENT_TIMESTAMP, last_test_status = ? WHERE name = ?')
        .run(result.ok ? 'success' : 'failed', providerName);
    }

    res.json(result);
  } catch (err) {
    const safeError = sanitizeAiError(err, apiKey);
    res.status(500).json({ ok: false, error: safeError });
  }
});

module.exports = router;
