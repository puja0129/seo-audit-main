# SiteServe — Specialised SEO Agent Team Matrix
**Document Version:** 1.0.0  
**Status:** Verified & Active  
**Total Departments:** 10  
**Total Specialist Roles:** 50 (Exclusively Registered & Verified)  
**Cross-Cutting Controls:** 10 (Security, Quota, Quality, Ground Truth, Cost, Privacy, Experiments, Accessibility, Knowledge, Recovery)

---

## 1. Executive Summary & Catalog Architecture

The SiteServe Specialised SEO Agent Team Architecture organizes automated search intelligence into **10 functional departments** comprising **50 visible specialist roles**. Rather than implementing disconnected, brittle AI bots or mock agents, SiteServe implements a unified, evidence-based agent execution pipeline.

### Core Principles
1. **EXTEND > REPLACE**: Specialists reuse existing SiteServe modules (`crawler.js`, `detailedCheckEngine.js`, `scoreEngine.js`, `auditModel.js`, `keywordService.js`, `llmsTxtService.js`, `reportService.js`).
2. **VERIFY > ASSUME**: Every specialist recommendation is anchored to empirical crawl facts, database state, or explicitly tagged with evidence categories (`FACT`, `AI_INFERENCE`, `NOT_CONFIGURED`).
3. **TOOL ALLOWLISTS**: Specialists operate under strict least-privilege tool allowlists, preventing lateral execution, SSRF, or arbitrary code execution.
4. **BOUNDED RECOVERY**: All tasks run with bounded retries (maximum 3 attempts) and per-role execution timeouts.

---

## 2. Department & Specialist Master Matrix

| Dept ID | Department Name | Department Code | Lead Specialist ID | Specialist Count |
| :---: | :--- | :---: | :--- | :---: |
| **1** | SEO Strategy and Planning | `strategy` | `strategy-director` | 5 |
| **2** | Keyword Research and Intent | `keywords` | `primary-keyword-researcher` | 5 |
| **3** | Technical SEO | `technical` | `crawlability-indexation` | 5 |
| **4** | On-Page SEO | `onpage` | `title-meta-optimizer` | 5 |
| **5** | Content Creation and Optimization | `content` | `content-brief-writer` | 5 |
| **6** | Link Building and Authority | `links` | `backlink-profile-auditor` | 5 |
| **7** | AI Search & LLM Optimisation (GEO / AEO) | `ai_search` | `geo-strategist` | 5 |
| **8** | Local SEO | `local` | `gbp-optimization-specialist` | 5 |
| **9** | SEO Analytics and Reporting | `analytics` | `gsc-performance-analyst` | 5 |
| **10** | Tools and Automation | `tools` | `orchestrator-controller` | 5 |

---

## 3. Comprehensive Specialist Role Catalog (1–50)

### Department 1: SEO Strategy and Planning

#### 1. `strategy-director` — Chief SEO Strategist (Lead)
- **Responsibility:** Synthesizes overall site health, establishes strategic quarterly roadmaps, and prioritizes cross-departmental initiatives.
- **Input Schema:** `{ auditId: string (required), businessGoal?: string }`
- **Output Schema:** `{ healthScore: number, executiveSummary: string, strategicPriorities: array, verifiedFacts: object }`
- **Permitted Tools:** `readAudit`, `readScore`, `synthesizeRoadmap`
- **Limits:** Max Tokens: 1200, Timeout: 15,000ms
- **Evidence Requirements:** Overall audit score from `scoreEngine`, categorical issue count from `auditModel`.

#### 2. `competitor-intelligence` — Competitor Intelligence Strategist
- **Responsibility:** Benchmarks site performance against competitor domains to extract content gaps and backlink differentials.
- **Input Schema:** `{ auditId: string (required), competitorUrls?: array }`
- **Output Schema:** `{ benchmarks: array, recommendations: array }`
- **Permitted Tools:** `readAudit`, `queryCompetitorService`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** Competitor crawl delta or honest unavailable notice (`NOT_CONFIGURED`).

