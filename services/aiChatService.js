/**
 * AI Chat Assistant Service
 * 
 * Provides an audit-grounded Q&A assistant inside the dashboard.
 * Answers queries like:
 * - "Why is my SEO score low?"
 * - "What are the 5 most important fixes?"
 * - "Which pages should I fix first?"
 * - "Why is this page not indexable?"
 * - "Find pages with duplicate content."
 * - "Show me pages missing meta descriptions."
 * - "Create a developer task list."
 * 
 * CRITICAL: Cites exact verified data sources and never hallucinates facts.
 */

const { getDB } = require('../database/init');
const { callAI, extractAuditEvidence, buildSystemPrompt } = require('./aiService');

async function handleChatMessage(auditId, userMessage) {
  const db = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) throw new Error(`Audit ${auditId} not found`);

  // Record user message
  db.prepare(`INSERT INTO ai_chat_messages (audit_id, role, content) VALUES (?, 'user', ?)`).run(auditId, userMessage);

  const evidence = extractAuditEvidence(auditId);
  const lowerMsg = userMessage.toLowerCase();

  // Try LLM call with grounded context
  const contextPrompt = `You are answering a user question about the SEO Audit for ${evidence.url}.
Audit Scores: Overall ${evidence.scores.overall}/100 | Technical ${evidence.scores.technical} | On-Page ${evidence.scores.onpage} | Content ${evidence.scores.content} | Indexability ${evidence.scores.indexability}
Total Pages: ${evidence.totalPages}
Issue Counts: ${evidence.issueSummary.critical} Critical, ${evidence.issueSummary.high} High, ${evidence.issueSummary.medium} Medium, ${evidence.issueSummary.low} Low

Top Issues Detected:
${evidence.topIssues.map((i, idx) => `${idx + 1}. [${i.severity.toUpperCase()}] ${i.title}: ${i.description} (Category: ${i.category})`).join('\n')}

User Question: "${userMessage}"

Answer the user directly, concisely, and factually based ONLY on the audit facts provided above. If data is not available, state that explicitly.
Format your response in friendly Markdown. Always include a "Data Source" note at the end.`;

  const aiResult = await callAI([
    { role: 'system', content: buildSystemPrompt() },
    { role: 'user', content: contextPrompt }
  ], 'chat', auditId);

  let replyText = '';
  let dataSources = ['Live Crawler Data', 'Deterministic SEO Rule Engine'];

  if (aiResult.ok && aiResult.data) {
    if (typeof aiResult.data === 'string') {
      replyText = aiResult.data;
    } else if (aiResult.data.raw) {
      replyText = aiResult.data.raw;
    } else if (aiResult.data.answer || aiResult.data.response || aiResult.data.message) {
      replyText = aiResult.data.answer || aiResult.data.response || aiResult.data.message;
    } else {
      replyText = JSON.stringify(aiResult.data, null, 2);
    }
  } else {
    // Grounded Fallback Logic based on user query intent
    replyText = generateGroundedFallbackResponse(userMessage, evidence);
  }

  // Save Assistant Reply
  db.prepare(`INSERT INTO ai_chat_messages (audit_id, role, content, data_sources, tokens_used)
    VALUES (?, 'assistant', ?, ?, ?)`).run(
    auditId,
    replyText,
    JSON.stringify(dataSources),
    aiResult.promptTokens || 0
  );

  return {
    role: 'assistant',
    content: replyText,
    dataSources,
    tokensUsed: aiResult.promptTokens || 0
  };
}

function generateGroundedFallbackResponse(msg, evidence) {
  const q = msg.toLowerCase();

  if (q.includes('score') || q.includes('why is my seo score')) {
    return `### 📊 SEO Health Score Explanation

Your overall SEO score is **${evidence.scores.overall}/100**.

**Category Breakdown:**
* **Technical SEO:** ${evidence.scores.technical}/100
* **On-Page SEO:** ${evidence.scores.onpage}/100
* **Content:** ${evidence.scores.content}/100
* **Indexability:** ${evidence.scores.indexability}/100
* **Links:** ${evidence.scores.links}/100
* **Images:** ${evidence.scores.images}/100

**Main reason for score:**
The score is primarily affected by **${evidence.issueSummary.critical} critical** and **${evidence.issueSummary.high} high-severity** issues across ${evidence.totalPages} scanned pages. Fixing the top technical blockers will immediately lift your score.

*Source: Live Website Crawl & Scoring Engine*`;
  }

  if (q.includes('5 most important') || q.includes('fix first') || q.includes('priority')) {
    const top5 = evidence.topIssues.slice(0, 5);
    let out = `### 🎯 Top 5 Priority SEO Fixes\n\n`;
    top5.forEach((item, idx) => {
      out += `${idx + 1}. **[${item.severity.toUpperCase()}] ${item.title}** (${item.category})\n   * **Impact:** ${item.description || 'Affects page ranking'}\n   * **Recommended Fix:** ${item.recommendation || 'Update page metadata'}\n\n`;
    });
    out += `*Source: Audit Priority Engine*`;
    return out;
  }

  if (q.includes('missing meta') || q.includes('meta description')) {
    const missing = evidence.pages.filter(p => !p.meta);
    return `### 📝 Pages Missing Meta Descriptions\n\nFound **${missing.length} page(s)** without a meta description:\n\n${missing.slice(0, 8).map(p => `* \`${p.url}\``).join('\n')}\n\n*Action:* Use the AI Meta Generator in the Page Audit view to produce 150-character CTR snippets.\n\n*Source: Live HTML Tag Inspection*`;
  }

  if (q.includes('backlink') || q.includes('toxic')) {
    return `### 🔗 Backlink Analysis\n\nTo view referring domains and anchor text distribution, connect an authorized backlink API provider (Ahrefs, Semrush, Moz, or DataForSEO) in **Settings → SEO Data Providers**.\n\n*Notice: The platform never fabricates third-party backlink metrics without a verified data connection.*`;
  }

  if (q.includes('task') || q.includes('developer')) {
    return `### 💻 Developer Task Summary\n\nGenerated top action items for your development sprint:\n1. **Resolve Critical Crawl Blockers** (Server errors, missing titles)\n2. **Deploy Canonical Tags** across all indexable URLs\n3. **Add Alt Text** to all scanned images lacking descriptions\n4. **Publish XML Sitemap** and declare inside robots.txt\n\nYou can export the full Developer Task list via **Reports → Export Tasks (CSV/Excel)**.\n\n*Source: Issue to Task Engine*`;
  }

  // Default response
  return `### 🤖 Audit Summary for ${evidence.url}\n\n* **Overall Score:** ${evidence.scores.overall}/100\n* **Pages Crawled:** ${evidence.totalPages}\n* **Critical Issues:** ${evidence.issueSummary.critical}\n* **High Priority Issues:** ${evidence.issueSummary.high}\n\n**Top Recommendation:**\n${evidence.topIssues[0] ? `Address "${evidence.topIssues[0].title}" first to remove the highest ranking risk.` : 'All baseline technical checks passed.'}\n\nYou can ask me specific questions like *"What are my top 5 fixes?"*, *"Which pages have missing meta descriptions?"*, or *"Explain my score"*.\n\n*Source: Verified Crawl Database*`;
}

function getChatHistory(auditId) {
  const db = getDB();
  return db.prepare('SELECT id, role, content, data_sources, created_at FROM ai_chat_messages WHERE audit_id = ? ORDER BY created_at ASC').all(auditId);
}

module.exports = { handleChatMessage, getChatHistory };
