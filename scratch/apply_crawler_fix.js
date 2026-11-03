const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'services', 'crawler.js');
let content = fs.readFileSync(filePath, 'utf8');

// Target 1: crawlSinglePage update page record
const target1 = `    db.prepare(\`UPDATE audit_pages SET
      http_status = ?, response_time = ?, redirect_url = ?, content_type = ?,
      redirect_chain = ?, redirect_hops = ?, is_redirect_loop = ?,
      url_params_count = ?, has_tracking_params = ?, status = 'fetched'
      WHERE id = ?\`).run(
      result.status, result.responseTime,
      result.finalUrl !== item.url ? result.finalUrl : null,
      result.contentType, JSON.stringify(result.redirectChain || []),
      result.redirectHops || 0, result.isRedirectLoop ? 1 : 0,
      urlParamsCount, hasTrackingParams,
      pageId
    );
  } catch {}

  // ── Parse HTML ────────────────────────────────────────────────────────────
  if (!result.data || typeof result.data !== 'string' ||
      !result.contentType.includes('html')) {
    db.prepare('UPDATE audit_pages SET status = ? WHERE id = ?').run('analyzed', pageId);
    return;
  }`;

const replacement1 = `    let pageStatus = 'fetched';
    let pageIndexable = null;
    let pageIndexReason = null;

    if (result.status === 404 || result.status === 410) {
      pageStatus = 'not_found';
      pageIndexable = 0;
      pageIndexReason = \`HTTP \${result.status} Not Found\`;
    } else if (result.status === 403 || result.status === 401) {
      pageStatus = 'access_denied';
      pageIndexable = 0;
      pageIndexReason = \`HTTP \${result.status} Access Denied\`;
    } else if (result.status === 429) {
      pageStatus = 'rate_limited';
      pageIndexable = null;
      pageIndexReason = 'Unknown — rate limited (HTTP 429)';
    } else if (result.status === 408) {
      pageStatus = 'timeout';
      pageIndexable = null;
      pageIndexReason = 'Unknown — request timed out';
    } else if (result.status === 0) {
      pageStatus = 'connection_error';
      pageIndexable = null;
      pageIndexReason = \`Unknown — connection failed (\${result.error || 'network error'})\`;
    } else if (result.status >= 500) {
      pageStatus = 'server_error';
      pageIndexable = null;
      pageIndexReason = \`Unknown — server error (HTTP \${result.status})\`;
    }

    db.prepare(\`UPDATE audit_pages SET
      http_status = ?, response_time = ?, redirect_url = ?, content_type = ?,
      redirect_chain = ?, redirect_hops = ?, is_redirect_loop = ?,
      url_params_count = ?, has_tracking_params = ?, status = ?,
      is_indexable = ?, indexability_reason = ?
      WHERE id = ?\`).run(
      result.status, result.responseTime,
      result.finalUrl !== item.url ? result.finalUrl : null,
      result.contentType, JSON.stringify(result.redirectChain || []),
      result.redirectHops || 0, result.isRedirectLoop ? 1 : 0,
      urlParamsCount, hasTrackingParams,
      pageStatus, pageIndexable, pageIndexReason,
      pageId
    );
  } catch {}

  // ── Parse HTML ────────────────────────────────────────────────────────────
  if (!result.data || typeof result.data !== 'string' ||
      !result.contentType.includes('html')) {
    // If response was not HTML or had no data, do not overwrite failure status to 'analyzed'
    return;
  }`;

// Target 2: Stage 10 finalization status
const target2 = `    const finalStatus = isPartial ? 'partial' : 'completed';
    const finalStage  = isPartial ? 'Partial Audit Complete' : 'Audit Complete';
    const finalMsg    = isPartial
      ? \`Crawl limit (\${maxPages} pages) reached. \${queue ? queue.length : 0} URLs discovered but not crawled.\`
      : 'All crawl stages, scoring, and diagnostics finished successfully';

    const discoveredCount = Math.max(visited.size, pageCount);
    const analyzedCount = pageCount;
    const skippedCount = Math.max(0, discoveredCount - analyzedCount);`;

const replacement2 = `    const allCrawlPages = db.prepare('SELECT status, http_status FROM audit_pages WHERE audit_id = ?').all(auditId);
    const usableCrawlPages = allCrawlPages.filter(p => p.http_status >= 200 && p.http_status < 400 && p.status === 'analyzed');
    const robotsBlockedCount = allCrawlPages.filter(p => p.status === 'robots_blocked').length;
    const accessDeniedCount = allCrawlPages.filter(p => p.http_status === 403 || p.http_status === 401 || p.http_status === 429).length;
    const connErrorCount = allCrawlPages.filter(p => p.http_status === 0 || p.http_status === 408 || p.status === 'connection_error' || p.status === 'timeout').length;

    let finalStatus = isPartial ? 'partial' : 'completed';
    let finalStage  = isPartial ? 'Partial Audit Complete' : 'Audit Complete';
    let finalMsg    = isPartial
      ? \`Crawl limit (\${maxPages} pages) reached. \${queue ? queue.length : 0} URLs discovered but not crawled.\`
      : 'All crawl stages, scoring, and diagnostics finished successfully';

    if (usableCrawlPages.length === 0 && allCrawlPages.length > 0) {
      if (robotsBlockedCount > 0 || accessDeniedCount > 0) {
        finalStatus = 'blocked';
        finalStage  = 'Crawl Blocked by Target';
        finalMsg    = robotsBlockedCount > 0
          ? \`All \${allCrawlPages.length} discovered pages were disallowed by target robots.txt. SEO health score unavailable.\`
          : \`Target server denied crawler access (HTTP 403/429/Access Controls). SEO health score unavailable.\`;
      } else if (connErrorCount > 0) {
        finalStatus = 'failed';
        finalStage  = 'Host Unreachable / Connection Failed';
        finalMsg    = \`Could not establish network connection to target host or requests timed out. SEO health score unavailable.\`;
      } else {
        finalStatus = 'partial';
        finalStage  = 'Insufficient Usable Data';
        finalMsg    = \`Crawl completed with 0 usable HTML pages. SEO health score unavailable.\`;
      }
    } else if (usableCrawlPages.length > 0 && isPartial) {
      finalStatus = 'partial';
      finalStage  = 'Partial Crawl Complete';
      finalMsg    = \`Crawl limit (\${maxPages} pages) reached. Scored on \${usableCrawlPages.length} analyzed pages (provisional score).\`;
    }

    const discoveredCount = Math.max(visited.size, pageCount);
    const analyzedCount = usableCrawlPages.length > 0 ? usableCrawlPages.length : pageCount;
    const skippedCount = Math.max(0, discoveredCount - analyzedCount);`;

// Normalize line endings
const normContent = content.replace(/\r\n/g, '\n');
const normT1 = target1.replace(/\r\n/g, '\n');
const normR1 = replacement1.replace(/\r\n/g, '\n');
const normT2 = target2.replace(/\r\n/g, '\n');
const normR2 = replacement2.replace(/\r\n/g, '\n');

if (!normContent.includes(normT1)) {
  console.error('Target 1 not found in crawler.js');
  process.exit(1);
}
if (!normContent.includes(normT2)) {
  console.error('Target 2 not found in crawler.js');
  process.exit(1);
}

let updated = normContent.replace(normT1, normR1);
updated = updated.replace(normT2, normR2);

const finalContent = content.includes('\r\n') ? updated.replace(/\n/g, '\r\n') : updated;
fs.writeFileSync(filePath, finalContent, 'utf8');
console.log('Successfully updated services/crawler.js');

