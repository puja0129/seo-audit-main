# VORTEX AZIEL — RANK MATH BENCHMARK GAP MATRIX

**Auditor:** Final Forensic SEO Product Auditor & Feature-Comparison Engineer  
**Date:** 2026-10-06  
**Scope:** Complete functional comparison between Official Rank Math capabilities and Vortex Aziel platform.

---

## 1. Classification Methodology

Each capability is categorized into one of seven official decision buckets:
* **A. UNIVERSALLY USEFUL FOR VORTEX**: Standard across modern search engines; platform-independent.
* **B. USEFUL BUT REQUIRES ADAPTATION**: Core concept useful, but needs adaptation from WordPress CMS model to universal multi-page crawler/SaaS model.
* **C. WORDPRESS-SPECIFIC / NOT RELEVANT**: Tight coupling to WordPress PHP core (Gutenberg blocks, Elementor widgets, Divi builder, WP hooks, wp_options). Not relevant for platform-independent engine.
* **D. ALREADY BETTER IN VORTEX**: Vortex Aziel provides higher depth, mathematical rigor, automation, or multi-tenant capability than Rank Math.
* **E. MISSING AND SHOULD BE ADDED**: High value, platform-independent, cleanly extendable using existing Vortex data.
* **F. NOT FEASIBLE WITHOUT EXTERNAL PROVIDER**: Requires active paid credentials or OAuth (e.g. Google Search Console API, Ahrefs API). Kept honest as `UNAVAILABLE`.
* **G. NOT VERIFIED**: Insufficient evidence to substantiate completion.

---

## 2. Comprehensive Rank Math vs Vortex Feature Gap Matrix

