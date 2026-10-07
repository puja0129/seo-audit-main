'use strict';

// Test orphan logic against the 6 required scenarios
function testOrphanScenarios() {
  const linkedTargets = new Set(['http://example.com/linked-page']);

  const testPages = [
    // 1. Sitemap page with zero inbound links
    { id: 1, url: 'http://example.com/sitemap-orphan', page_type: 'page', is_in_sitemap: 1, word_count: 500, is_indexable: 1, crawl_depth: 1, http_status: 200 },
    // 2. Page with one inbound link
    { id: 2, url: 'http://example.com/linked-page', page_type: 'page', is_in_sitemap: 1, word_count: 500, is_indexable: 1, crawl_depth: 1, http_status: 200 },
    // 3. Page not present in sitemap with zero inbound links
    { id: 3, url: 'http://example.com/non-sitemap-orphan', page_type: 'page', is_in_sitemap: 0, word_count: 500, is_indexable: 1, crawl_depth: 2, http_status: 200 },
    // 4. Non-indexable page with zero inbound links
    { id: 4, url: 'http://example.com/noindex-orphan', page_type: 'page', is_in_sitemap: 0, word_count: 500, is_indexable: 0, crawl_depth: 2, http_status: 200 },
    // 5. Content-rich orphan (>250 words)
    { id: 5, url: 'http://example.com/rich-orphan', page_type: 'page', is_in_sitemap: 1, word_count: 1200, is_indexable: 1, crawl_depth: 1, http_status: 200 },
    // 6. Empty/thin orphan (<250 words)
    { id: 6, url: 'http://example.com/thin-orphan', page_type: 'page', is_in_sitemap: 1, word_count: 80, is_indexable: 1, crawl_depth: 1, http_status: 200 },
  ];

  const results = [];
  for (const p of testPages) {
    if (p.page_type !== 'homepage' && !linkedTargets.has(p.url)) {
      const isSitemapOnly = p.is_in_sitemap === 1;
      const isHighValue = (p.is_indexable === 1 || p.is_indexable === null) && (p.word_count || 0) > 250;
      const severity = isHighValue ? 'high' : 'medium';
      const code = isSitemapOnly ? 'ORPHAN_SITEMAP_PAGE' : 'ORPHAN_PAGE';
      results.push({ url: p.url, isOrphan: true, code, severity, isHighValue });
    } else {
      results.push({ url: p.url, isOrphan: false });
    }
  }

  console.log('Orphan detection test results:');
  console.log(JSON.stringify(results, null, 2));
}

testOrphanScenarios();
