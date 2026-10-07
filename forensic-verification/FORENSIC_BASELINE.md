# Vortex Aziel - Forensic Baseline Snapshot

**Date/Time:** 2026-10-05T19:45:00+05:30  
**Repository Path:** `D:\seo-audit-main`  
**Engineer Role:** FINAL FORENSIC QA, SECURITY, SEO ACCURACY, DATA-INTEGRITY, PERFORMANCE, API, DATABASE, FRONTEND, AUTOMATION, AI, REPORTING, AND PRODUCTION-READINESS ENGINEER  

---

## 1. System & Environment Baseline

| Attribute | Baseline Value | Evidence / Command |
| :--- | :--- | :--- |
| **Git Branch** | `main` | `git branch` |
| **Current Commit** | `0847853e14c012e97cde2adc74309ecb1bca02af` | `git log -n 1` |
| **Git Status** | Working tree clean (1 commit ahead of origin/main) | `git status` |
| **Node.js Version** | `v22.14.0` | `node -v` |
| **npm Version** | `10.9.2` | `npm -v` |
| **Package Name** | `seo-audit-platform` | `package.json` |
| **Package Version** | `1.0.0` | `package.json` |
| **Database Engine** | `PureJsDatabase` (In-process memory + debounced file persistence) | `/api/status`, `database/init.js` |
| **Database File** | `D:\seo-audit-main\storage\seo_audit_data.json` (~31.3 MB) | File inspection |
| **Server Port** | `3005` (Current active daemon) / `3000` (Default in `.env`) | Process inspection, `Invoke-RestMethod` |
| **Frontend Port** | `3005` (Monolithic Express SPA served from `public/`) | Process inspection |
| **Operating System** | Windows (PowerShell Shell) | System metadata |

---

## 2. Environment Variables & Provider Configuration

### Environment Variables Present in `.env`
* `PORT=3000` (Overridden in active daemon to `3005`)
* `NODE_ENV=development`
* `ADMIN_EMAIL=lakumpooja808@gmail.com`
* `ADMIN_USERNAME=PUJA`
* `ADMIN_PASSWORD=[MASKED - Set]`
* `ADMIN_PHONE=8758632908`
* `ALLOW_LOCAL_CRAWL=1`

### Provider API Keys Status in `.env`
* `GROQ_API_KEY`: **NOT CONFIGURED (Empty)**
* `OPENAI_API_KEY`: **NOT CONFIGURED (Empty)**
* `ANTHROPIC_API_KEY`: **NOT CONFIGURED (Empty)**
* `GEMINI_API_KEY`: **NOT CONFIGURED (Empty)**
* `VALUESERP_API_KEY`: **NOT CONFIGURED (Empty)**
* `SERPAPI_API_KEY`: **NOT CONFIGURED (Empty)**
* `DATAFORSEO_API_KEY`: **NOT CONFIGURED (Empty)**
* `AHREFS_API_KEY`: **NOT CONFIGURED (Empty)**
* `MOZ_ACCESS_ID`: **NOT CONFIGURED (Empty)**
* `MOZ_SECRET_KEY`: **NOT CONFIGURED (Empty)**
* `PAGESPEED_API_KEY`: **NOT CONFIGURED (Empty)**

*Forensic note: External AI, live SERP, backlink, and live PageSpeed providers are unconfigured. Any feature relying on third-party live APIs without local fallback will be assessed as `UNAVAILABLE` or `PARTIAL` per prompt rules.*

---

## 3. Database Schema Baseline (31 Tables)

Inspection of `database/init.js` confirms 31 schema tables:
1. `users` - User accounts, PBKDF2 authentication, audit allowances, roles
2. `sessions` - User active authentication tokens & device tracking
3. `user_devices` - User device fingerprinting and binding
4. `settings` - Global platform configurations & scoring weights
5. `audits` - Core audit master records, statuses, timings, scores
6. `audit_pages` - Page-level crawl results, metadata, metrics, status codes
7. `page_links` - Discovered internal & external links with status codes
8. `page_images` - Discovered image resources, alt texts, dimensions
9. `page_schema` - JSON-LD and microdata structured data blocks
10. `seo_issues` - Detected SEO issues, severities, fingerprints, remediation
11. `sitemap_results` - Discovered sitemaps, status, parsed URL counts
12. `robots_results` - Robots.txt parse trees, directives, rules
13. `performance_results` - Performance timings, metrics, and CWV measurements
14. `backlinks` - Backlink records and referring domains
15. `audit_reports` - Generated PDF, CSV, Excel export metadata
16. `ai_insights` - AI executive summaries and recommendations
17. `ai_page_analysis` - AI per-page deep audit summaries
18. `ai_chat_messages` - Conversational SEO assistant message history
19. `ai_usage` - Token counts, model usages, and quotas
20. `api_providers` - Provider connection statuses and credentials
21. `external_link_cache` - Cached status codes for external HTTP checks
22. `audit_keywords` - Extracted and analyzed keyword data
23. `serp_results` - Search engine result pages snapshot data
24. `content_refresh_cache` - Content decay and refresh candidate cache
25. `automation_workflows` - Automation workflows (visual builder triggers & nodes)
26. `automation_executions` - Execution run records and statuses
27. `automation_logs` - Step-level workflow execution event logs
28. `audit_checks` - Phase B detailed checklist results (235+ checks)
29. `leads` - Lead opportunities derived from audits
30. `linkedin_campaigns` - Growth outreach & LinkedIn marketing campaigns
31. `marketing_campaigns` - Marketing campaigns and performance metrics