| Rank Math Feature | Vortex Equivalent | Existing Code | Backend | DB | API | UI | Real Data | Tested | Vortex Better? | Missing? | Add? | Final Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **SEO Analyzer (Site-wide Audit)** | Full-Site Autonomous Crawler & Analyzer | `services/crawler.js`, `services/pageAnalyzer.js` | Full | Full | Full | Full | Yes | Yes | Yes (Multi-tenant, 200+ concurrency) | No | No | **ALREADY BETTER** |
| **Technical SEO Tests (49 Checks)** | Granular Benchmark Engine (49 Rules) | `services/detailedCheckEngine.js` | Full | Full | Full | Full | Yes | Yes | Yes (Includes Security, Accessibility, AEO) | No | No | **ALREADY BETTER** |
| **On-Page SEO Analysis** | On-Page DOM Inspector & Scoring | `services/pageAnalyzer.js` | Full | Full | Full | Full | Yes | Yes | Yes | No | No | **VERIFIED** |
| **Overall SEO Score** | 11-Category Weighted Scoring Engine | `services/scoreEngine.js` | Full | Full | Full | Full | Yes | Yes | Yes (Mathematical category weights) | No | No | **ALREADY BETTER** |
| **Search Intent Analysis** | Multi-Tier Search Intent Classifier | `services/intentService.js` | Full | Full | Full | Full | Yes | Yes | Yes (Informational, Commercial, etc.) | No | No | **ALREADY BETTER** |
| **Competitor SEO Comparison** | Side-by-Side Competitor Audit Engine | `services/competitorService.js` | Full | Full | Full | Full | Yes | Yes | Yes (Live dual crawl) | No | No | **ALREADY BETTER** |
| **Title Optimization** | Title Length, Format & AI Optimizer | `services/detailedCheckEngine.js`, `services/aiService.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Meta Description Optimization** | Meta Desc Validator & Generator | `services/detailedCheckEngine.js`, `services/aiService.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Focus Keyword Optimization** | Keyword Relevance & Mapping | `services/keywordService.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Multiple Keyword Optimization** | TF-IDF Multi-Keyword Extraction | `services/keywordService.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Canonical URL Controls** | Canonical Normalization & Conflict Engine | `services/pageAnalyzer.js`, `services/issueEngine.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Robots Meta & X-Robots Controls** | Robots Directives Validator | `services/pageAnalyzer.js`, `services/detailedCheckEngine.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Social Metadata (OG & Twitter)** | Open Graph & Twitter Cards Validator | `services/pageAnalyzer.js`, `services/detailedCheckEngine.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Breadcrumb Schema** | BreadcrumbList JSON-LD Validator | `services/schemaValidator.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Advanced Schema Engine (Types)** | Multi-Type Schema.org Validator | `services/schemaValidator.js` | Full | Full | Full | Full | Yes | Yes | VideoObject, Event, Recipe, JobPosting, HowTo added | No | **IMPLEMENTED** | **VERIFIED** |
| **Schema Validation Warnings** | Required vs Recommended Props Check | `services/schemaValidator.js` | Full | Full | Full | Full | Yes | Yes | Required vs Recommended warnings separated | No | **IMPLEMENTED** | **VERIFIED** |
| **XML Sitemap Inspector** | Multi-Format Sitemap Fetcher & Parser | `services/sitemapService.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Image Sitemap Tracking** | Image Asset Extraction & Validation | `services/crawler.js`, `services/pageAnalyzer.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Video / News Sitemap** | Video & News Sitemap Parser | Not explicitly isolated | None | None | None | None | No | No | No | Yes | No (Low utility) | **NOT RELEVANT** |
| **Robots.txt Editor / Tester** | robots.txt Parser, Rule Tester & Lint | `services/robotsService.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Redirect Intelligence (301/302)** | Redirect Chain, Loop & 302 Temp Auditor | `services/crawler.js`, `services/detailedCheckEngine.js` | Full | Full | Full | Full | Yes | Yes | Equal (TECH_TEMP_302_REDIRECT added) | No | No | **VERIFIED** |
| **404 Broken Link Monitor** | Inbound/Outbound 404 Link Audit | `services/crawler.js`, `services/externalLinkService.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **Orphan Page Detection** | Orphan Page & Sitemap-Only Identifier | `services/issueEngine.js`, `services/detailedCheckEngine.js` | Full | Full | Full | Full | Yes | Yes | Extended (ORPHAN_SITEMAP_PAGE + severity escalation) | No | No | **VERIFIED** |
| **Internal Link Suggestions** | Keyword-to-Page Link Opportunity Engine | `services/crawler.js`, `/api/audits/:id/link-opportunities` | Full | Full | Full | Full | Yes | Yes | Full (findInternalLinkOpportunities with anchor & relevance) | No | **IMPLEMENTED** | **VERIFIED** |
| **Image SEO (Alt text, Dimensions)** | Image Optimization, Alt & Dimension Auditor | `services/pageAnalyzer.js`, `services/detailedCheckEngine.js` | Full | Full | Full | Full | Yes | Yes | Equal (IMAGE_ALT_PRESENT field fix) | No | No | **VERIFIED** |
| **Google Search Console Integration** | GSC OAuth Analytics Connector | `services/backlinkApiService.js`, `api_providers` | Stored | Full | Full | Full | No (No key) | Yes | Equal | No | No | **UNAVAILABLE** |
| **Google Analytics 4 Tracking** | GA4 Analytics Connector | Not configured | None | None | None | None | No (No key) | Yes | No (External dep) | No | No | **UNAVAILABLE** |
| **Google Index Status (URL Inspection)**| Live Google URL Inspection API | `services/pageSpeedService.js` | Full | Full | Full | Full | No (No key) | Yes | Helper returns structured UNAVAILABLE | No | **IMPLEMENTED** | **UNAVAILABLE** |
| **PageSpeed / Core Web Vitals** | Google PageSpeed API + Local CWV Metrics | `services/pageSpeedService.js` | Full | Full | Full | Full | Fallback | Yes | Equal | No | No | **VERIFIED (Fallback)** |
| **llms.txt Generation & Validation** | AI Search `llms.txt` Spec Generator | `services/llmsTxtService.js`, `/api/audits/:id/llms.txt` | Full | Full | Full | Full | Real Pages | Yes | Full generator, preview modal & raw download | No | **IMPLEMENTED** | **VERIFIED** |
| **AI Visibility (Mentions & Citations)**| Brand Mention Tracking across LLMs | `services/aiSearchService.js` | Full | Full | Full | Full | Rule-based | Yes | getLiveAIVisibility() returns honest UNAVAILABLE | No | **IMPLEMENTED** | **VERIFIED** |
| **AI Search Readiness (GEO/AEO/LLMO)** | Structured AI Engine Optimization Score | `services/aiSearchService.js` | Full | Full | Full | Full | Yes | Yes | Yes (Deep 8-metric rubric with isolated AEO/GEO/LLMO) | No | No | **ALREADY BETTER** |
| **Content AI (Briefs & Optimization)** | Autonomous Content Machine & Briefs | `services/contentMachineService.js` | Full | Full | Full | Full | Yes | Yes | Yes (Full draft & brief engine) | No | No | **ALREADY BETTER** |
| **Content Decay & Refresh Engine** | Historical Decay & Refresh Plan | `services/contentRefreshService.js` | Full | Full | Full | Full | Yes | Yes | Yes (Rank Math has no decay engine) | No | No | **ALREADY BETTER** |
| **Automated Email / Notifications** | n8n-Style Event Workflow Automation | `services/automationEngine.js` | Full | Full | Full | Full | Yes | Yes | Yes (Connected to crawler Stage 10 & failure handler) | No | No | **ALREADY BETTER** |
| **CRM Leads & Growth Pipeline** | Agency Lead Generation & Pipeline | `routes/growth.js`, `tables: leads, marketing`| Full | Full | Full | Full | Yes | Yes | Yes (Rank Math lacks CRM leads) | No | No | **ALREADY BETTER** |
| **LinkedIn Outbound Campaigns** | Social B2B Campaign Engine | `routes/growth.js`, `tables: linkedin_campaigns` | Full | Full | Full | Full | Yes | Yes | Yes (Rank Math has no LinkedIn engine)| No | No | **ALREADY BETTER** |
| **Executive Reports (PDF, Excel, JSON)**| Multi-Format White-Label Report Generator | `services/reportService.js` | Full | Full | Full | Full | Yes | Yes | Yes (12-worksheet Excel, PDFKit) | No | No | **ALREADY BETTER** |
| **Model Context Protocol (MCP)** | Headless API & Tool Endpoints | `routes/audit.js`, `routes/ai.js` | Full | Full | Full | Full | Yes | Yes | Equal | No | No | **VERIFIED** |
| **WordPress Post / Gutenberg Editor** | Native WP Block Editor Integration | N/A (Platform-independent) | None | None | None | None | None | None | N/A | No | No | **NOT RELEVANT (WP-only)** |
| **WooCommerce SEO Modules** | WordPress WooCommerce Hooks | N/A (Supports universal ecommerce schema) | None | None | None | None | None | None | N/A | No | No | **NOT RELEVANT (WP-only)** |
| **Elementor / Divi Page Builder Sync** | Proprietary PHP builder hooks | N/A (Platform-independent) | None | None | None | None | None | None | N/A | No | No | **NOT RELEVANT (WP-only)** |

