/**
 * Schema.org Structured Data Validator & Multi-Format Parser
 * 
 * Supports:
 * - JSON-LD (`<script type="application/ld+json">`)
 * - Microdata (`itemscope`, `itemtype`, `itemprop`)
 * - RDFa (`typeof`, `property`)
 * 
 * Validates common Schema types:
 * - Organization
 * - WebSite
 * - BreadcrumbList
 * - Article / BlogPosting
 * - Product
 * - Service
 * - LocalBusiness
 * - FAQPage
 * 
 * Diagnostic Statuses:
 * - Valid
 * - Invalid (missing required properties or syntax error)
 * - Incomplete (missing recommended properties)
 * - Warning
 * - Missing (no structured data found)
 */

/**
 * Parses all structured data formats from Cheerio instance.
 *
 * @param {Object} $ - Cheerio instance
 * @returns {Array<Object>} Extracted schema items
 */
function extractAllSchemas($) {
  const schemas = [];

  // 1. JSON-LD Extraction
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const raw = $(el).html();
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach(item => schemas.push({ format: 'json-ld', data: item }));
      } else if (parsed['@graph'] && Array.isArray(parsed['@graph'])) {
        parsed['@graph'].forEach(item => schemas.push({ format: 'json-ld', data: item }));
      } else {
        schemas.push({ format: 'json-ld', data: parsed });
      }
    } catch (err) {
      schemas.push({
        format: 'json-ld',
        error: 'Invalid JSON syntax in application/ld+json script tag',
        raw: $(el).html()?.substring(0, 200)
      });
    }
  });

  // 2. Microdata Extraction
  $('[itemscope]').each((_, el) => {
    const itemtype = $(el).attr('itemtype') || '';
    if (!itemtype) return;

    const typeName = itemtype.split('/').pop().replace('#', '');
    const props = {};

    $(el).find('[itemprop]').each((_, propEl) => {
      const propName = $(propEl).attr('itemprop');
      const val = $(propEl).attr('content') || $(propEl).attr('href') || $(propEl).attr('src') || $(propEl).text().trim();
      if (propName) props[propName] = val;
    });

    schemas.push({
      format: 'microdata',
      data: {
        '@type': typeName,
        '@context': 'https://schema.org',
        ...props
      }
    });
  });

  // 3. RDFa Extraction
  $('[typeof]').each((_, el) => {
    const typeofAttr = $(el).attr('typeof') || '';
    if (!typeofAttr) return;

    const typeName = typeofAttr.includes(':') ? typeofAttr.split(':').pop() : typeofAttr;
    const props = {};

    $(el).find('[property]').each((_, propEl) => {
      const propName = $(propEl).attr('property');
      const val = $(propEl).attr('content') || $(propEl).attr('href') || $(propEl).text().trim();
      if (propName) props[propName] = val;
    });

    schemas.push({
      format: 'rdfa',
      data: {
        '@type': typeName,
        '@context': 'https://schema.org',
        ...props
      }
    });
  });

  return schemas;
}

/**
 * Validates a schema object against Schema.org specification rules.
 *
 * @param {Object} schemaItem - Schema item from extractAllSchemas
 * @returns {Object} Validation result { type, format, status, issues, warnings }
 */