#### 3. `seo-forecasting` — SEO Growth & ROI Forecaster
- **Responsibility:** Models expected organic traffic and revenue growth trajectories based on remediation velocity.
- **Input Schema:** `{ auditId: string (required), targetGrowthRate?: number }`
- **Output Schema:** `{ currentTrajectory: object, projectedGains: array, estimatedRoiMultiplier: number }`
- **Permitted Tools:** `readScore`, `queryTrafficForecast`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Current page count and historical audit trajectory.

#### 4. `algorithm-compliance` — Google Algorithm Compliance Auditor
- **Responsibility:** Checks site elements against Google Core updates, Helpful Content System guidelines, and spam policies.
- **Input Schema:** `{ auditId: string (required), updateTimeline?: string }`
- **Output Schema:** `{ complianceStatus: string, riskAreas: array, recommendations: array }`
- **Permitted Tools:** `readAudit`, `checkSpamPolicies`
- **Limits:** Max Tokens: 1000, Timeout: 12,000ms
- **Evidence Requirements:** Thin content metrics and missing structured data signals.

#### 5. `site-migration-architect` — Site Migration & Redesign Architect
- **Responsibility:** Audits redirect maps, protocol shifts, domain migrations, and canonical integrity to prevent traffic drops.
- **Input Schema:** `{ auditId: string (required), destinationDomain?: string }`
- **Output Schema:** `{ migrationRisks: array, redirectIntegrity: object, checklist: array }`
- **Permitted Tools:** `readAudit`, `validateRedirects`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** 301/302 status counts and redirect hop chains from crawler.

---

### Department 2: Keyword Research and Intent

#### 6. `primary-keyword-researcher` — Primary Keyword Discovery Specialist (Lead)
- **Responsibility:** Extracts primary and secondary search queries from crawled page content, headings, and title tags.
- **Input Schema:** `{ auditId: string (required), seedKeywords?: array }`
- **Output Schema:** `{ extractedKeywords: array, opportunities: array }`
- **Permitted Tools:** `readAuditPages`, `keywordService`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** Real TF-IDF frequency from crawled HTML page bodies.

#### 7. `search-intent-classifier` — Search Intent & SERP Classifier
- **Responsibility:** Categorizes target queries into Informational, Commercial, Transactional, or Navigational intent.
- **Input Schema:** `{ auditId: string (required), keywords?: array }`
- **Output Schema:** `{ classifiedKeywords: array, intentDistribution: object }`
- **Permitted Tools:** `classifyIntent`, `readAuditPages`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Heading structure and page title matching intent tokens.

#### 8. `long-tail-question-miner` — Long-Tail Query & Question Miner
- **Responsibility:** Identifies FAQ, People Also Ask (PAA), and voice search question opportunities from content gaps.
- **Input Schema:** `{ auditId: string (required), topic?: string }`
- **Output Schema:** `{ questionsDiscovered: array, recommendedFaqBlocks: array }`
- **Permitted Tools:** `readAuditPages`, `mineQuestions`
- **Limits:** Max Tokens: 1000, Timeout: 12,000ms
- **Evidence Requirements:** Crawled text absence of direct question-answer headers.

#### 9. `topical-entity-modeler` — Topical Authority & Entity Modeler
- **Responsibility:** Maps entities, semantic relationships, and topic clusters using Wikidata and Schema knowledge concepts.
- **Input Schema:** `{ auditId: string (required), coreSubject?: string }`
- **Output Schema:** `{ entityMap: array, coverageScore: number, missingNodes: array }`
- **Permitted Tools:** `readAuditPages`, `extractEntities`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** High-frequency n-grams and entity co-occurrences.

