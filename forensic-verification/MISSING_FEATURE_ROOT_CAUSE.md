# VORTEX AZIEL — MISSING FEATURE ROOT CAUSE & GAP CLOSURE SPECIFICATION

**Auditor:** Final Gap-Closure Engineer  
**Date:** 2026-10-06  
**Guiding Principle:** EXTEND > REPLACE | FIX > REBUILD | REAL DATA > MOCK DATA | PRODUCT VALUE > FEATURE COUNT

---

## 1. Comprehensive Missing & Partial Feature Inventory

| # | Feature | Current Status | What Exists | What Is Missing | Root Cause | Useful For Vortex? | Recommended Action |
| :-: | :--- | :---: | :--- | :--- | :--- | :---: | :--- |
| **1** | **Orphan Page Intelligence (Sitemap vs Internal Links)** | `PARTIAL` | General `ORPHAN_PAGE` issue in `services/issueEngine.js` checking pages with 0 internal links. | Distinction of sitemap-only orphan pages (`ORPHAN_SITEMAP_PAGE`), severity escalation for high-value indexable content, click depth integration. | Logic only checked `!linkedTargets.has(p.url)` without inspecting `is_in_sitemap` or page word count importance. | **Yes** | **D. PARTIAL — COMPLETE**: Extend `services/issueEngine.js` to flag sitemap-declared orphans with escalated severity. |
| **2** | **Crawl Depth Check Property Fix** | `PARTIAL` | `TECH_CRAWL_DEPTH` check in `services/detailedCheckEngine.js`. | Check evaluates `p.depth` which was undefined, evaluating all pages as depth 0. | Property naming discrepancy between DB column `crawl_depth` and check code `p.depth`. | **Yes** | **D. PARTIAL — COMPLETE**: Update check to evaluate `p.crawl_depth ?? p.depth ?? 0`. |
| **3** | **Temporary 302 Redirect Audit** | `NOT IMPLEMENTED` | 404 links and redirect chain checks (>2 hops). | Explicit detection of 302 temporary redirects where permanent 301 is needed for PageRank equity. | Crawler tracked hops but did not flag standalone 302 status on indexable target URLs. | **Yes** | **B. SHOULD ADD**: Add `TECH_TEMP_302_REDIRECT` to `services/detailedCheckEngine.js`. |
| **4** | **Image SEO Extended Auditing (Dimensions & Modern Formats)** | `PARTIAL` | Alt text presence and oversized format check in `pageAnalyzer.js`. | Dedicated benchmark check for image dimensions (`width`/`height` preventing CLS) and modern format adoption (WebP/AVIF). | Logic extracted issues into JSON array but lacked distinct detailed check engine rules. | **Yes** | **D. PARTIAL — COMPLETE**: Add `TECH_IMAGE_DIMENSIONS` and `TECH_IMAGE_FORMATS` in `services/detailedCheckEngine.js`. |
| **5** | **Distinct AEO, GEO, and LLMO Breakdown Scores** | `PARTIAL` | Combined single AI Search Readiness score (0-100). | Distinct separate formulas, calculations, evidence, and limitation disclosures for AEO, GEO, and LLMO. | Initial service merged all signals into a single rubric without isolated sub-scores. | **Yes** | **D. PARTIAL — COMPLETE**: Extend `services/aiSearchService.js` to return distinct AEO, GEO, and LLMO scores. |
| **6** | **Live AI Visibility vs Rule-Based GEO Separation** | `PARTIAL` | Local rule-based GEO analysis from crawled DOM. | Explicit provider check for live brand citation scraping returning honest `UNAVAILABLE` when keys are unconfigured. | No explicit separation contract between local GEO signals and third-party live citation monitoring. | **Yes** | **A. MUST ADD / E. PROVIDER DEPENDENT**: Implement `getLiveAIVisibility()` in `services/aiSearchService.js` with honest status. |
| **7** | **Google Search Console URL Inspection API** | `NOT IMPLEMENTED` | Provider registry in `api_providers` table. | URL inspection provider helper checking credentials and returning structured `UNAVAILABLE` status without mock data. | External Google Cloud OAuth/Service Account credentials are unconfigured in `.env`. | **Yes** | **E. PROVIDER DEPENDENT**: Add `inspectGoogleIndexStatus()` provider helper returning `UNAVAILABLE`. |
| **8** | **Automated Audit Event Workflow Triggers** | `PARTIAL` | `services/automationEngine.js` executes workflows manually or via API. | Automatic execution of active workflows upon audit completion or crawl failure in `services/crawler.js`. | Crawler Stage 10 finalized audit in DB but did not dispatch event to automation engine. | **Yes** | **D. PARTIAL — COMPLETE**: Connect `triggerAuditAutomations()` at end of `services/crawler.js`. |
| **9** | **Winning vs Losing Pages Delta Analytics** | `PARTIAL` | `services/historyService.js` compares score deltas and added/removed pages. | Explicit `winningPages` (improved health) and `losingPages` (escalated issues) identification between 2 audits. | Comparison returned overall deltas and common page response times, but did not tag winning vs losing lists. | **Yes** | **D. PARTIAL — COMPLETE**: Add `winningPages` and `losingPages` delta arrays in `services/historyService.js`. |
| **10** | **WordPress Post Editor / Gutenberg / Elementor** | `NOT IMPLEMENTED` | Platform-independent web app & API. | WordPress-specific PHP hooks, Gutenberg blocks, and Elementor page builder widgets. | Architecture is intentionally universal and platform-independent; avoids CMS-specific coupling. | **No** | **F. WORDPRESS ONLY**: Intentionally NOT implemented. |
| **11** | **Live Third-Party Keyword Volumes & Backlinks** | `UNAVAILABLE` | Provider abstraction for DataForSEO, Semrush, Ahrefs, Moz in `services/keywordService.js` and `backlinkApiService.js`. | Live third-party data from external paid APIs. | External provider credentials are not configured in `.env`. | **No** | **E. PROVIDER DEPENDENT**: Keep honestly as `UNAVAILABLE - CREDENTIALS NOT CONFIGURED`. |

---

## 2. Classification Breakdown

* **A. MUST ADD:** 1 (Live AI Visibility provider separation contract)
* **B. SHOULD ADD:** 1 (Temporary 302 Redirect Audit)
* **C. ALREADY COVERED:** 0
* **D. PARTIAL — COMPLETE:** 6 (Orphan Page Intelligence, Crawl Depth Field, Image Dimensions/Formats, AEO/GEO/LLMO Breakdown, Automation Event Hook, Winning/Losing Pages Delta)
* **E. PROVIDER DEPENDENT:** 2 (Google URL Inspection API, Third-Party Keyword Volumes/Backlinks)
* **F. WORDPRESS ONLY:** 1 (Gutenberg / Elementor / WP hooks)
* **G. NOT WORTH ADDING:** 0

**Total Candidates to Safely Implement / Extend:** 7 items (Items 1, 2, 3, 4, 5, 6, 8, 9).
Zero items will duplicate existing engines. All extensions operate on existing tables, services, and endpoints.
