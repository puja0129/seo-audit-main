const http = require('http');
const url = require('url');

const PORT = 4000;

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);
  const path = parsed.pathname;

  // Set default HTML headers
  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  // Robots.txt
  if (path === '/robots.txt') {
    res.setHeader('Content-Type', 'text/plain');
    res.end(`User-agent: *\nDisallow: /blocked-by-robots/\nSitemap: http://localhost:${PORT}/sitemap.xml\n`);
    return;
  }

  // Sitemap.xml
  if (path === '/sitemap.xml') {
    res.setHeader('Content-Type', 'application/xml');
    res.end(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>http://localhost:${PORT}/</loc><lastmod>2026-10-01</lastmod></url>
  <url><loc>http://localhost:${PORT}/valid-schema</loc><lastmod>2026-10-01</lastmod></url>
  <url><loc>http://localhost:${PORT}/orphan-page</loc><lastmod>2026-10-01</lastmod></url>
  <url><loc>http://localhost:${PORT}/sitemap-dead-404</loc><lastmod>2026-10-01</lastmod></url>
</urlset>`);
    return;
  }

  // 404 handlers
  if (path === '/this-page-does-not-exist-404' || path === '/sitemap-dead-404') {
    res.statusCode = 404;
    res.end('<!DOCTYPE html><html><head><title>404 Not Found</title></head><body><h1>404 Not Found</h1></body></html>');
    return;
  }

  // Redirects
  if (path === '/redirect-301') {
    res.statusCode = 301;
    res.setHeader('Location', '/redirect-target');
    res.end();
    return;
  }
  if (path === '/redirect-302') {
    res.statusCode = 302;
    res.setHeader('Location', '/redirect-target');
    res.end();
    return;
  }
  if (path === '/redirect-chain-1') {
    res.statusCode = 301;
    res.setHeader('Location', '/redirect-chain-2');
    res.end();
    return;
  }
  if (path === '/redirect-chain-2') {
    res.statusCode = 301;
    res.setHeader('Location', '/redirect-target');
    res.end();
    return;
  }
  if (path === '/redirect-target') {
    res.end('<!DOCTYPE html><html><head><title>Redirect Destination</title><meta name="description" content="Destination target for 301 redirect test."></head><body><h1>Redirect Target</h1><p>Reached destination successfully.</p></body></html>');
    return;
  }

  // Home Page (hub linking to all test pages)
  if (path === '/') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Vortex Aziel Controlled Test Suite Ground Truth Site</title>
  <meta name="description" content="Authoritative benchmark site engineered for comprehensive SEO crawler verification.">
  <link rel="canonical" href="http://localhost:${PORT}/">
</head>
<body>
  <h1>Controlled SEO Test Suite Master Hub</h1>
  <p>This master site exposes strictly controlled ground-truth SEO defects to calculate detection precision.</p>
  <ul>
    <li><a href="/missing-title">Missing Title Page</a></li>
    <li><a href="/duplicate-title-1">Duplicate Title Page 1</a></li>
    <li><a href="/duplicate-title-2">Duplicate Title Page 2</a></li>
    <li><a href="/missing-desc">Missing Description Page</a></li>
    <li><a href="/duplicate-desc-1">Duplicate Description Page 1</a></li>
    <li><a href="/duplicate-desc-2">Duplicate Description Page 2</a></li>
    <li><a href="/missing-h1">Missing H1 Heading</a></li>
    <li><a href="/multiple-h1">Multiple H1 Headings</a></li>
    <li><a href="/broken-internal">Broken Internal Link Trigger</a></li>
    <li><a href="/redirect-301">301 Permanent Redirect</a></li>
    <li><a href="/redirect-302">302 Temporary Redirect</a></li>
    <li><a href="/redirect-chain-1">Redirect Chain Test</a></li>
    <li><a href="/canonical-conflict">Canonical Conflict Test</a></li>
    <li><a href="/thin-content">Thin Content Page</a></li>
    <li><a href="/duplicate-content-1">Duplicate Body Text 1</a></li>
    <li><a href="/duplicate-content-2">Duplicate Body Text 2</a></li>
    <li><a href="/missing-img-alt">Missing Image Alt Tag</a></li>
    <li><a href="/valid-schema">Valid JSON-LD Schema</a></li>
    <li><a href="/invalid-schema">Invalid Malformed Schema</a></li>
    <li><a href="/noindex-page">Noindex Tag Page</a></li>
    <li><a href="/blocked-by-robots/secret">Robots Blocked Target</a></li>
  </ul>
</body>
</html>`);
    return;
  }

  // 1. Missing Title
  if (path === '/missing-title') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="description" content="This page deliberately lacks a title tag for test verification.">
</head>
<body>
  <h1>Page Lacking Title Tag</h1>
  <p>The title tag is completely missing from the head section of this document.</p>
</body>
</html>`);
    return;
  }

  // 2. Duplicate Titles
  if (path === '/duplicate-title-1' || path === '/duplicate-title-2') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Identical Duplicate Title For Both Pages 123456</title>
  <meta name="description" content="Description on duplicate title test page with sufficient length for testing.">
</head>
<body>
  <h1>Duplicate Title Test: ${path}</h1>
  <p>Both duplicate title pages share the exact same title string.</p>
</body>
</html>`);
    return;
  }

  // 3. Missing Description
  if (path === '/missing-desc') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Page Without Meta Description Tag</title>
</head>
<body>
  <h1>Missing Meta Description</h1>
  <p>This page has a title tag but lacks any meta description tag.</p>