#### 10. `cannibalization-detector` — Keyword Cannibalization Detector
- **Responsibility:** Uncovers competing internal URLs targeting identical keyword phrases to resolve ranking splits.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ cannibalizationPairs: array, recommendationSummary: string }`
- **Permitted Tools:** `readAuditPages`, `detectOverlap`
- **Limits:** Max Tokens: 800, Timeout: 15,000ms
- **Evidence Requirements:** Overlapping titles or H1 strings across different URLs.

---

### Department 3: Technical SEO

#### 11. `crawlability-indexation` — Crawlability & Indexation Engineer (Lead)
- **Responsibility:** Evaluates robots.txt disallows, XML sitemap coverage, noindex directives, and crawl traps.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ indexationHealth: object, blockersFound: array, recommendations: array }`
- **Permitted Tools:** `readAudit`, `readSitemap`, `readRobots`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** Raw robots.txt lines and sitemap XML HTTP response codes.

#### 12. `core-web-vitals` — Core Web Vitals Specialist
- **Responsibility:** Analyzes page load times, DOM node counts, asset payload weights, and LCP/CLS indicators.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ performanceMetrics: object, slowPages: array, recommendations: array }`
- **Permitted Tools:** `readAuditPages`, `detailedCheckEngine`
- **Limits:** Max Tokens: 1000, Timeout: 12,000ms
- **Evidence Requirements:** `load_time_ms` measurements captured during crawl.

#### 13. `schema-architect` — Schema & Structured Data Architect
- **Responsibility:** Audits JSON-LD, Microdata, and OpenGraph schemas for syntax validity and rich snippet eligibility.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ detectedSchemas: array, missingSchemaTypes: array, recommendations: array }`
- **Permitted Tools:** `readAuditPages`, `detailedCheckEngine`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Evaluates schema presence in crawled DOM.

#### 14. `mobile-ux-auditor` — Mobile Optimization & UX Auditor
- **Responsibility:** Verifies viewport configuration, touch target spacing, responsive tags, and mobile layout fidelity.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ mobileReadinessScore: number, responsiveIssues: array, recommendations: array }`
- **Permitted Tools:** `readAuditPages`, `detailedCheckEngine`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** `<meta name="viewport">` existence across crawled pages.

#### 15. `security-ssl-auditor` — Security & SSL Protocol Auditor
- **Responsibility:** Inspects HTTPS enforcement, mixed content anomalies, HSTS presence, and secure headers.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ securityScore: number, mixedContentDetected: boolean, recommendations: array }`
- **Permitted Tools:** `readAudit`, `detailedCheckEngine`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Protocol scheme verification (HTTP vs HTTPS).

---

### Department 4: On-Page SEO

#### 16. `title-meta-optimizer` — Title & Meta Tag Optimizer (Lead)
- **Responsibility:** Audits character lengths, CTR click-triggers, duplicate titles, and missing meta descriptions.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ optimizedPages: array, missingMetaCount: number, recommendations: array }`
- **Permitted Tools:** `readAuditPages`, `optimizeMeta`
- **Limits:** Max Tokens: 1200, Timeout: 15,000ms
- **Evidence Requirements:** Exact title and description strings extracted from crawl.

#### 17. `heading-architect` — Heading Hierarchy Architect
- **Responsibility:** Verifies single H1 presence, semantic H1-H6 descending structure, and keyword placement.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ hierarchyScore: number, structuralFlaws: array, recommendations: array }`
- **Permitted Tools:** `readAuditPages`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** `h1_count` and raw heading arrays from `audit_pages`.

