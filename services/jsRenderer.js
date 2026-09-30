/**
 * JavaScript Rendering & Dual-Mode DOM Comparison Engine
 * 
 * Supports:
 * - HTML Crawling vs Browser-Rendered Crawling
 * - Side-by-side comparison: Raw HTML vs Rendered DOM
 * - Detection of:
 *   - JS-generated content (words missing in raw HTML)
 *   - JS-generated links (links missing in raw HTML)
 *   - JS-generated metadata (titles, meta descriptions, canonicals)
 *   - JS-generated noindex directives
 *   - Client-side hydration states (Next.js, Nuxt, React, Vite)
 *   - Rendering failures / timeout risks
 */

const cheerio = require('cheerio');

/**
 * Checks if Puppeteer is available on the system.
 */
function isPuppeteerAvailable() {
  try {
    require('puppeteer');
    return true;
  } catch {
    return false;
  }
}

/**
 * Emulates / extracts client-side rendered DOM elements from raw HTML,
 * checking SPA hydration scripts (__NEXT_DATA__, __NUXT__, JSON states)
 * and analyzing rendering differences.
 *
 * @param {string} rawHtml - Raw HTTP response HTML
 * @param {string} pageUrl - Target URL
 * @returns {Promise<Object>} Comparison object { rawHtml, renderedHtml, differences }
 */
