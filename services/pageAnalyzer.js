/**
 * Page Analyzer
 *
 * Analyzes a single crawled HTML page.
 * Extracts ALL measurable SEO signals from real HTML + HTTP response.
 * Never invents or defaults values — if data is absent, stores null.
 */const crypto = require('crypto');
const { getDB } = require('../database/init');
const { URL } = require('url');
const { analyzePageSchemas } = require('./schemaValidator');

function guessPageType(url, $) {
  const urlLower = url.toLowerCase();
  if (urlLower.match(/\/(about|about-us|about_us)/)) return 'about';
  if (urlLower.match(/\/(contact|contact-us|get-in-touch)/)) return 'contact';
  if (urlLower.match(/\/(blog|news|articles?|posts?)\/?$/)) return 'blog_index';
  if (urlLower.match(/\/(blog|news|articles?|posts?)\/[^/]+/)) return 'blog_post';
  if (urlLower.match(/\/(service|services)\/?$/)) return 'services';
  if (urlLower.match(/\/(service|services)\/[^/]+/)) return 'service_detail';
  if (urlLower.match(/\/(product|products)\/?$/)) return 'product_listing';
  if (urlLower.match(/\/(product|products|shop)\/[^/]+/)) return 'product_detail';
  if (urlLower.match(/\/(faq|faqs|frequently-asked)/)) return 'faq';
  if (urlLower.match(/\/(portfolio|case-stud)/)) return 'portfolio';
  if (urlLower.match(/\/(privacy|terms|legal|cookie)/)) return 'legal';
  if (urlLower.match(/\/(location|locations|store|branch)/)) return 'location';
  try {
    const path = new URL(url).pathname;
    if (path === '/' || path === '') return 'homepage';
  } catch {}
  return 'page';
}

function extractOpenGraph($) {
  const og = {};
  $('meta[property^="og:"]').each((_, el) => {
    const prop = $(el).attr('property').replace('og:', '');
    og[prop] = $(el).attr('content') || '';
  });
  return og;
}

function extractTwitterCard($) {
  const tw = {};
  $('meta[name^="twitter:"]').each((_, el) => {
    const name = $(el).attr('name').replace('twitter:', '');
    tw[name] = $(el).attr('content') || '';
  });
  return tw;
}

function extractImages($, pageUrl) {
  const images = [];
  $('img').each((_, el) => {
    const src = $(el).attr('src') || $(el).attr('data-src') || '';
    const alt = $(el).attr('alt');
    const title = $(el).attr('title') || '';
    const width = parseInt($(el).attr('width')) || null;
    const height = parseInt($(el).attr('height')) || null;
    const loading = $(el).attr('loading');
    if (!src) return;

    let absoluteSrc = src;
    try { absoluteSrc = new URL(src, pageUrl).href; } catch {}

    const filename = src.split('/').pop().split('?')[0];
    const format = filename.split('.').pop().toLowerCase();

    const issues = [];
    if (alt === undefined || alt === null) issues.push('missing_alt');
    else if (alt.trim() === '') issues.push('empty_alt');
    else if (alt.length > 125) issues.push('alt_too_long');
    if (!width || !height) issues.push('missing_dimensions');
    if (/^(img|image|dsc|img_|photo_|picture_)/i.test(filename)) issues.push('non_descriptive_filename');
    if (!['webp', 'avif', 'svg'].includes(format) && ['jpg', 'jpeg', 'png', 'gif'].includes(format)) {
      issues.push('not_modern_format');
    }

    images.push({
      src: absoluteSrc,
      alt: alt !== undefined && alt !== null ? alt : null,
      title,
      width,
      height,
      format,
      has_lazy: loading === 'lazy' ? 1 : 0,
      filename,
      issues: JSON.stringify(issues)
    });
  });
  return images;
}

function getWordCount($) {
  const clone = $.root().clone();
  clone.find('script, style, nav, footer, header, noscript, aside').remove();
  const text = clone.find('body').text() || clone.text();
  const words = text.trim().split(/\s+/).filter(w => w.length > 0);
  return words.length;
}