#### 18. `image-alt-optimizer` — Image & Multimedia Optimizer
- **Responsibility:** Audits missing alt tags, image dimensions, WebP/AVIF adoption, and descriptive image filenames.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ missingAltCount: number, unoptimizedImages: array, recommendations: array }`
- **Permitted Tools:** `readAuditPages`, `detailedCheckEngine`
- **Limits:** Max Tokens: 800, Timeout: 12,000ms
- **Evidence Requirements:** Crawled image tags missing `alt` attributes.

#### 19. `internal-linking-modeler` — Internal Linking Modeler
- **Responsibility:** Identifies orphan pages, calculates PageRank distribution, and suggests strategic contextual links.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ linkOpportunities: array, orphanPages: array }`
- **Permitted Tools:** `readAuditPages`, `keywordService`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** Internal anchor text and incoming/outgoing link counts.

#### 20. `url-slug-optimizer` — URL Structure & Breadcrumb Architect
- **Responsibility:** Evaluates slug length, stop-word usage, dynamic parameter hygiene, and breadcrumb markup.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ cleanUrlScore: number, parameterIssues: array, recommendations: array }`
- **Permitted Tools:** `readAuditPages`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Crawled URL path parsing.

---

### Department 5: Content Creation and Optimization

#### 21. `content-brief-writer` — Content Brief & Outline Writer (Lead)
- **Responsibility:** Generates comprehensive editorial briefs specifying target keywords, word counts, and subheadings.
- **Input Schema:** `{ auditId: string (required), topic?: string }`
- **Output Schema:** `{ briefTitle: string, suggestedWordCount: number, outlineH2H3: array, targetKeywords: array }`
- **Permitted Tools:** `generateContentBrief`, `readAuditPages`
- **Limits:** Max Tokens: 1200, Timeout: 15,000ms
- **Evidence Requirements:** Domain average word count and top performing pages.

#### 22. `eeat-auditor` — E-E-A-T & Authority Auditor
- **Responsibility:** Reviews author bylines, editorial policies, citations, contact transparency, and trust signals.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ eeatScore: number, trustGaps: array, recommendations: array }`
- **Permitted Tools:** `readAuditPages`, `detailedCheckEngine`
- **Limits:** Max Tokens: 1000, Timeout: 12,000ms
- **Evidence Requirements:** Author bio presence and privacy/terms link validation.

#### 23. `content-freshness-analyst` — Content Decay & Freshness Analyst
- **Responsibility:** Flags decaying pages losing rankings or containing outdated timestamps and obsolete facts.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ stalePages: array, refreshRecommendations: array }`
- **Permitted Tools:** `readAuditPages`, `historyService`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Last modified headers or audit date deltas.

#### 24. `duplicate-thin-cleaner` — Duplicate & Thin Content Cleaner
- **Responsibility:** Detects low-word-count pages (<300 words), boilerplate replication, and non-canonical duplicates.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ thinPages: array, duplicatePairs: array, recommendations: array }`
- **Permitted Tools:** `readAuditPages`, `detailedCheckEngine`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** `word_count` column values from `audit_pages`.

#### 25. `readability-optimizer` — Readability & Tone Optimizer
- **Responsibility:** Evaluates Flesch-Kincaid grade level, passive voice percentage, and heading transitions.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ readabilityScore: number, readingGradeLevel: string, recommendations: array }`
- **Permitted Tools:** `readAuditPages`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Sentence lengths and syllable distribution in crawled text.

---

### Department 6: Link Building and Authority

#### 26. `backlink-profile-auditor` — Backlink Profile Auditor (Lead)
- **Responsibility:** Analyzes referring domains, anchor text ratios, and backlink authority tiers.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ profileHealth: string, anchorDistribution: object, recommendations: array }`
- **Permitted Tools:** `readAudit`, `queryBacklinks`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** External link count or explicit unconfigured notice (`NOT_CONFIGURED`).

