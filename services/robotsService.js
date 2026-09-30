const axios = require('axios');
const robotsParser = require('robots-parser');
const { getDB } = require('../database/init');
const { URL } = require('url');

async function analyzeRobots(auditId, baseUrl, timeout = 15000) {
  const db = getDB();
  const origin = new URL(baseUrl).origin;
  const robotsUrl = `${origin}/robots.txt`;

  const result = {
    audit_id: auditId,
    robots_url: robotsUrl,
    exists: 0,
    accessible: 0,
    http_status: null,
    raw_content: null,
    sitemap_declared: null,
    disallowed_paths: '[]',
    allowed_paths: '[]',
    issues: '[]',
    recommendations: '[]'
  };

  const issues = [];
  const recommendations = [];
  let urlsList = [];

  try {
    const resp = await axios.get(robotsUrl, {
      timeout,
      headers: { 'User-Agent': 'SEOAuditBot/1.0' },
      validateStatus: () => true,
      maxContentLength: 512 * 1024
    });

    result.http_status = resp.status;

    if (resp.status === 200) {
      result.exists = 1;
      result.accessible = 1;
      result.raw_content = typeof resp.data === 'string' ? resp.data : String(resp.data);

      const lines = result.raw_content.split('\n').map(l => l.trim());
      const disallowed = [];
      const allowed = [];
      const sitemaps = [];
      let currentAgent = null;

      for (const line of lines) {
        if (line.startsWith('#') || !line) continue;
        const [directive, ...rest] = line.split(':');
        const value = rest.join(':').trim();

        switch (directive.toLowerCase()) {
          case 'user-agent': currentAgent = value; break;
          case 'disallow':
            if (value) disallowed.push({ agent: currentAgent, path: value });
            break;
          case 'allow':
            if (value) allowed.push({ agent: currentAgent, path: value });
            break;
          case 'sitemap':
            if (value) sitemaps.push(value);
            break;
        }
      }

      result.disallowed_paths = JSON.stringify(disallowed);
      result.allowed_paths = JSON.stringify(allowed);

      if (sitemaps.length > 0) {
        result.sitemap_declared = sitemaps.join(',');
      } else {
        issues.push({ severity: 'medium', text: 'No Sitemap directive found in robots.txt' });
        recommendations.push('Add Sitemap directive: Sitemap: https://yourdomain.com/sitemap.xml');
      }

      // Check for blocked important paths
      const importantPaths = ['/', '/about', '/contact', '/services', '/products', '/blog'];
      const parser = robotsParser(robotsUrl, result.raw_content);

      for (const path of importantPaths) {
        if (!parser.isAllowed(`${origin}${path}`, '*')) {
          issues.push({ severity: 'high', text: `Important path blocked: ${path}` });
        }
      }

      // Check if CSS/JS is blocked
      if (disallowed.some(d => d.path.includes('.css') || d.path.includes('.js') || d.path.includes('/wp-content/'))) {
        issues.push({ severity: 'medium', text: 'CSS/JS resources may be blocked — Google needs these for rendering' });
      }

    } else if (resp.status === 404) {
      result.exists = 0;
      issues.push({ severity: 'medium', text: 'robots.txt not found (404)' });
      recommendations.push('Create a robots.txt file at the root of your domain.');
    } else {
      issues.push({ severity: 'medium', text: `robots.txt returned unexpected status: ${resp.status}` });
    }
  } catch (err) {
    issues.push({ severity: 'low', text: `Could not fetch robots.txt: ${err.message}` });
  }

  result.issues = JSON.stringify(issues);
  result.recommendations = JSON.stringify(recommendations);

  db.prepare(`INSERT OR REPLACE INTO robots_results
    (audit_id, robots_url, exists, accessible, http_status, raw_content, sitemap_declared, disallowed_paths, allowed_paths, issues, recommendations)
    VALUES (@audit_id, @robots_url, @exists, @accessible, @http_status, @raw_content, @sitemap_declared, @disallowed_paths, @allowed_paths, @issues, @recommendations)
  `).run(result);

  return result;
}

module.exports = { analyzeRobots };
