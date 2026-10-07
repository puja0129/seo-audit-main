# VORTEX AZIEL — RANK MATH IMPLEMENTATION DECISIONS

**Auditor:** Final Forensic SEO Product Auditor & Feature-Comparison Engineer  
**Date:** 2026-10-06  
**Guiding Principle:** EXTEND > REPLACE | FIX > REBUILD | EVIDENCE > CLAIMS | REAL DATA > MOCK DATA

---

## 1. Product Decision Framework

For every feature analyzed during the Rank Math benchmark audit, the following 10 mandatory evaluation questions were applied:
1. **Does Vortex already do this?**
2. **Does Vortex do it better?**
3. **Is Vortex implementation actually verified?**
4. **Is Rank Math functionality WordPress-only?**
5. **Can Vortex provide a platform-independent version?**
6. **Does it improve customer value?**
7. **Does it duplicate an existing Vortex engine?**
8. **Does it require an external provider?**
9. **Can it use existing Vortex data?**
10. **Should it be added?**

---

## 2. Decision Log by Capability

### Decision 1: `llms.txt` Generation & Validation
* **Status:** **APPROVED & ADDED**
* **Classification:** E (Missing and Should be Added)
* **Rationale:** The emerging `llms.txt` standard provides an AI-readable index for LLMs (Perplexity, OpenAI, Anthropic). Vortex Aziel assesses AI Search readiness, but previously lacked the actual generator. Adding this capability gives website owners instant utility without external dependencies.
* **Architecture Impact:** Minimal addition of `services/llmsTxtService.js` and exposure of `GET /api/audits/:id/llms-txt` (JSON preview + validation) and `GET /api/audits/:id/llms.txt` (raw text).
* **Before:** `llms.txt` did not exist in repository.
* **Root Cause:** Standard emerged in late 2024 / 2025 after initial architecture build.
* **Minimal Change:** Created `services/llmsTxtService.js` using real indexable crawled pages from `audit_pages`. Wired into `routes/audit.js`.
* **After:** Tested and verified on live 27-page controlled audit (`127.0.0.1:4000`), yielding 25 valid indexed URLs and verified Markdown format.
* **Regression Test:** `node scratch/test_rankmath_extensions.js` -> PASS; `test_auth_and_regression.js` -> 29/29 PASS.

---

### Decision 2: Internal Link Opportunity Suggester
* **Status:** **APPROVED & EXTENDED**
* **Classification:** E (Missing and Should be Added)
* **Rationale:** Rank Math provides internal linking suggestions during editing. Vortex already maps keywords and tracks `page_links`, but did not offer a queryable opportunity list pairing underlinked target pages with candidate source pages discussing those topics without existing links.
* **Architecture Impact:** Extended `services/keywordService.js` with `findInternalLinkOpportunities()` and exposed `GET /api/audits/:id/link-opportunities` in `routes/audit.js`.
* **Before:** Link opportunities had to be inferred manually from individual issue rows.
* **Root Cause:** No dedicated aggregation function cross-referencing underlinked targets with candidate source mentions.
* **Minimal Change:** Added 90 lines to `services/keywordService.js` doing in-memory set intersection and keyword matching; exposed endpoint with `requireAuth` and access check.
* **After:** Verified on controlled audit `a546c9d6-022f-48d0-a8ef-1d154f3dc6b2` returning 26 concrete contextual link opportunities with suggested anchors and rationale.
* **Regression Test:** `node scratch/test_rankmath_extensions.js` -> PASS; `test_phase1_5_features.js` -> 24/24 PASS.

---

### Decision 3: Expanded Schema.org Types & Diagnostic Warnings
* **Status:** **APPROVED & EXTENDED**
* **Classification:** B (Useful but Requires Adaptation)
* **Rationale:** Rank Math boasts support for Video, Event, HowTo, Recipe, JobPosting, Course schemas. Vortex already had an extensible `services/schemaValidator.js` with 8 core types.
* **Architecture Impact:** Safely extended switch statement in `services/schemaValidator.js` to validate properties for `VideoObject`, `Event`, `HowTo`, `Recipe`, `JobPosting`, `Course`, and `WebPage`.
* **Before:** Schemas outside the core 8 types received a generic minimal-property warning.
* **Root Cause:** Type rules were previously hardcoded for only top 8 Google rich result types.
* **Minimal Change:** Added explicit required and recommended property validations per Schema.org and Google Search specifications.
* **After:** Tested against 5 sample schemas in `scratch/test_rankmath_extensions.js`; returns precise `Incomplete` and `Invalid` statuses with specific error strings.
* **Regression Test:** Full regression test suite -> 100% PASS.

---

### Decision 4: WordPress-Specific Gutenberg / Elementor / Divi Plugins
* **Status:** **REJECTED / NOT RELEVANT**
* **Classification:** C (WordPress-Specific / Not Relevant)
* **Rationale:** Vortex Aziel is an autonomous, platform-independent website intelligence system designed for any CMS (Next.js, Webflow, Shopify, WordPress, Laravel, custom static sites). Injecting WordPress-specific PHP plugins, wp-admin hooks, or page-builder widgets contradicts the core design.

