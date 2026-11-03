const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'services', 'issueEngine.js');
let content = fs.readFileSync(filePath, 'utf8');

const target = `    // ── 1. HTTP Status & Connection Issues ──────────────────────────────────
    if (page.http_status === 0 || !page.http_status) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'PAGE_UNREACHABLE',
        title: 'Page unreachable — connection failed',
        description: \`Could not establish HTTP connection to: \${url}\`,
        severity: 'critical',
        impact: 'Search engines cannot crawl or index this page. It will be completely excluded from search results.',
        recommendation: 'Verify the server is running, check DNS records, firewall rules, and SSL configuration.',
        current: 'Status: 0 (connection failed)',
        recommended: 'HTTP 200 OK'
      });
      continue;
    }

    if (page.http_status >= 500) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'SERVER_ERROR_5XX',
        title: \`Server Error (HTTP \${page.http_status})\`,
        description: \`Server responded with \${page.http_status} on: \${url}\`,
        severity: 'critical',
        impact: 'Persistent 5xx errors drain crawl budget and lead search engines to de-index affected URLs.',
        recommendation: 'Inspect backend error logs (Node/PHP/Nginx/Apache), verify database connectivity and memory limits.',
        current: \`HTTP \${page.http_status}\`,
        recommended: 'HTTP 200 OK'
      });
      continue;
    }

    if (page.http_status === 404) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'PAGE_NOT_FOUND_404',
        title: 'Page returns 404 Not Found',
        description: \`Broken URL linked internally or crawled: \${url}\`,
        severity: 'high',
        impact: 'Broken pages erode crawl budget, harm user trust, and waste internal link equity.',
        recommendation: 'Restore the page content, implement a 301 permanent redirect to a relevant page, or update internal links.',
        current: 'HTTP 404 Not Found',
        recommended: 'HTTP 200 OK or 301 Redirect'
      });
      continue;
    }

    if (page.http_status >= 400) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'CLIENT_ERROR_4XX',
        title: \`Client Error (HTTP \${page.http_status})\`,
        description: \`HTTP \${page.http_status} error on: \${url}\`,
        severity: 'high',
        impact: 'Prevents indexing and degrades crawler efficiency.',
        recommendation: 'Resolve authentication or authorization blocks, or remove invalid internal links.',
        current: \`HTTP \${page.http_status}\`,
        recommended: 'HTTP 200 OK'
      });
      continue;
    }`;