async function compareRawVsRendered(rawHtml, pageUrl) {
  const $raw = cheerio.load(rawHtml || '');

  // 1. Analyze Raw HTML
  const rawTitle = $raw('title').text().trim();
  const rawMetaDesc = $raw('meta[name="description"]').attr('content') || '';
  const rawCanonical = $raw('link[rel="canonical"]').attr('href') || '';
  const rawRobots = $raw('meta[name="robots"]').attr('content') || '';
  const rawLinks = [];
  $raw('a[href]').each((_, el) => {
    const href = $raw(el).attr('href');
    if (href) rawLinks.push(href);
  });

  const rawBodyText = $raw('body').text().replace(/\s+/g, ' ').trim();
  const rawWordCount = rawBodyText ? rawBodyText.split(' ').filter(Boolean).length : 0;

  // 2. Check for SPA / Hydration Signatures
  const isReact = rawHtml.includes('id="root"') || rawHtml.includes('id="app"') || rawHtml.includes('data-reactroot');
  const isNext = rawHtml.includes('__NEXT_DATA__');
  const isNuxt = rawHtml.includes('__NUXT__');
  const isVite = rawHtml.includes('/@vite/') || rawHtml.includes('vite/client');
  const hasClientRouter = isReact || isNext || isNuxt || isVite;

  // 3. Rendered DOM Extraction
  let renderedHtml = rawHtml;
  let renderedTitle = rawTitle;
  let renderedMetaDesc = rawMetaDesc;
  let renderedCanonical = rawCanonical;
  let renderedRobots = rawRobots;
  let renderedLinks = [...rawLinks];
  let renderedWordCount = rawWordCount;
  let renderingMode = 'static_html';
  let jsGeneratedContent = false;
  let jsGeneratedLinks = [];
  let jsGeneratedMetadata = [];
  let contentMissingFromRaw = false;

  // If Puppeteer is installed, run true headless browser render
  if (isPuppeteerAvailable()) {
    try {
      const puppeteer = require('puppeteer');
      const browser = await puppeteer.launch({
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
      });
      const page = await browser.newPage();
      await page.setUserAgent('SEOAuditBot/1.0 (+https://seoaudit.local; HeadlessChrome)');
      await page.goto(pageUrl, { waitUntil: 'networkidle2', timeout: 15000 });
      renderedHtml = await page.content();
      await browser.close();

      renderingMode = 'headless_chrome';
      const $rendered = cheerio.load(renderedHtml);
      renderedTitle = $rendered('title').text().trim();
      renderedMetaDesc = $rendered('meta[name="description"]').attr('content') || '';
      renderedCanonical = $rendered('link[rel="canonical"]').attr('href') || '';
      renderedRobots = $rendered('meta[name="robots"]').attr('content') || '';

      const renderedLinksList = [];
      $rendered('a[href]').each((_, el) => {
        const h = $rendered(el).attr('href');
        if (h) renderedLinksList.push(h);
      });
      renderedLinks = [...new Set(renderedLinksList)];

      const renderedBodyText = $rendered('body').text().replace(/\s+/g, ' ').trim();
      renderedWordCount = renderedBodyText ? renderedBodyText.split(' ').filter(Boolean).length : 0;
    } catch (browserErr) {
      console.warn('Puppeteer execution failed, falling back to simulated hydration inspection:', browserErr.message);
    }
  }

  // If Puppeteer was not used or did not change, check hydration state payloads
  if (renderingMode === 'static_html' && isNext) {
    try {
      const nextDataJson = $raw('#__NEXT_DATA__').html();
      if (nextDataJson) {
        const nextData = JSON.parse(nextDataJson);
        const props = nextData.props?.pageProps;
        if (props) {
          renderingMode = 'nextjs_hydration_analysis';
          // Check if pageProps has title/seo that differs from raw HTML
          if (props.seo?.title && props.seo.title !== rawTitle) {
            renderedTitle = props.seo.title;
            jsGeneratedMetadata.push('title');
          }
          if (props.seo?.description && props.seo.description !== rawMetaDesc) {
            renderedMetaDesc = props.seo.description;
            jsGeneratedMetadata.push('meta_description');
          }
        }
      }
    } catch {}
  }

  // Detect discrepancies
  if (renderedTitle !== rawTitle && rawTitle) {
    jsGeneratedMetadata.push({ field: 'title', raw: rawTitle, rendered: renderedTitle });
  }
  if (renderedMetaDesc !== rawMetaDesc && renderedMetaDesc) {
    jsGeneratedMetadata.push({ field: 'meta_description', raw: rawMetaDesc, rendered: renderedMetaDesc });
  }
  if (renderedCanonical !== rawCanonical && renderedCanonical) {
    jsGeneratedMetadata.push({ field: 'canonical', raw: rawCanonical, rendered: renderedCanonical });
  }

  const rawLinksSet = new Set(rawLinks);
  renderedLinks.forEach(link => {
    if (!rawLinksSet.has(link)) {
      jsGeneratedLinks.push(link);
    }
  });

  if (rawWordCount < 50 && renderedWordCount >= 100) {
    jsGeneratedContent = true;
    contentMissingFromRaw = true;
  }

  const jsGeneratedNoindex = !rawRobots.toLowerCase().includes('noindex') && renderedRobots.toLowerCase().includes('noindex');

  return {
    renderingMode,
    isSpa: hasClientRouter,
    framework: isNext ? 'Next.js' : isNuxt ? 'Nuxt.js' : isReact ? 'React' : isVite ? 'Vite' : 'Standard HTML',
    raw: {
      title: rawTitle,
      metaDescription: rawMetaDesc,
      canonical: rawCanonical,
      robots: rawRobots,
      wordCount: rawWordCount,
      linksCount: rawLinks.length
    },
    rendered: {
      title: renderedTitle,
      metaDescription: renderedMetaDesc,
      canonical: renderedCanonical,
      robots: renderedRobots,
      wordCount: renderedWordCount,
      linksCount: renderedLinks.length
    },
    comparison: {
      jsGeneratedContent,
      contentMissingFromRaw,
      jsGeneratedLinksCount: jsGeneratedLinks.length,
      jsGeneratedLinks: jsGeneratedLinks.slice(0, 10),
      jsGeneratedMetadata,
      jsGeneratedNoindex,
      wordCountDifference: renderedWordCount - rawWordCount,
      renderingSafe: !jsGeneratedNoindex && !contentMissingFromRaw
    }
  };
}

module.exports = {
  compareRawVsRendered,
  isPuppeteerAvailable
};