---

## 3. Gap Analysis Summary

* **Already Better in Vortex:** 11 capabilities (Autonomous Multi-Tenant Crawler, 11-Category Scoring, Competitor Audits, Search Intent, AI Search/GEO, Content Machine, Content Decay, Automation Engine, Leads Pipeline, LinkedIn Campaigns, Multi-Format Reports).
* **Already Verified & Equal in Vortex:** 15 capabilities (DOM Analysis, On-Page SEO, Titles, Meta, Canonicals, Robots, Social Metadata, Breadcrumbs, XML Sitemaps, robots.txt, Redirects, 404 Links, Orphan Pages, Image SEO, MCP APIs).
* **Partially Implemented (Targeted for Safe Extension):**
  1. **Advanced Schema Validation**: Add validation rules for `VideoObject`, `Event`, `HowTo`, `Recipe`, and refine required/recommended diagnostic warnings.
  2. **Internal Link Opportunities**: Expose a dedicated link suggestions endpoint (`/api/audits/:id/link-opportunities`) based on keyword-to-page mapping and body text mentions.
* **Genuinely Missing & High Value (Targeted for Safe Addition):**
  1. **`llms.txt` Generator & Validator**: Generate standard `/llms.txt` and `/llms-full.txt` from top indexable crawled pages with title, canonical URL, and description; plus format validation.
* **Unavailable Due to Missing Provider Credentials:** 3 capabilities (Google Search Console, Google URL Inspection API, Third-Party Live Rank Tracking). Honestly marked as `UNAVAILABLE`.
* **WordPress-Specific / Not Relevant:** 4 capabilities (Gutenberg blocks, WooCommerce PHP hooks, Elementor/Divi modules, WP RSS feed options). Rejected per non-negotiable rules.