---

## 4. Source Directory Structure & File Sizes

### Core Application Entry
* `server.js` (6,057 bytes): Express application entry, security headers, rate limiting, route registration, graceful shutdown.
* `package.json` (1,193 bytes): Dependencies, scripts, engines.

### Services (`services/`, 30 files)
1. `aiAnalyzer.js` (43,856 bytes)
2. `aiChatService.js` (7,121 bytes)
3. `aiSearchService.js` (9,230 bytes)
4. `aiService.js` (21,197 bytes)
5. `auditModel.js` (22,540 bytes)
6. `authService.js` (19,450 bytes)
7. `automationEngine.js` (13,813 bytes)
8. `backlinkApiService.js` (13,047 bytes)
9. `competitorService.js` (5,491 bytes)
10. `contentMachineService.js` (10,105 bytes)
11. `contentRefreshService.js` (6,082 bytes)
12. `crawler.js` (38,975 bytes)
13. `detailedCheckEngine.js` (86,883 bytes)
14. `externalLinkService.js` (11,927 bytes)
15. `gapAnalysisService.js` (3,838 bytes)
16. `historyService.js` (5,582 bytes)
17. `intentService.js` (10,991 bytes)
18. `issueEngine.js` (39,770 bytes)
19. `jsRenderer.js` (7,125 bytes)
20. `keywordService.js` (13,664 bytes)
21. `pageAnalyzer.js` (16,660 bytes)
22. `pageSpeedService.js` (16,730 bytes)
23. `promptLibraryService.js` (17,769 bytes)
24. `reportService.js` (83,448 bytes)
25. `robotsService.js` (4,053 bytes)
26. `schemaValidator.js` (7,155 bytes)
27. `scoreEngine.js` (11,469 bytes)
28. `seoChainService.js` (11,703 bytes)
29. `serpService.js` (11,179 bytes)
30. `sitemapService.js` (7,155 bytes)

### Routes (`routes/`, 10 files)
1. `routes/admin.js` (13,702 bytes)
2. `routes/ai.js` (11,363 bytes)
3. `routes/audit.js` (35,607 bytes)
4. `routes/auth.js` (8,398 bytes)
5. `routes/automation.js` (4,409 bytes)
6. `routes/content.js` (20,784 bytes)
7. `routes/growth.js` (3,565 bytes)
8. `routes/pages.js` (2,772 bytes)
9. `routes/report.js` (8,268 bytes)
10. `routes/settings.js` (6,164 bytes)

### Frontend (`public/`)
* `public/index.html` (192,094 bytes): Single Page Application hosting 19 primary views and modal components.
* `public/js/app.js` (345,943 bytes): Client-side state manager, routing, charts, API integration, and rendering logic.
* `public/css/app.css` (127,185 bytes): Complete responsive UI styling, Dark/Light mode theme tokens, cards, layout.

---

## 5. Build, Test, and Execution Commands

* **Production Start:** `npm start` (`node server.js`)
* **Development Start:** `npm run dev` (`nodemon server.js`)
* **Build Command:** No compilation step required; standard Node.js Express architecture.
* **Primary Test Suite:** `npm test` (`node scripts/run_all_tests.js`)
* **Master QA Audit:** `npm run test:qa` (`node master_qa_audit.js`)
* **Auth & Regression Suite:** `npm run test:auth` (`node test_auth_and_regression.js`)
* **Admin & User Access Flows:** `npm run test:access` (`node test_admin_and_user_flows.js`)
* **Audit Ownership Lock:** `npm run test:lock` (`node test_auth_audit_lock.js`)
* **QA Suite:** `npm run test:suite` (`node test_qa_suite.js`)
* **Phase 1-5 Features Suite:** `node test_phase1_5_features.js`
* **Phase L Growth Suite:** `node test_phase_L_growth.js`
* **Phase O Automation Suite:** `node test_phase_O_automation.js`
* **Global Footer Suite:** `node scripts/test_global_footer.js`
* **Phase QA Suites:** `scripts/qa/phase*.js`

---

## 6. Baseline Verification Constraints

During this forensic verification:
1. **EXTEND > REPLACE**: No code will be rebuilt.
2. **VERIFY > ASSUME**: Every claim must be backed by reproducible execution output.
3. **REAL DATA > MOCK DATA**: Mock data masquerading as third-party providers must be strictly cataloged as `UNAVAILABLE` or `MOCK`.
4. **NO TAMPERING**: Tests will not be removed or altered to artificially pass.