function getTextToHtmlRatio(htmlStr, $) {
  const htmlSize = (htmlStr || '').length;
  if (htmlSize === 0) return 0;
  const bodyText = ($('body').text() || '').trim();
  const textSize = bodyText.length;
  return Math.round((textSize / htmlSize) * 100);
}

function checkIndexability($, headers) {
  const robotsMeta = $('meta[name="robots"]').attr('content') || '';
  const xRobots = headers['x-robots-tag'] || '';

  if (robotsMeta.toLowerCase().includes('noindex') || xRobots.toLowerCase().includes('noindex')) {
    return { indexable: false, reason: 'noindex directive present' };
  }
  if (robotsMeta.toLowerCase().includes('none') || xRobots.toLowerCase().includes('none')) {
    return { indexable: false, reason: 'robots=none directive' };
  }
  return { indexable: true, reason: null };
}

function extractViewport($) {
  const viewportEl = $('meta[name="viewport"]');
  if (viewportEl.length === 0) return null;
  return viewportEl.attr('content') || '';
}

function extractCharset($) {
  const charsetEl = $('meta[charset]');
  if (charsetEl.length > 0) return charsetEl.attr('charset') || null;
  const httpEquiv = $('meta[http-equiv="Content-Type"]');
  if (httpEquiv.length > 0) {
    const content = httpEquiv.attr('content') || '';
    const match = content.match(/charset=([^\s;]+)/i);
    if (match) return match[1];
  }
  return null;
}

function extractHreflang($) {
  const hreflangs = [];
  $('link[rel="alternate"][hreflang]').each((_, el) => {
    hreflangs.push({
      hreflang: $(el).attr('hreflang'),
      href: $(el).attr('href')
    });
  });
  return hreflangs;
}