---

### Decision 5: Fake Provider Simulation (Search Console, Moz, Ahrefs, Semrush)
* **Status:** **REJECTED (PROVIDER HONESTY ENFORCED)**
* **Classification:** F (Not Feasible Without External Provider)
* **Rationale:** Non-negotiable Rule 1 strictly forbids creating fake search volumes, fake rankings, or fake Search Console clicks. Without configured API keys, these features must remain labeled as `UNAVAILABLE - CREDENTIALS NOT CONFIGURED`.

---

### Decision 6: Temporary 302 Redirect Check
* **Status:** **APPROVED & ADDED**
* **Classification:** B (Useful but Requires Adaptation)
* **Rationale:** Detects 302 temporary redirects where permanent 301 is required to pass ranking equity.
* **Architecture Impact:** Added `TECH_TEMP_302_REDIRECT` check in `services/detailedCheckEngine.js`.
* **Before:** Crawler followed redirects but did not flag standalone 302 status on target pages.
* **Root Cause:** Check engine lacked explicit rule for 302 temporary status codes.
* **After:** Tested and verified on live 27-page controlled audit (`127.0.0.1:4000`), status PASS, score 100.
* **Regression Test:** Full regression test suite -> 100% PASS.

---

### Decision 7: Orphan Page Intelligence & Severity Escalation
* **Status:** **APPROVED & EXTENDED**
* **Classification:** B (Useful but Requires Adaptation)
* **Rationale:** Distinguishes sitemap-only orphan pages (`ORPHAN_SITEMAP_PAGE`) from general orphans (`ORPHAN_PAGE`), and escalates severity to high for content-rich pages (>250 words).
* **Architecture Impact:** Extended `services/issueEngine.js` and `services/detailedCheckEngine.js`.
* **Before:** Basic check flagged pages with 0 internal links without sitemap correlation or word count severity escalation.
* **Root Cause:** Issue engine did not correlate `is_in_sitemap` with link target set.
* **After:** Verified in controlled audit and regression suite.
* **Regression Test:** Full regression test suite -> 100% PASS.

---

### Decision 8: AEO / GEO / LLMO Transparent Breakdown & Live AI Visibility Contract
* **Status:** **APPROVED & EXTENDED**
* **Classification:** B (Useful but Requires Adaptation)
* **Rationale:** Provides distinct mathematical formulas and evidence disclosures for Answer Engine Optimization (AEO), Generative Engine Optimization (GEO), and LLM discoverability (LLMO), coupled with an honest provider contract for live brand citation scraping.
* **Architecture Impact:** Extended `services/aiSearchService.js` with isolated dimension rubrics and `getLiveAIVisibility()` provider contract.
* **Before:** Combined AI Search Readiness score without sub-dimensional visibility.
* **Root Cause:** Aggregated rubric did not output explicit isolated sub-scores.
* **After:** Tested isolated formulas: AEO, GEO, and LLMO return individual 0-100 scores and honest `UNAVAILABLE` when keys are unconfigured. Zero fake citations.
* **Regression Test:** Full regression test suite -> 100% PASS.

---

### Decision 9: Google Search Console URL Inspection API Provider Helper
* **Status:** **APPROVED & ADDED**
* **Classification:** F (Not Feasible Without External Provider)
* **Rationale:** Provides real Google Search Console URL Inspection API integration when credentials exist, and structured `UNAVAILABLE - CREDENTIALS NOT CONFIGURED` when keys are unset.
* **Architecture Impact:** Added `inspectGoogleIndexStatus()` in `services/pageSpeedService.js`.
* **Before:** No dedicated URL inspection provider helper existed.
* **Root Cause:** Service was focused on Google PageSpeed Insights rather than URL Inspection.
* **After:** Helper dispatches live Google API call if `GSC_API_KEY` exists; returns structured `UNAVAILABLE` without keys. Zero mock responses.
* **Regression Test:** Full regression test suite -> 100% PASS.

---

### Decision 10: Multi-Snapshot Winning & Losing Pages Delta Analytics
* **Status:** **APPROVED & EXTENDED**
* **Classification:** B (Useful but Requires Adaptation)
* **Rationale:** Computes winning pages (resolved issues, accelerated response latency) and losing pages (new issues introduced, degraded latency) across two distinct audit snapshots, plus single snapshot top/underperforming pages segregation.
* **Architecture Impact:** Extended `services/historyService.js` and `services/auditModel.js`.
* **Before:** Comparison returned common pages with response time deltas, but did not tag winning vs losing lists or single-audit top/underperforming pages.
* **Root Cause:** No explicit list derivation from issue count and latency deltas.
* **After:** Verified multi-snapshot comparison between two controlled audits (`127.0.0.1:4000`), yielding 27 common pages, isolated winning/losing arrays, and keyword rank tracking status.
* **Regression Test:** Full regression test suite -> 100% PASS.
