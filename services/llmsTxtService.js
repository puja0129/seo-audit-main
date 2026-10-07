/**
 * LLMS.TXT Generator and Validator
 *
 * Implements the emerging /llms.txt standard proposal for AI search engines
 * (OpenAI, Anthropic, Perplexity, Gemini).
 *
 * Provides:
 * 1. Standard markdown /llms.txt generation based on real crawled pages
 * 2. Full /llms-full.txt generation with contextual page summaries
 * 3. Syntax and link validation against llms.txt specification rules
 * 4. Transparent disclosure that llms.txt is an emerging proposal
 */

'use strict';

const { getDB } = require('../database/init');

/**
 * Generates llms.txt content from real audit data.
 *
 * @param {string} auditId
 * @returns {Object} { rawMarkdown, rawFullMarkdown, validation, pageCount, generatedAt }
 */
function generateLlmsTxt(auditId) {
  const db = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) throw new Error('Audit not found');

  const pages = db.prepare(`
    SELECT url, page_title, meta_description, h1, word_count, page_type, is_indexable, internal_links_count
    FROM audit_pages
    WHERE audit_id = ? AND http_status = 200
    ORDER BY (CASE WHEN page_type = 'homepage' THEN 0 ELSE 1 END), internal_links_count DESC, word_count DESC
  `).all(auditId);

  const siteTitle = audit.business_name || audit.domain || 'Website Knowledge Base';
  const homepage = pages.find(p => p.page_type === 'homepage') || pages[0] || {};
  const siteSummary = homepage.meta_description || `Official documentation and indexable knowledge base for ${audit.domain}.`;

  // Filter indexable pages
  const validPages = pages.filter(p => p.is_indexable === 1 || p.is_indexable === null);
  const primaryPages = validPages.slice(0, 25);

  // Build standard llms.txt
  const lines = [];
  lines.push(`# ${siteTitle}`);
  lines.push('');
  lines.push(`> ${siteSummary}`);
  lines.push('');
  lines.push('## Core Pages');
  lines.push('');

  for (const page of primaryPages) {
    const title = (page.page_title || page.h1 || 'Page').replace(/\s*\|.*$/, '').trim();
    const desc = page.meta_description ? page.meta_description.trim() : `Overview and primary content for ${title}`;
    lines.push(`- [${title}](${page.url}): ${desc}`);
  }

  lines.push('');
  lines.push('## Technical Metadata');
  lines.push('');
  lines.push(`- Canonical Domain: https://${audit.domain}`);
  lines.push(`- Indexed Pages Tracked: ${primaryPages.length}`);
  lines.push(`- Specification: llms.txt proposal (AI discovery standard)`);
  lines.push(`- Last Generated: ${new Date().toISOString()}`);

  const rawMarkdown = lines.join('\n');

  // Build full llms-full.txt
  const fullLines = [rawMarkdown, '', '## Detailed Page Snapshots', ''];
  for (const page of primaryPages.slice(0, 10)) {
    const title = (page.page_title || page.h1 || 'Page').trim();
    fullLines.push(`### ${title}`);
    fullLines.push(`URL: ${page.url}`);
    fullLines.push(`Description: ${page.meta_description || 'None'}`);
    fullLines.push(`Word Count: ${page.word_count || 0}`);
    fullLines.push('');
  }
  const rawFullMarkdown = fullLines.join('\n');

  // Validate output
  const validation = validateLlmsTxt(rawMarkdown);

  return {
    auditId,
    domain: audit.domain,
    rawMarkdown,
    rawFullMarkdown,
    validation,
    pageCount: primaryPages.length,
    generatedAt: new Date().toISOString(),
    standardNotice: 'Note: llms.txt is an emerging community proposal for LLM web ingestion. Adoption across search engines is ongoing and not universal.'
  };
}

/**
 * Validates llms.txt syntax and structure.
 *
 * @param {string} content - Markdown content of llms.txt
 * @returns {Object} { status, errors, warnings, checkSummary }
 */
function validateLlmsTxt(content) {
  const errors = [];
  const warnings = [];

  if (!content || typeof content !== 'string' || content.trim().length === 0) {
    return {
      status: 'Invalid',
      errors: ['File is empty'],
      warnings: [],
      checkSummary: { hasH1: false, hasSummary: false, linkCount: 0 }
    };
  }

  const lines = content.split('\n');
  const hasH1 = lines.some(l => /^#\s+[^\s]/.test(l));
  const hasSummary = lines.some(l => /^>\s+[^\s]/.test(l));

  if (!hasH1) errors.push('Missing root H1 heading with website/project name (# Name)');
  if (!hasSummary) warnings.push('Missing blockquote project summary (> Description)');

  const linkRegex = /^-\s+\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)(:\s*(.*))?$/;
  let linkCount = 0;
  let malformedLinks = 0;

  for (const line of lines) {
    if (line.startsWith('- [')) {
      if (linkRegex.test(line)) {
        linkCount++;
      } else {
        malformedLinks++;
      }
    }
  }

  if (malformedLinks > 0) {
    warnings.push(`${malformedLinks} list item(s) may have invalid Markdown link format (expected - [Title](URL): Description)`);
  }

  if (linkCount === 0) {
    warnings.push('No primary content links found formatted as `- [Title](URL): Description`');
  }

  const status = errors.length > 0 ? 'Invalid' : (warnings.length > 0 ? 'Valid with Warnings' : 'Valid');

  return {
    status,
    errors,
    warnings,
    checkSummary: {
      hasH1,
      hasSummary,
      validLinkCount: linkCount,
      malformedLinks
    }
  };
}

module.exports = {
  generateLlmsTxt,
  validateLlmsTxt
};