function validateSchema(schemaItem) {
  if (schemaItem.error) {
    return {
      type: 'SyntaxError',
      format: schemaItem.format,
      status: 'Invalid',
      errors: [schemaItem.error],
      warnings: []
    };
  }

  const data = schemaItem.data || {};
  let rawType = data['@type'] || data['type'] || 'Unknown';
  if (Array.isArray(rawType)) rawType = rawType[0] || 'Unknown';
  const type = String(rawType).trim();

  const errors = [];
  const warnings = [];

  switch (type.toLowerCase()) {
    case 'organization':
      if (!data.name) errors.push('Missing required property: "name"');
      if (!data.url) warnings.push('Recommended property missing: "url"');
      if (!data.logo) warnings.push('Recommended property missing: "logo"');
      break;

    case 'website':
      if (!data.name) errors.push('Missing required property: "name"');
      if (!data.url) errors.push('Missing required property: "url"');
      if (!data.potentialAction) warnings.push('Consider adding "potentialAction" (SearchAction) for Google sitelinks searchbox');
      break;

    case 'breadcrumblist':
      if (!data.itemListElement || !Array.isArray(data.itemListElement) || data.itemListElement.length === 0) {
        errors.push('Missing required property: "itemListElement" array');
      }
      break;

    case 'article':
    case 'blogposting':
    case 'newsarticle':
      if (!data.headline) errors.push('Missing required property: "headline"');
      if (!data.author) errors.push('Missing required property: "author"');
      if (!data.datePublished) warnings.push('Recommended property missing: "datePublished"');
      if (!data.image) warnings.push('Recommended property missing: "image"');
      break;

    case 'product':
      if (!data.name) errors.push('Missing required property: "name"');
      if (!data.offers) warnings.push('Recommended property missing: "offers" (price and availability)');
      if (!data.image) warnings.push('Recommended property missing: "image"');
      break;

    case 'service':
      if (!data.name) errors.push('Missing required property: "name"');
      if (!data.provider) warnings.push('Recommended property missing: "provider"');
      if (!data.areaServed) warnings.push('Recommended property missing: "areaServed"');
      break;

    case 'localbusiness':
    case 'restaurant':
    case 'store':
      if (!data.name) errors.push('Missing required property: "name"');
      if (!data.address) errors.push('Missing required property: "address"');
      if (!data.telephone) warnings.push('Recommended property missing: "telephone"');
      break;

    case 'faqpage':
      if (!data.mainEntity || !Array.isArray(data.mainEntity) || data.mainEntity.length === 0) {
        errors.push('Missing required property: "mainEntity" list of Question & Answer objects');
      }
      break;

    case 'videoobject':
      if (!data.name) errors.push('Missing required property: "name"');
      if (!data.description) errors.push('Missing required property: "description"');
      if (!data.thumbnailUrl && !data.thumbnail) errors.push('Missing required property: "thumbnailUrl"');
      if (!data.uploadDate) errors.push('Missing required property: "uploadDate"');
      if (!data.contentUrl && !data.embedUrl) warnings.push('Recommended property missing: "contentUrl" or "embedUrl"');
      break;

    case 'event':
      if (!data.name) errors.push('Missing required property: "name"');
      if (!data.startDate) errors.push('Missing required property: "startDate"');
      if (!data.location) errors.push('Missing required property: "location"');
      if (!data.endDate) warnings.push('Recommended property missing: "endDate"');
      if (!data.offers) warnings.push('Recommended property missing: "offers" (ticket pricing)');
      break;

    case 'howto':
      if (!data.name) errors.push('Missing required property: "name"');
      if (!data.step && !data.itemListElement) errors.push('Missing required property: "step" (list of HowToStep)');
      if (!data.totalTime) warnings.push('Recommended property missing: "totalTime"');
      break;

    case 'recipe':
      if (!data.name) errors.push('Missing required property: "name"');
      if (!data.image) errors.push('Missing required property: "image"');
      if (!data.recipeIngredient && !data.ingredients) warnings.push('Recommended property missing: "recipeIngredient"');
      if (!data.recipeInstructions) warnings.push('Recommended property missing: "recipeInstructions"');
      break;

    case 'jobposting':
      if (!data.title) errors.push('Missing required property: "title"');
      if (!data.description) errors.push('Missing required property: "description"');
      if (!data.datePosted) errors.push('Missing required property: "datePosted"');
      if (!data.hiringOrganization) errors.push('Missing required property: "hiringOrganization"');
      if (!data.jobLocation) warnings.push('Recommended property missing: "jobLocation"');
      break;

    case 'course':
      if (!data.name) errors.push('Missing required property: "name"');
      if (!data.description) errors.push('Missing required property: "description"');
      if (!data.provider) errors.push('Missing required property: "provider"');
      break;

    case 'webpage':
      if (!data.name && !data.headline) warnings.push('Recommended property missing: "name"');
      if (!data.url) warnings.push('Recommended property missing: "url"');
      break;

    default:
      // Generic validation for other schemas
      if (Object.keys(data).length <= 2) {
        warnings.push(`Schema of type "${type}" has minimal properties`);
      }
      break;
  }

  let status = 'Valid';
  if (errors.length > 0) status = 'Invalid';
  else if (warnings.length > 0) status = 'Incomplete';

  return {
    type,
    format: schemaItem.format,
    status,
    errors,
    warnings
  };
}

/**
 * Analyzes all schemas on a page and returns a consolidated report.
 */
function analyzePageSchemas($) {
  const rawItems = extractAllSchemas($);
  const validated = rawItems.map(validateSchema);

  const validCount = validated.filter(v => v.status === 'Valid').length;
  const invalidCount = validated.filter(v => v.status === 'Invalid').length;
  const incompleteCount = validated.filter(v => v.status === 'Incomplete').length;

  return {
    totalSchemas: validated.length,
    validCount,
    invalidCount,
    incompleteCount,
    types: [...new Set(validated.map(v => v.type))],
    details: validated
  };
}

module.exports = {
  extractAllSchemas,
  validateSchema,
  analyzePageSchemas
};