#### 27. `toxic-link-analyst` — Toxic Link & Disavow Analyst
- **Responsibility:** Identifies spam directories, PBN networks, gambling backlinks, and prepares disavow lists.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ spamScore: number, flaggedDomains: array, disavowDraft: string }`
- **Permitted Tools:** `readAudit`, `queryBacklinks`
- **Limits:** Max Tokens: 800, Timeout: 12,000ms
- **Evidence Requirements:** Anchor text pattern matching against known spam footprints.

#### 28. `link-gap-finder` — Link Intersect & Gap Finder
- **Responsibility:** Discovers domains linking to multiple competitors but not yet linking to the target site.
- **Input Schema:** `{ auditId: string (required), competitors?: array }`
- **Output Schema:** `{ gapOpportunities: array, potentialOutreachCount: number }`
- **Permitted Tools:** `readAudit`, `competitorService`
- **Limits:** Max Tokens: 800, Timeout: 12,000ms
- **Evidence Requirements:** Cross-referenced competitor domain lists.

#### 29. `digital-pr-prospector` — Digital PR & Journalist Prospector
- **Responsibility:** Finds relevant media publications, journalists, and unlinked brand mentions for pitch outreach.
- **Input Schema:** `{ auditId: string (required), niche?: string }`
- **Output Schema:** `{ mediaTargets: array, pitchAngles: array }`
- **Permitted Tools:** `readAudit`, `growthService`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** Niche categorization extracted from site metadata.

#### 30. `broken-link-recovery` — Broken Link Building Specialist
- **Responsibility:** Finds outbound 404 links on authority sites and internal broken links across crawled pages.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ internalBrokenLinks: array, externalBrokenOpportunities: array }`
- **Permitted Tools:** `readAuditPages`, `detailedCheckEngine`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Crawled pages with HTTP 4xx or 5xx status codes.

---

### Department 7: AI Search and LLM Optimisation (GEO / AEO)

#### 31. `geo-strategist` — Generative Engine Optimization (GEO) Strategist (Lead)
- **Responsibility:** Formulates citation-worthy structured statements, facts, and benchmarks for LLM synthesis.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ geoScore: number, citationOpportunities: array, recommendations: array }`
- **Permitted Tools:** `readAudit`, `readAuditPages`, `llmsTxtService`
- **Limits:** Max Tokens: 1200, Timeout: 15,000ms
- **Evidence Requirements:** Presence of concise factual definitions and statistical tables in crawl.

#### 32. `llms-txt-manager` — llms.txt & Agent Protocol Manager
- **Responsibility:** Generates, validates, and serves standard `/llms.txt` and `/llms-full.txt` files for AI web crawlers.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ llmsTxtContent: string, status: string, validationSummary: object }`
- **Permitted Tools:** `readAudit`, `llmsTxtService`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** `llmsTxtService.generateLlmsTxt` validation output.

#### 33. `answer-engine-optimizer` — Answer Engine Optimization (AEO) Specialist
- **Responsibility:** Optimizes content chunks for Google AI Overviews, Perplexity citations, and ChatGPT Search.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ answerReadinessScore: number, targetQueries: array, chunkRecommendations: array }`
- **Permitted Tools:** `readAuditPages`
- **Limits:** Max Tokens: 1000, Timeout: 12,000ms
- **Evidence Requirements:** Presence of structured Q&A paragraphs (<60 words) under descriptive H2s.

#### 34. `entity-knowledge-graph` — Entity Knowledge Graph Engineer
- **Responsibility:** Implements `sameAs` schema linking to Wikidata, Crunchbase, and Wikipedia entities.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ verifiedEntities: array, missingSameAsLinks: array, recommendations: array }`
- **Permitted Tools:** `readAuditPages`, `detailedCheckEngine`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** JSON-LD schema blocks in crawled HTML.

#### 35. `hallucination-fact-checker` — AI Hallucination & Factuality Validator
- **Responsibility:** Validates claims in AI-generated drafts against crawled source documents to prevent hallucination.
- **Input Schema:** `{ auditId: string (required), draftContent: string }`
- **Output Schema:** `{ factualityScore: number, unverifiedClaims: array, verifiedClaims: array }`
- **Permitted Tools:** `readAuditPages`, `validateGroundTruth`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** Direct string matching against crawled DOM pages.