</body>
</html>`);
    return;
  }

  // 4. Duplicate Descriptions
  if (path === '/duplicate-desc-1' || path === '/duplicate-desc-2') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Unique Title for Page ${path}</title>
  <meta name="description" content="This exact meta description is duplicated verbatim across two separate test URLs.">
</head>
<body>
  <h1>Duplicate Description Test: ${path}</h1>
  <p>Testing duplicate description detection.</p>
</body>
</html>`);
    return;
  }

  // 5. Missing H1
  if (path === '/missing-h1') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Page Lacking Any H1 Heading Tag</title>
  <meta name="description" content="This test page has no H1 tag, only H2 and H3 tags.">
</head>
<body>
  <h2>This is an H2 heading</h2>
  <h3>This is an H3 heading</h3>
  <p>No H1 element is present anywhere in this document.</p>
</body>
</html>`);
    return;
  }

  // 6. Multiple H1
  if (path === '/multiple-h1') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Page With Multiple H1 Heading Elements</title>
  <meta name="description" content="This page contains multiple H1 elements in violation of SEO single-H1 guidelines.">
</head>
<body>
  <h1>First Primary Heading</h1>
  <p>Some intermediate paragraph copy.</p>
  <h1>Second Primary Heading</h1>
</body>
</html>`);
    return;
  }

  // 7. Broken Internal Link
  if (path === '/broken-internal') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Page Hosting Broken Internal Link Reference</title>
  <meta name="description" content="This page links directly to a 404 endpoint.">
</head>
<body>
  <h1>Broken Internal Link Container</h1>
  <a href="/this-page-does-not-exist-404">Dead Link Click Here</a>
</body>
</html>`);
    return;
  }

  // 8. Canonical Conflict
  if (path === '/canonical-conflict') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Canonical Conflict Ground Truth Page</title>
  <meta name="description" content="Page with canonical conflict and noindex directive.">
  <link rel="canonical" href="http://localhost:${PORT}/completely-different-url">
  <meta name="robots" content="noindex, follow">
</head>
<body>
  <h1>Canonical Conflict</h1>
  <p>This page specifies noindex while having a canonical link tag.</p>
</body>
</html>`);
    return;
  }

  // 9. Thin Content
  if (path === '/thin-content') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Thin Low Word Count Page</title>
  <meta name="description" content="Page with very few words.">
</head>
<body>
  <h1>Thin</h1>
  <p>Only eight words in this entire article body.</p>
</body>
</html>`);
    return;
  }

  // 10. Duplicate Content
  if (path === '/duplicate-content-1' || path === '/duplicate-content-2') {
    const identicalText = `Vortex Aziel enterprise search engine optimization verification requires reproducible data integrity. Every algorithm must accurately measure semantic distance, entity graphs, canonical chains, crawl depth, and robots directives without fabricated metrics or artificial assertions.`;
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Duplicate Body Content Test Page ${path}</title>
  <meta name="description" content="Testing near-duplicate body content detection for ${path}.">
</head>
<body>
  <h1>Duplicate Body Content Header ${path}</h1>
  <p>${identicalText}</p>
  <p>${identicalText}</p>
</body>
</html>`);
    return;
  }

  // 11. Missing Image Alt
  if (path === '/missing-img-alt') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Page With Image Missing Alt Attribute</title>
  <meta name="description" content="Testing image accessibility without alt text.">
</head>
<body>
  <h1>Image Alt Test</h1>
  <img src="/sample.png">
  <img src="/sample2.png" alt="Valid descriptive alt text">
</body>
</html>`);
    return;
  }

  // 12. Valid Schema
  if (path === '/valid-schema') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Valid JSON-LD Structured Data Page</title>
  <meta name="description" content="Page featuring full valid Schema.org JSON-LD annotations.">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "Vortex Aziel Verification Lab",
    "url": "http://localhost:${PORT}"
  }
  </script>
</head>
<body>
  <h1>Valid Schema Page</h1>
  <p>Structured data is valid and machine readable.</p>
</body>
</html>`);
    return;
  }

  // 13. Invalid Schema
  if (path === '/invalid-schema') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Invalid Malformed Schema Page</title>
  <meta name="description" content="Page with broken unparseable JSON-LD syntax.">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "Unterminated String
  }
  </script>
</head>
<body>
  <h1>Broken Schema Page</h1>
  <p>JSON-LD contains unescaped newline and syntax error.</p>
</body>
</html>`);
    return;
  }

  // 14. Noindex Page
  if (path === '/noindex-page') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Noindex Directive Test Page</title>
  <meta name="robots" content="noindex, nofollow">
</head>
<body>
  <h1>Noindex Page</h1>
  <p>Search engines should not index this URL.</p>
</body>
</html>`);
    return;
  }

  // 15. Robots blocked
  if (path === '/blocked-by-robots/secret') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Robots Blocked Sensitive Document</title>
</head>
<body>
  <h1>Disallowed Area</h1>
  <p>This URL is disallowed in robots.txt.</p>
</body>
</html>`);
    return;
  }

  // 16. Orphan Page (reachable via sitemap only)
  if (path === '/orphan-page') {
    res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Orphan Page Linked Exclusively In Sitemap</title>
  <meta name="description" content="This page has zero inbound internal links from other HTML documents.">
</head>
<body>
  <h1>Orphan Document</h1>
  <p>Linked only in sitemap.xml, no internal HTML links point here.</p>
</body>
</html>`);
    return;
  }

  // Default fallback
  res.statusCode = 404;
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[TEST SITE] Controlled ground-truth test server running at http://127.0.0.1:${PORT}`);
});