async function analyzePage(auditId, pageId, url, $, fetchResult, links, baseUrl) {
  const db = getDB();
  const headers = fetchResult.headers || {};

  // ── Basic metadata ────────────────────────────────────────────────────────
  const title = $('title').text().trim();
  const metaDesc = $('meta[name="description"]').attr('content') || '';
  const canonical = $('link[rel="canonical"]').attr('href') || '';
  const robotsMeta = $('meta[name="robots"]').attr('content') || '';
  const lang = $('html').attr('lang') || $('html').attr('xml:lang') || '';

  // ── Viewport & charset ────────────────────────────────────────────────────
  const viewport = extractViewport($);
  const charset = extractCharset($);

  // ── Hreflang ──────────────────────────────────────────────────────────────
  const hreflangs = extractHreflang($);

  // ── Headings (H1 through H6) ──────────────────────────────────────────────
  const h1s = [];
  $('h1').each((_, el) => h1s.push($(el).text().trim()));
  const h2s = [];
  $('h2').each((_, el) => h2s.push($(el).text().trim().substring(0, 150)));
  const h3s = [];
  $('h3').each((_, el) => h3s.push($(el).text().trim().substring(0, 150)));
  const h4s = [];
  $('h4').each((_, el) => h4s.push($(el).text().trim().substring(0, 150)));
  const h5s = [];
  $('h5').each((_, el) => h5s.push($(el).text().trim().substring(0, 150)));
  const h6s = [];
  $('h6').each((_, el) => h6s.push($(el).text().trim().substring(0, 150)));

  // ── Content ───────────────────────────────────────────────────────────────
  const wordCount = getWordCount($);
  const paragraphCount = $('p').length;
  const headingCount = $('h1, h2, h3, h4, h5, h6').length;
  const textHtmlRatio = getTextToHtmlRatio(fetchResult.data, $);

  // ── Images ────────────────────────────────────────────────────────────────
  const images = extractImages($, url);
  const imagesWithoutAlt = images.filter(img => {
    try {
      const issues = JSON.parse(img.issues);
      return issues.includes('missing_alt') || issues.includes('empty_alt');
    } catch { return false; }
  }).length;

  // ── Links ─────────────────────────────────────────────────────────────────
  const internalLinks = links.filter(l => l.type === 'internal').length;
  const externalLinks = links.filter(l => l.type === 'external').length;

  // ── Indexability ──────────────────────────────────────────────────────────
  const { indexable, reason: indexReason } = checkIndexability($, headers);

  // ── Schema Validation (JSON-LD + Microdata + RDFa) ────────────────────────
  const schemaReport = analyzePageSchemas($);
  const schemas = schemaReport.details || [];

  // ── Open Graph & Twitter ──────────────────────────────────────────────────
  const og = extractOpenGraph($);
  const tw = extractTwitterCard($);

  // ── Content hash for duplicate detection ──────────────────────────────────
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim().substring(0, 5000);
  const contentHash = bodyText.length > 0
    ? crypto.createHash('md5').update(bodyText).digest('hex')
    : null;

  // ── Canonical normalization ───────────────────────────────────────────────
  let canonicalAbsolute = '';
  if (canonical) {
    try { canonicalAbsolute = new URL(canonical, url).href; } catch { canonicalAbsolute = canonical; }
  }

  // ── Page type ─────────────────────────────────────────────────────────────
  const pageType = guessPageType(url, $);

  // ── Redirect ──────────────────────────────────────────────────────────────
  const redirectUrl = fetchResult.finalUrl !== url ? fetchResult.finalUrl : null;

  // ── HTML size & Resources ─────────────────────────────────────────────────
  const htmlSizeBytes = fetchResult.data ? Buffer.byteLength(String(fetchResult.data), 'utf8') : 0;
  const scriptsCount = $('script[src]').length;
  const stylesheetsCount = $('link[rel="stylesheet"]').length;

  // ── Accessibility Audit Signals ───────────────────────────────────────────
  let emptyButtonsCount = 0;
  $('button, a.btn, [role="button"]').each((_, el) => {
    const text = $(el).text().trim();
    const aria = $(el).attr('aria-label') || $(el).attr('aria-labelledby') || $(el).attr('title');
    if (!text && !aria) emptyButtonsCount++;
  });

  let inputsMissingLabels = 0;
  $('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="image"]), select, textarea').each((_, el) => {
    const id = $(el).attr('id');
    const aria = $(el).attr('aria-label') || $(el).attr('aria-labelledby') || $(el).attr('title');
    const hasLabelFor = id && $(`label[for="${id}"]`).length > 0;
    const parentLabel = $(el).closest('label').length > 0;
    if (!aria && !hasLabelFor && !parentLabel) inputsMissingLabels++;
  });

  const landmarks = {
    hasMain: $('main, [role="main"]').length > 0,
    hasNav: $('nav, [role="navigation"]').length > 0,
    hasHeader: $('header, [role="banner"]').length > 0,
    hasFooter: $('footer, [role="contentinfo"]').length > 0
  };

  // ── Security Headers & Mixed Content ──────────────────────────────────────
  const isHttps = url.startsWith('https:');
  const hstsHeader = headers['strict-transport-security'] || null;
  const cspHeader = headers['content-security-policy'] || null;
  const xContentTypeOptions = headers['x-content-type-options'] || null;
  const referrerPolicy = headers['referrer-policy'] || null;
  const permissionsPolicy = headers['permissions-policy'] || headers['feature-policy'] || null;

  let mixedContentCount = 0;
  if (isHttps) {
    $('script[src], link[rel="stylesheet"][href], img[src], iframe[src]').each((_, el) => {
      const src = $(el).attr('src') || $(el).attr('href');
      if (src && src.startsWith('http://')) mixedContentCount++;
    });
  }

  // ── Update page record ────────────────────────────────────────────────────
  db.prepare(`UPDATE audit_pages SET
    page_title = ?, title_length = ?,
    meta_description = ?, meta_description_length = ?,
    h1 = ?, h1_count = ?, h2_tags = ?, h3_tags = ?,
    canonical = ?, robots_meta = ?, x_robots_tag = ?,
    word_count = ?, paragraph_count = ?, heading_count = ?,
    language = ?,
    images_count = ?, images_without_alt = ?,
    internal_links_count = ?, external_links_count = ?,
    schema_types = ?,
    open_graph = ?, twitter_card = ?,
    content_hash = ?,
    redirect_url = ?,
    is_indexable = ?, indexability_reason = ?,
    page_type = ?,
    http_status = ?, response_time = ?,
    viewport = ?, charset = ?, hreflang = ?,
    text_html_ratio = ?, html_size_bytes = ?,
    h4_tags = ?, h5_tags = ?, h6_tags = ?,
    scripts_count = ?, stylesheets_count = ?,
    empty_buttons_count = ?, inputs_missing_labels = ?,
    has_main_landmark = ?, has_nav_landmark = ?,
    hsts_header = ?, csp_header = ?,
    x_content_type_options = ?, referrer_policy = ?,
    mixed_content_count = ?,
    status = 'analyzed', analyzed_at = ?
    WHERE id = ?
  `).run(
    title || null, title.length,
    metaDesc || null, metaDesc.length,
    h1s[0] || null, h1s.length,
    JSON.stringify(h2s.slice(0, 20)),
    JSON.stringify(h3s.slice(0, 20)),
    canonicalAbsolute || null,
    robotsMeta || null,
    headers['x-robots-tag'] || null,
    wordCount, paragraphCount, headingCount,
    lang || null,
    images.length, imagesWithoutAlt,
    internalLinks, externalLinks,
    JSON.stringify(schemaReport.types),
    JSON.stringify(og), JSON.stringify(tw),
    contentHash,
    redirectUrl,
    indexable ? 1 : 0, indexReason || null,
    pageType,
    fetchResult.status, fetchResult.responseTime,
    viewport,
    charset || null,
    JSON.stringify(hreflangs),
    textHtmlRatio, htmlSizeBytes,
    JSON.stringify(h4s.slice(0, 10)),
    JSON.stringify(h5s.slice(0, 10)),
    JSON.stringify(h6s.slice(0, 10)),
    scriptsCount, stylesheetsCount,
    emptyButtonsCount, inputsMissingLabels,
    landmarks.hasMain ? 1 : 0, landmarks.hasNav ? 1 : 0,
    hstsHeader, cspHeader,
    xContentTypeOptions, referrerPolicy,
    mixedContentCount,
    new Date().toISOString(),
    pageId
  );

  // ── Store images (batched in one transaction — no per-row disk flush) ─────
  if (images.length > 0) {
    const insertImage = db.prepare(
      `INSERT INTO page_images (audit_id, page_id, src, alt, title, width, height, format, has_lazy, filename, issues)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertImagesBatch = db.transaction((imgs) => {
      for (const img of imgs) {
        try {
          insertImage.run(auditId, pageId, img.src, img.alt, img.title,
            img.width, img.height, img.format, img.has_lazy,
            img.filename, img.issues);
        } catch {}
      }
    });
    try { insertImagesBatch(images); } catch {}
  }

  // ── Store schema (batched in one transaction — no per-row disk flush) ─────
  if (schemas.length > 0) {
    const insertSchema = db.prepare(
      `INSERT INTO page_schema (audit_id, page_id, schema_type, raw_json, is_valid)
       VALUES (?, ?, ?, ?, ?)`
    );
    const insertSchemasBatch = db.transaction((items) => {
      for (const item of items) {
        try {
          insertSchema.run(
            auditId, pageId, item.type || 'Unknown',
            JSON.stringify(item).substring(0, 5000),
            item.status === 'Valid' ? 1 : 0
          );
        } catch {}
      }
    });
    try { insertSchemasBatch(schemas); } catch {}
  }
}


module.exports = { analyzePage };