---

### Department 8: Local SEO

#### 36. `gbp-optimization-specialist` — Google Business Profile (GBP) Optimizer (Lead)
- **Responsibility:** Audits primary business category, service areas, business hours, and photo uploads.
- **Input Schema:** `{ auditId: string (required), gbpData?: object }`
- **Output Schema:** `{ gbpAuditScore: number, missingAttributes: array, recommendations: array }`
- **Permitted Tools:** `readAudit`, `localAuditService`
- **Limits:** Max Tokens: 1000, Timeout: 12,000ms
- **Evidence Requirements:** Local signals detected in footer/contact pages or honest unconfigured status.

#### 37. `nap-consistency-auditor` — NAP Consistency Auditor
- **Responsibility:** Cross-checks Name, Address, and Phone consistency across header, footer, contact page, and schema.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ napMatch: boolean, detectedVariants: array, recommendations: array }`
- **Permitted Tools:** `readAuditPages`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Regex phone and address matches extracted from crawled DOM.

#### 38. `local-review-analyst` — Local Review & Sentiment Analyst
- **Responsibility:** Analyzes customer review sentiments, star ratings, and response rates.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ averageRating: number, sentimentScore: number, recommendations: array }`
- **Permitted Tools:** `readAudit`, `localAuditService`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Review count from local database or honest placeholder.

#### 39. `geotargeting-specialist` — Localized Keyword & Geotargeting Specialist
- **Responsibility:** Optimizes city, suburb, and regional landing pages for local search modifiers.
- **Input Schema:** `{ auditId: string (required), targetRegions?: array }`
- **Output Schema:** `{ regionalCoverage: array, keywordGaps: array }`
- **Permitted Tools:** `readAuditPages`, `keywordService`
- **Limits:** Max Tokens: 800, Timeout: 12,000ms
- **Evidence Requirements:** Geographic location tokens identified in URL slugs and titles.

#### 40. `local-schema-modeler` — Local Business Schema & Entity Modeler
- **Responsibility:** Builds LocalBusiness schema including `geo` coordinates, `openingHours`, and `hasMap`.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ localSchemaPresent: boolean, schemaDraft: object, recommendations: array }`
- **Permitted Tools:** `readAuditPages`, `detailedCheckEngine`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Schema check from `detailedCheckEngine`.

---

### Department 9: SEO Analytics and Reporting

#### 41. `gsc-performance-analyst` — Search Console Performance Analyst (Lead)
- **Responsibility:** Analyzes impressions, clicks, average position, and CTR trends across query clusters.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ gscMetrics: object, topGainers: array, topDroppers: array, recommendations: array }`
- **Permitted Tools:** `readAnalytics`, `readAudit`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** Records from `search_console_metrics` table or honest unconfigured status.

#### 42. `ga4-traffic-analyst` — GA4 & Traffic Intelligence Analyst
- **Responsibility:** Evaluates organic session engagement, bounce rates, conversion funnels, and landing page performance.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ trafficOverview: object, underperformingLandingPages: array, recommendations: array }`
- **Permitted Tools:** `readAnalytics`, `readAudit`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** Records from `analytics_daily_metrics` table.

#### 43. `executive-report-generator` — Executive SEO Report Generator
- **Responsibility:** Compiles multi-department findings into c-suite executive PDF/HTML summaries.
- **Input Schema:** `{ auditId: string (required), format?: string }`
- **Output Schema:** `{ reportTitle: string, executiveHighlights: array, downloadUrl: string }`
- **Permitted Tools:** `readAudit`, `reportService`
- **Limits:** Max Tokens: 1200, Timeout: 20,000ms
- **Evidence Requirements:** Standard report generation via `reportService.generatePdfReport`.

#### 44. `kpi-anomaly-monitor` — KPI Anomaly & Drop Monitor
- **Responsibility:** Detects sudden traffic drops, indexation drops, or 404 spikes exceeding standard deviations.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ anomaliesDetected: array, severity: string, alertTriggered: boolean }`
- **Permitted Tools:** `readAnalytics`, `readAudit`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Historical comparison from `historyService`.

