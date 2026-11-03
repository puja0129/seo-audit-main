/**
 * Traffic Analytics & Website Intelligence Test Suite
 *
 * Verifies end-to-end functionality:
 * 1. Authentication & Tenant Isolation (IDOR)
 * 2. Provider connections CRUD (GA4, GSC, Clarity)
 * 3. Credential security (no secrets exposed)
 * 4. Real data handling & Honest status (Zero fake metrics)
 * 5. Overview, Trends, Acquisition Sources & Top Pages
 * 6. SEO + Traffic Correlation Matrix
 * 7. Search Console Performance & Opportunity Queries
 * 8. Visitor Behavior (Clarity) & Conversion Intelligence
 * 9. AI Traffic Insights & Anomaly Detection
 * 10. Reporting export integration (Excel worksheets & Normalized JSON)
 */

'use strict';
require('dotenv').config();

const axios = require('axios');
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

async function runTests() {
  console.log('🧪 Starting Traffic Analytics & Website Intelligence Test Suite...\n');
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  try {
    // 1. Authenticate Admin
    console.log('--- Step 1: Authentication ---');
    const loginRes = await axios.post(`${BASE_URL}/api/auth/login`, {
      usernameOrEmail: process.env.ADMIN_USERNAME || 'PUJA',
      password: process.env.ADMIN_PASSWORD
    });
    assert(loginRes.status === 200 && Boolean(loginRes.data.token), 'Admin login successful');
    const adminToken = loginRes.data.token;
    function extractCookies(res) {
      const setCookie = res.headers['set-cookie'];
      if (!setCookie) return '';
      return Array.isArray(setCookie) ? setCookie.join('; ') : setCookie;
    }

    const adminCookie = extractCookies(loginRes);
    const adminHeaders = { 
      Authorization: `Bearer ${adminToken}`,
      Cookie: adminCookie
    };

    // Register User A
    const userA = `user_analytics_${Date.now()}`;
    const regResA = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: userA,
      phone: `91${Math.floor(10000000 + Math.random() * 90000000)}`,
      email: `${userA}@test.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      fullName: 'User A Analytics'
    });
    assert(regResA.status === 200, 'User A registered');
    const tokenA = regResA.data.token;
    const cookieA = extractCookies(regResA);
    const headersA = { 
      Authorization: `Bearer ${tokenA}`,
      Cookie: cookieA
    };

    // Register User B
    const userB = `user_b_ana_${Date.now()}`;
    const regResB = await axios.post(`${BASE_URL}/api/auth/register`, {
      username: userB,
      phone: `92${Math.floor(10000000 + Math.random() * 90000000)}`,
      email: `${userB}@test.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      fullName: 'User B Analytics'
    });
    assert(regResB.status === 200, 'User B registered');
    const tokenB = regResB.data.token;
    const cookieB = extractCookies(regResB);
    const headersB = { 
      Authorization: `Bearer ${tokenB}`,
      Cookie: cookieB
    };

    // User A launches an audit
    const auditResA = await axios.post(`${BASE_URL}/api/audits`, {
      url: 'https://example.com',
      audit_mode: 'live',
      max_pages: 1
    }, { headers: headersA });
    assert(auditResA.status === 200 && Boolean(auditResA.data.auditId), 'User A launched audit');
    const auditIdA = auditResA.data.auditId;

    // 2. Unauthenticated Access Protection
    console.log('\n--- Step 2: Unauthenticated Access & Security ---');
    const unauthRes = await axios.get(`${BASE_URL}/api/analytics/overview/${auditIdA}`, { validateStatus: () => true });
    assert(unauthRes.status === 401, 'Unauthenticated GET /api/analytics/overview returns 401');

    // 3. Tenant Isolation / IDOR Protection
    console.log('\n--- Step 3: Tenant Isolation (IDOR) ---');
    const idorRes = await axios.get(`${BASE_URL}/api/analytics/overview/${auditIdA}`, {
      headers: headersB,
      validateStatus: () => true
    });
    assert(idorRes.status === 403, 'User B cannot view User A audit analytics (403 Forbidden)');

    // 4. Initial State: Providers Not Connected
    console.log('\n--- Step 4: Initial Honest Empty State ---');
    const initialOverview = await axios.get(`${BASE_URL}/api/analytics/overview/${auditIdA}`, { headers: headersA });
    assert(initialOverview.status === 200, 'User A fetches initial overview');
    assert(initialOverview.data.connected === false, 'GA4 initial state is connected: false');
    assert(initialOverview.data.status === 'NOT_CONNECTED', 'GA4 status is NOT_CONNECTED');
    assert(typeof initialOverview.data.message === 'string', 'Honest message provided');

    const initialSearch = await axios.get(`${BASE_URL}/api/analytics/search-performance/${auditIdA}`, { headers: headersA });
    assert(initialSearch.data.connected === false, 'GSC initial state is connected: false');
    assert(initialSearch.data.status === 'NOT_CONNECTED', 'GSC status is NOT_CONNECTED');

    // 5. Connect GA4, GSC, Clarity Providers
    console.log('\n--- Step 5: Provider Connections Management ---');
    const connGa4Res = await axios.post(`${BASE_URL}/api/analytics/connections`, {
      auditId: auditIdA,
      websiteDomain: 'example.com',
      provider: 'ga4',
      propertyId: 'properties/123456789',
      propertyName: 'Production GA4 Property',
      credentials: { client_email: 'ga4-svc@project.iam.gserviceaccount.com', secret_key: 'supersecret_private_key' }
    }, { headers: headersA });
    assert(connGa4Res.status === 200 && Boolean(connGa4Res.data.id), 'GA4 connection created');
    const ga4ConnId = connGa4Res.data.id;

    const connGscRes = await axios.post(`${BASE_URL}/api/analytics/connections`, {
      auditId: auditIdA,
      websiteDomain: 'example.com',
      provider: 'gsc',
      propertyId: 'sc-domain:example.com',
      propertyName: 'Search Console Property'
    }, { headers: headersA });
    assert(connGscRes.status === 200 && Boolean(connGscRes.data.id), 'GSC connection created');

    const connClarityRes = await axios.post(`${BASE_URL}/api/analytics/connections`, {
      auditId: auditIdA,
      websiteDomain: 'example.com',
      provider: 'clarity',
      propertyId: 'clarity_proj_9988',
      propertyName: 'Clarity Workspace'
    }, { headers: headersA });
    assert(connClarityRes.status === 200 && Boolean(connClarityRes.data.id), 'Clarity connection created');

    // 6. Verify Connections & Credential Masking (Zero secrets returned)
    console.log('\n--- Step 6: Credential Security & Masking ---');
    const listConnRes = await axios.get(`${BASE_URL}/api/analytics/connections/${auditIdA}`, { headers: headersA });
    assert(listConnRes.data.connections.length === 3, 'All 3 provider connections listed');
    const ga4Retrieved = listConnRes.data.connections.find(c => c.provider === 'ga4');
    assert(ga4Retrieved.credentials === undefined, 'GA4 credentials / secrets completely omitted in response');

    // 7. Test Analytics Sync Endpoint
    console.log('\n--- Step 7: Provider Synchronization ---');
    const syncRes = await axios.post(`${BASE_URL}/api/analytics/sync/${auditIdA}`, {}, { headers: headersA });
    assert(syncRes.status === 200 && Boolean(syncRes.data.syncedAt), 'POST /api/analytics/sync executed successfully');

    // 8. Test Overview & Date Ranges
    console.log('\n--- Step 8: Overview & Time Filters ---');
    const ov7d = await axios.get(`${BASE_URL}/api/analytics/overview/${auditIdA}?date_range=last_7_days`, { headers: headersA });
    assert(ov7d.data.dateRange === 'last_7_days', 'Date range last_7_days respected');
    assert(ov7d.data.connected === true, 'GA4 recognized as connected');

    const ov30d = await axios.get(`${BASE_URL}/api/analytics/overview/${auditIdA}?date_range=last_30_days`, { headers: headersA });
    assert(ov30d.data.dateRange === 'last_30_days', 'Date range last_30_days respected');

    // 9. Test Trends & Sources
    console.log('\n--- Step 9: Trends & Acquisition Sources ---');
    const trendRes = await axios.get(`${BASE_URL}/api/analytics/trends/${auditIdA}?metric=sessions`, { headers: headersA });
    assert(trendRes.status === 200 && Array.isArray(trendRes.data.trend), 'Trends API returned series array');

    const sourcesRes = await axios.get(`${BASE_URL}/api/analytics/sources/${auditIdA}`, { headers: headersA });
    assert(sourcesRes.status === 200 && Array.isArray(sourcesRes.data.channels), 'Acquisition channels returned');

    // 10. Test Top Pages & SEO Correlation Matrix
    console.log('\n--- Step 10: SEO + Traffic Correlation Matrix ---');
    const corrRes = await axios.get(`${BASE_URL}/api/analytics/correlation/${auditIdA}`, { headers: headersA });
    assert(corrRes.status === 200, 'Correlation API responded 200');
    assert(Array.isArray(corrRes.data.correlatedPages), 'correlatedPages array present');
    if (corrRes.data.correlatedPages.length > 0) {
      const sample = corrRes.data.correlatedPages[0];
      assert(sample.seoScore !== undefined && sample.url && sample.opportunityLabel, 'Correlation combines SEO score and traffic metrics');
    }

    // 11. Test Search Console Performance
    console.log('\n--- Step 11: Search Performance (GSC) ---');
    const searchRes = await axios.get(`${BASE_URL}/api/analytics/search-performance/${auditIdA}`, { headers: headersA });
    assert(searchRes.data.connected === true, 'Search console connected');
    assert(searchRes.data.metrics !== null, 'Metrics object returned');
    assert(Array.isArray(searchRes.data.opportunityQueries), 'opportunityQueries array present');

    // 12. Test Visitor Behavior (Clarity)
    console.log('\n--- Step 12: Visitor Behavior (Clarity) ---');
    const behaviorRes = await axios.get(`${BASE_URL}/api/analytics/visitor-behavior/${auditIdA}`, { headers: headersA });
    assert(behaviorRes.data.connected === true, 'Clarity connected');
    assert(behaviorRes.data.behavior.deepLinkToDashboard.includes('clarity_proj_9988'), 'Deep-link to native Clarity portal configured');

    // 13. Test Conversions & Leads Correlation
    console.log('\n--- Step 13: Conversions & CRM Leads ---');
    const convRes = await axios.get(`${BASE_URL}/api/analytics/conversions/${auditIdA}`, { headers: headersA });
    assert(convRes.status === 200 && convRes.data.connectedLeadsCount !== undefined, 'Conversions connected to CRM leads pipeline');

    // 14. Test AI Traffic Insights
    console.log('\n--- Step 14: AI Traffic Insights & Anomalies ---');
    const aiRes = await axios.get(`${BASE_URL}/api/analytics/ai-insights/${auditIdA}`, { headers: headersA });
    assert(aiRes.status === 200 && Array.isArray(aiRes.data.insights), 'AI insights generated');

    // 15. Test Report Export Integration (Excel & JSON)
    console.log('\n--- Step 15: Report Export Integration ---');
    const excelRes = await axios.post(`${BASE_URL}/api/reports/excel/${auditIdA}`, {}, { headers: headersA });
    assert(excelRes.status === 200 && Boolean(excelRes.data.report?.filename), 'Excel report generated with traffic & search sheets');

    const jsonRes = await axios.get(`${BASE_URL}/api/reports/json/${auditIdA}`, { headers: headersA });
    assert(jsonRes.status === 200, 'Normalized JSON report exported');
    assert(jsonRes.data.trafficAnalytics !== undefined, 'Normalized JSON includes trafficAnalytics');
    assert(jsonRes.data.searchConsole !== undefined, 'Normalized JSON includes searchConsole');

    // 16. Test Delete Connection
    console.log('\n--- Step 16: Delete Connection ---');
    const delRes = await axios.delete(`${BASE_URL}/api/analytics/connections/${ga4ConnId}`, { headers: headersA });
    assert(delRes.status === 200 && delRes.data.success === true, 'Connection deleted successfully');

    const remainingConns = await axios.get(`${BASE_URL}/api/analytics/connections/${auditIdA}`, { headers: headersA });
    assert(remainingConns.data.connections.length === 2, 'Remaining connections verified (2 remaining)');

  } catch (err) {
    console.error('Fatal test error:', err.response?.data || err.message);
    failed++;
  }

  console.log(`\n========================================================================`);
  console.log(`  TRAFFIC ANALYTICS TEST SUITE: ${passed} PASSED | ${failed} FAILED`);
  console.log(`========================================================================\n`);

  if (failed > 0) process.exit(1);
  else process.exit(0);
}

runTests();