const replacement = `    // ── 1. HTTP Status & Crawl Diagnostic Classification ─────────────────────

    // 1.A Robots.txt Disallowed (crawler respected robots.txt)
    if (page.status === 'robots_blocked' || page.indexability_reason === 'Blocked by robots.txt' || page.indexability_reason === 'Disallowed by robots.txt') {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'ROBOTS_TXT_DISALLOWED',
        title: 'Page disallowed by robots.txt',
        description: \`Page crawl omitted in compliance with robots.txt directive: \${url}\`,
        severity: 'info',
        impact: 'Search engine crawlers respecting robots.txt will skip crawling this page. If this page is intended for indexing, update robots.txt rules.',
        recommendation: 'Verify if this page is meant to be hidden from search engines. If public and important, adjust robots.txt Disallow directives.',
        current: 'Disallowed by robots.txt',
        recommended: 'Allow in robots.txt if indexing is intended'
      });
      continue;
    }

    // 1.B Pages not attempted or discovered but not crawled (budget/queue cap reached)
    if (page.status === 'pending' || page.status === 'queued' || page.status === 'discovered') {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'PAGE_NOT_ATTEMPTED',
        title: 'Discovered URL not crawled',
        description: \`URL was discovered in link graph but was not crawled before the crawl budget limit or stopping point: \${url}\`,
        severity: 'info',
        impact: 'Crawl diagnostic: this page was not analyzed during this audit run.',
        recommendation: 'Increase max crawl pages if comprehensive site-wide coverage is required.',
        current: 'Not crawled (queue limit reached)',
        recommended: 'Crawl with higher page quota'
      });
      continue;
    }

    // 1.C Access Denied / Access Controls / Bot Challenge (401, 403, 429)
    if (page.http_status === 403 || page.http_status === 401) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: \`ACCESS_DENIED_HTTP_\${page.http_status}\`,
        title: \`Access restricted (HTTP \${page.http_status})\`,
        description: \`Server returned HTTP \${page.http_status} on: \${url}. Access was denied by authorization rules or bot/firewall policy.\`,
        severity: 'high',
        impact: 'Search crawlers and users without credentials cannot access this page. May lead to de-indexing.',
        recommendation: 'Ensure public pages do not require authentication and that automated crawlers are not mistakenly firewalled.',
        current: \`HTTP \${page.http_status}\`,
        recommended: 'HTTP 200 OK for public pages'
      });
      continue;
    }

    if (page.http_status === 429) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'RATE_LIMITED_429',
        title: 'Crawler rate limited (HTTP 429)',
        description: \`Target server responded with HTTP 429 Too Many Requests on: \${url}.\`,
        severity: 'medium',
        impact: 'Aggressive crawling triggered rate limiting. Search engines encountering 429 may reduce crawl speed.',
        recommendation: 'Configure appropriate crawl-delay in robots.txt and reduce concurrent crawler requests.',
        current: 'HTTP 429 Too Many Requests',
        recommended: 'HTTP 200 OK with adequate rate limits'
      });
      continue;
    }

    // 1.D Timeouts (HTTP 408 or explicit timeout status)
    if (page.http_status === 408 || page.status === 'timeout' || (page.indexability_reason && /timeout/i.test(page.indexability_reason))) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'CRAWL_TIMEOUT',
        title: 'Request timed out (HTTP 408 / Timeout)',
        description: \`Connection timed out while fetching: \${url}. Server took too long to respond.\`,
        severity: 'medium',
        impact: 'Slow response times can cause search engines to abandon page fetching and deplete crawl budget.',
        recommendation: 'Investigate slow database queries, backend latency, CDN caching, and server load.',
        current: 'Timeout (>10000ms)',
        recommended: 'Response under 1000ms'
      });
      continue;
    }

    // 1.E Confirmed Server Errors (5xx)
    if (page.http_status >= 500) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'SERVER_ERROR_5XX',
        title: \`Server Error (HTTP \${page.http_status})\`,
        description: \`Server responded with \${page.http_status} on: \${url}\`,
        severity: 'critical',
        impact: 'Persistent 5xx errors drain crawl budget and lead search engines to de-index affected URLs.',
        recommendation: 'Inspect backend error logs (Node/PHP/Nginx/Apache), verify database connectivity and memory limits.',
        current: \`HTTP \${page.http_status}\`,
        recommended: 'HTTP 200 OK'
      });
      continue;
    }

    // 1.F Confirmed Broken Page (404 / 410)
    if (page.http_status === 404 || page.http_status === 410) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: page.http_status === 410 ? 'PAGE_GONE_410' : 'PAGE_NOT_FOUND_404',
        title: \`Page returns HTTP \${page.http_status} (\${page.http_status === 410 ? 'Gone' : 'Not Found'})\`,
        description: \`Broken URL linked internally or crawled: \${url}\`,
        severity: 'high',
        impact: 'Broken pages erode crawl budget, harm user trust, and waste internal link equity.',
        recommendation: 'Restore the page content, implement a 301 permanent redirect to a relevant page, or update internal links.',
        current: \`HTTP \${page.http_status}\`,
        recommended: 'HTTP 200 OK or 301 Redirect'
      });
      continue;
    }

    // 1.G Other Client Errors (4xx)
    if (page.http_status >= 400) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'CLIENT_ERROR_4XX',
        title: \`Client Error (HTTP \${page.http_status})\`,
        description: \`HTTP \${page.http_status} error on: \${url}\`,
        severity: 'medium',
        impact: 'Client errors prevent indexing and degrade crawler efficiency.',
        recommendation: 'Verify the URL structure and server configuration for this path.',
        current: \`HTTP \${page.http_status}\`,
        recommended: 'HTTP 200 OK'
      });
      continue;
    }

    // 1.H Genuine Connection / Network Failures (Status 0 with confirmed network failure)
    if (page.http_status === 0 || page.status === 'connection_error') {
      const isSeed = (page.crawl_depth === 0);
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'CONNECTION_FAILED',
        title: isSeed ? 'Target host connection failed (Status 0)' : 'Page connection failed (Status 0)',
        description: \`Could not establish network connection to: \${url}. \${page.indexability_reason || 'DNS failure, connection refused, or SSL handshake error.'}\`,
        severity: isSeed ? 'critical' : 'high',
        impact: 'Search engines and users cannot establish a connection to this host.',
        recommendation: 'Verify DNS A/AAAA records, server port availability, firewall ingress, and SSL certificate validity.',
        current: 'Status 0 (Network error)',
        recommended: 'HTTP 200 OK'
      });
      continue;
    }

    // 1.I Unverified / Incomplete crawl status (http_status is null without confirmed error)
    if (page.http_status === null || page.http_status === undefined) {
      createIssue(db, auditId, pid, {
        category: 'technical', code: 'CRAWL_STATUS_UNVERIFIED',
        title: 'Crawl status unverified',
        description: \`HTTP status could not be verified for: \${url}. Fetch was incomplete or dropped by target.\`,
        severity: 'low',
        impact: 'Crawl diagnostic: this page could not be fully verified during the audit.',
        recommendation: 'Check server logs for dropped connections or run a targeted single-page re-audit.',
        current: 'Status: Unverified (null)',
        recommended: 'HTTP 200 OK'
      });
      continue;
    }`;

// Normalize both strings to LF for matching
const normContent = content.replace(/\r\n/g, '\n');
const normTarget = target.replace(/\r\n/g, '\n');
const normReplacement = replacement.replace(/\r\n/g, '\n');

if (!normContent.includes(normTarget)) {
  console.error('Target not found in issueEngine.js');
  process.exit(1);
}

const updated = normContent.replace(normTarget, normReplacement);
// Preserve CRLF if original had CRLF
const finalContent = content.includes('\r\n') ? updated.replace(/\n/g, '\r\n') : updated;
fs.writeFileSync(filePath, finalContent, 'utf8');
console.log('Successfully updated services/issueEngine.js');