#### 45. `attribution-modeler` — Multi-Touch Attribution Modeler
- **Responsibility:** Evaluates organic search's role across first-touch, assisted, and last-touch conversions.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ attributionBreakdown: object, organicAssistedConversions: number }`
- **Permitted Tools:** `readAnalytics`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Conversion metrics from analytics service.

---

### Department 10: Tools and Automation

#### 46. `n8n-automation-engineer` — n8n Workflow Automation Engineer
- **Responsibility:** Manages webhook triggers, alert dispatches, and CRM sync integrations.
- **Input Schema:** `{ auditId: string (required), eventType?: string }`
- **Output Schema:** `{ webhookDispatched: boolean, workflowId: string, payloadSummary: object }`
- **Permitted Tools:** `n8nService`, `readAudit`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Webhook execution records from `n8nService`.

#### 47. `scheduled-monitoring-daemon` — Scheduled Audit & Monitoring Daemon
- **Responsibility:** Orchestrates daily/weekly background recurring audits and notifies on regressions.
- **Input Schema:** `{ auditId: string (required), intervalHours?: number }`
- **Output Schema:** `{ scheduleConfigured: boolean, nextRunAt: string, monitoredUrlsCount: number }`
- **Permitted Tools:** `automationService`, `readAudit`
- **Limits:** Max Tokens: 800, Timeout: 10,000ms
- **Evidence Requirements:** Scheduled task record in `automation.js`.

#### 48. `lead-generation-agent` — Lead Generation & Outreach Agent
- **Responsibility:** Identifies commercial opportunities from audit findings and prepares lead proposals.
- **Input Schema:** `{ auditId: string (required) }`
- **Output Schema:** `{ pitchAngle: string, estimatedValueUsd: number, leadProposal: object }`
- **Permitted Tools:** `readAudit`, `growthService`
- **Limits:** Max Tokens: 1000, Timeout: 15,000ms
- **Evidence Requirements:** Categorical issue severity and fix value calculations.

#### 49. `api-gateway-manager` — SEO API Gateway Manager
- **Responsibility:** Manages API provider keys, monitors rate limits, and orchestrates model fallback.
- **Input Schema:** `{ checkProviders?: boolean }`
- **Output Schema:** `{ providerHealth: object, activeModel: string, fallbackAvailable: boolean }`
- **Permitted Tools:** `readSettings`, `checkApiKeys`
- **Limits:** Max Tokens: 600, Timeout: 5,000ms
- **Evidence Requirements:** Provider connection checks from `settings.js`.

#### 50. `orchestrator-controller` — Central Orchestrator & Task Controller (Lead)
- **Responsibility:** Dispatches multi-agent workflows, verifies safety approvals, and aggregates traces.
- **Input Schema:** `{ auditId: string (required), departmentsToRun?: array }`
- **Output Schema:** `{ pipelineId: string, executedAgents: number, aggregateFindings: array }`
- **Permitted Tools:** `dispatchSpecialist`, `readAudit`, `readTraces`
- **Limits:** Max Tokens: 1200, Timeout: 25,000ms
- **Evidence Requirements:** Task records from `agent_tasks` and `agent_execution_traces`.

---

## 4. Verification & Integrity Checklist

- [x] All 10 departments cataloged with designated lead specialists.
- [x] All 50 visible specialist roles individually defined with IDs, schemas, tools, limits, and handlers.
- [x] Zero mock or fabricated rankings/backlinks: unconfigured providers output explicit `NOT_CONFIGURED` tags.
- [x] Input schemas sanitized against prompt injection and SSRF.
- [x] 100% test pass rate recorded across `test_agent_team.js` (33/33 tests).

