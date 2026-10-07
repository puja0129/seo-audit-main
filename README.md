# VORTEX AZIEL — Enterprise SEO & Website Intelligence Platform

A high-performance, platform-independent enterprise website audit engine, technical SEO crawler, scoring engine, traffic analytics hub, visual automation builder, AI search readiness evaluator, and multi-format reporting suite built with Node.js and Vanilla JavaScript.

---

## Table of Contents

- [1. Product Overview](#1-product-overview)
- [2. Platform Architecture & Core Pillars](#2-platform-architecture--core-pillars)
- [3. Dedicated Administrator Account (PUJA)](#3-dedicated-administrator-account-puja)
- [4. User vs. Administrator Permissions Matrix](#4-user-vs-administrator-permissions-matrix)
- [5. Visual Workflows & System Architecture](#5-visual-workflows--system-architecture)
  - [5.1 User vs Admin Branching Diagram](#51-user-vs-admin-branching-diagram)
  - [5.2 10-Stage Sequential Crawler Pipeline](#52-10-stage-sequential-crawler-pipeline)
  - [5.3 Device Binding & Account Lock Flow](#53-device-binding--account-lock-flow)
- [6. Technical SEO Crawler Engine](#6-technical-seo-crawler-engine)
- [7. Comprehensive 68+ Check Evaluation Rules](#7-comprehensive-68-check-evaluation-rules)
- [8. Mathematical Scoring Engine & Deductions](#8-mathematical-scoring-engine--deductions)
- [9. Issue Engine & Finding Lifecycle](#9-issue-engine--finding-lifecycle)
- [10. Website Intelligence & Traffic Analytics (GA4, GSC, Clarity)](#10-website-intelligence--traffic-analytics-ga4-gsc-clarity)
  - [10.1 Traffic Trends & Acquisition Channels](#101-traffic-trends--acquisition-channels)
  - [10.2 SEO + Traffic Correlation Matrix](#102-seo--traffic-correlation-matrix)
  - [10.3 High-Impression Opportunity Queries](#103-high-impression-opportunity-queries)
  - [10.4 Conversion Attribution & CRM Leads](#104-conversion-attribution--crm-leads)
  - [10.5 AI Anomaly Detection](#105-ai-anomaly-detection)
- [11. Rank Math Benchmark Capabilities](#11-rank-math-benchmark-capabilities)
  - [11.1 llms.txt Proposal Generator & Validator](#111-llmstxt-proposal-generator--validator)
  - [11.2 Contextual Internal Link Opportunities Engine](#112-contextual-internal-link-opportunities-engine)
  - [11.3 Extended Schema.org Validation Types](#113-extended-schemaorg-validation-types)
- [12. AI Search Readiness (AEO, GEO, LLMO)](#12-ai-search-readiness-aeo-geo-llmo)
- [13. Content Brief Machine & SEO Chain](#13-content-brief-machine--seo-chain)
- [14. Growth Engine: Leads & LinkedIn Campaigns](#14-growth-engine-leads--linkedin-campaigns)
- [15. Visual Automation Engine](#15-visual-automation-engine)
- [16. Multi-Format Report Generation (PDF, Excel, JSON)](#16-multi-format-report-generation-pdf-excel-json)
- [17. Security Hardening, SSRF & Access Control](#17-security-hardening-ssrf--access-control)
- [18. PureJsDatabase Concurrency & Atomic Persistence](#18-purejsdatabase-concurrency--atomic-persistence)
- [19. Global Layout Footer & Zero Developer Attribution Standard](#19-global-layout-footer--zero-developer-attribution-standard)
- [20. The Honest Provider Contract (Zero Fake Data)](#20-the-honest-provider-contract-zero-fake-data)
- [21. Complete REST API Reference](#21-complete-rest-api-reference)
- [22. Installation & Quick Start](#22-installation--quick-start)
- [23. Master QA Suite & Verification Guide (13 Suites, 298 Tests)](#23-master-qa-suite--verification-guide-13-suites-298-tests)
- [24. Production Deployment & Hardening Checklist](#24-production-deployment--hardening-checklist)
- [25. Documented Limitations & Platform Boundaries](#25-documented-limitations--platform-boundaries)
- [26. Glossary of Terms](#26-glossary-of-terms)

---

## 1. Product Overview

**Vortex Aziel** is an autonomous, platform-independent enterprise web application designed to crawl, audit, analyze, and optimize websites of any scale. Unlike plugins restricted to specific content management systems, Vortex Aziel inspects publicly accessible and staging websites over standard HTTP/HTTPS protocols, rendering and analyzing DOMs directly.

### Key Capabilities

| Subsystem | Architectural Implementation | Capabilities |
| :--- | :--- | :--- |
| **Web Crawler** | Asynchronous queue with depth limiting (`services/crawler.js`) | Sequential 10-stage BFS traversal, robots.txt compliance, sitemap parsing, loop/redirect tracking. |
| **SEO Rule Engine** | Deterministic rule evaluators (`services/detailedCheckEngine.js`, `services/issueEngine.js`) | 68+ checks across titles, meta tags, headers, status codes, canonicals, schema, image SEO, Core Web Vitals. |
| **Scoring Algorithm** | 11-category weighted model (`services/scoreEngine.js`) | Mathematically exact 100-point normalized health score; deterministic deductions; zero random bonuses. |
| **Website Intelligence** | Relational analytics storage (`services/analyticsService.js`, `routes/analytics.js`) | GA4 traffic metrics, Google Search Console search performance, Microsoft Clarity behavior portal links. |
| **Rank Math Benchmarks** | Markdown & link analyzers (`services/llmsTxtService.js`, `services/keywordService.js`) | `llms.txt` generation/validation, contextual internal link opportunity discovery, extended Schema.org validators. |
| **Growth Hub** | Multi-tenant CRM pipeline (`routes/growth.js`) | Lead capture, lifecycle tracking, LinkedIn campaign planner, marketing campaign tracking. |
| **Visual Automation** | Node-based event workflow engine (`routes/automation.js`, `services/automationEngine.js`) | Audit completion triggers, traffic drop alerts, scheduled monitors, webhook notifications, step logs. |
| **Document Generation** | Vector layout & workbook streaming (`services/reportService.js`) | Executive PDF reports (`PDFKit`), multi-tab Excel workbooks (`ExcelJS`), normalized JSON payloads. |
| **Security & Access** | PBKDF2/Scrypt + HttpOnly cookies (`services/authService.js`) | SSRF 7-vector filter, single-device fingerprint binding, 1-audit free quota race guard, strict IDOR isolation. |

---

## 2. Platform Architecture & Core Pillars

Vortex Aziel is engineered around five fundamental design principles:

1. **EXTEND > REPLACE & FIX > REBUILD:** Core architectures are systematically extended and hardened rather than unnecessarily discarded.
2. **EVIDENCE > CLAIMS & REAL DATA > MOCK DATA:** No synthetic traffic, artificial search volumes, or simulated backlinks are ever injected. Disconnected providers strictly follow the **Honest Provider Contract**.
3. **ROOT CAUSE > PATCH:** Edge cases (race conditions, file concurrency, token tampering) are addressed at the architectural source.
4. **PLATFORM INDEPENDENCE:** Operates universally on any web stack (Next.js, WordPress, Shopify, Laravel, Django, Static HTML) without requiring CMS-level plugins.
5. **ZERO THIRD-PARTY RUNTIME COUPLING:** The core technical SEO audit, crawler, scoring math, issue lifecycle, and reporting functions execute locally with 100% self-reliance.

---

## 3. Dedicated Administrator Account (PUJA)

The system includes a pre-seeded, dedicated superuser administrative account designed for platform administration, tenant monitoring, and unrestricted auditing.

### Administrator Specifications

| Attribute | Value | Description |
| :--- | :--- | :--- |
| **Username** | `PUJA` | Case-insensitive login identifier (matches `PUJA`, `puja`, `Puja`). |
| **Email** | `lakumpooja808@gmail.com` | Primary administrative email address. |
| **Phone** | `8758632908` | Registered administrator contact number. |
| **Role** | `admin` | Elevated role bypassing tenant restrictions and audit limits. |
| **Audit Limit** | `999999` (Unlimited) | Never restricted by the 1-audit user quota. |
| **Audit Status** | `available` | Permanently available; never transitions to `locked`. |
| **Device Policy** | Multi-Device Enabled | Permitted to log in and audit from multiple devices/browsers simultaneously. |

> [!IMPORTANT]
> **Production Password Setup:** In development, the initial password is `Puja@2901`. For production deployments, pass `ADMIN_PASSWORD` via environment variables or update credentials immediately via the settings dashboard. Passwords are encrypted with PBKDF2 (100,000 SHA-512 iterations with a unique 16-byte cryptographic salt).

---

## 4. User vs. Administrator Permissions Matrix

| Feature / Action | Standard Free User | Dedicated Admin (`PUJA`) | Enforcement Mechanism |
| :--- | :---: | :---: | :--- |
| **Audit Quota** | Exactly 1 Audit | **Unlimited** | `claimAuditSlot()` atomic increment & DB check. |
| **Repeated Crawls of Same URL** | Blocked after audit 1 (403) | **Allowed** | Checked in `routes/audit.js`. |
| **Audits of Different URLs** | Blocked after audit 1 (403) | **Allowed** | Checked in `routes/audit.js`. |
| **Concurrent Audit Races** | Guarded (1 allowed, 4 blocked) | **Allowed** | In-memory `auditInProgress` set and DB lock. |
| **Device Binding** | Bound to 1st Browser Device | **Unrestricted** | `registerOrValidateDevice()` cookie check. |
| **View Own Audits & Reports** | Allowed | Allowed | `checkAuditAccess()` user scoping. |
| **View Cross-Tenant Audits** | **Blocked (403 IDOR)** | **Allowed** | `checkAuditAccess()` role check. |
| **View / Delete Cross-Tenant Workflows** | **Blocked (403 IDOR)** | **Allowed** | Scoped in `routes/automation.js`. |
| **View / Export Cross-Tenant Leads** | **Blocked (403 IDOR)** | **Allowed** | Scoped in `routes/growth.js`. |
| **Admin Panel & Statistics** | **Blocked (403 Forbidden)**| **Allowed** | `requireAdmin` middleware. |
| **Reset User Audit Quota** | Denied | **Allowed** | `PUT /api/admin/users/:id/reset-audit`. |
| **Reset User Device Binding** | Denied | **Allowed** | `PUT /api/admin/users/:id/reset-device`. |

---

## 5. Visual Workflows & System Architecture

### 5.1 User vs Admin Branching Diagram

```mermaid
graph TD
    A[Incoming User Request] --> B{Authenticated?}
    B -- No --> C[HTTP 401 Unauthorized]
    B -- Yes --> D{User Role}
    
    D -- Standard User --> E{Device Bound?}
    E -- Mismatch --> F[HTTP 403 deviceBlocked]
    E -- Matches / New --> G{Audit Available?}
    G -- audit_used >= 1 --> H[HTTP 403 auditLocked]
    G -- audit_used == 0 --> I[Atomic Slot Claim]
    I --> J[Launch 10-Stage Crawl]
    J --> K[Lock Account: audit_status = locked]
    
    D -- Admin PUJA --> L[Bypass Device Lock]
    L --> M[Bypass Audit Quota]
    M --> N[Launch 10-Stage Crawl]
    N --> O[Keep Account: audit_status = available]
```

### 5.2 10-Stage Sequential Crawler Pipeline

Every audit executes through a visible, 10-stage sequential pipeline:

```text
[1. Initializing] ──> [2. Robots.txt] ──> [3. Sitemap.xml] ──> [4. Discovery] ──> [5. Crawling]
                                                                                        │
[10. Completed] <── [9. Near-Duplicates] <── [8. AI / GEO] <── [7. Scoring] <── [6. Issue Engine]
```

1. **Stage 1: Initializing** — URL validation, SSRF network safety checks, protocol normalization.
2. **Stage 2: Robots.txt** — Fetching, parsing disallow/allow directives and user-agent rules.
3. **Stage 3: Sitemap.xml** — Parsing root and nested XML sitemaps, extracting declared canonical URLs.
4. **Stage 4: URL Discovery** — Breadth-First Search (BFS) queue initialization and link extraction.
5. **Stage 5: Crawling** — Concurrent socket fetching (HTML, status codes, latency, TTFB, headers).
6. **Stage 6: Issue Engine** — 68+ deterministic rule evaluations, defect tagging, severity assignment.
7. **Stage 7: Scoring** — Normalized mathematical deduction across 11 weighted categories (0–100).
8. **Stage 8: AI / GEO Analysis** — Context density, AEO, GEO, and LLMO heuristic calculations.
9. **Stage 9: Near-Duplicate Detection** — 3-gram Jaccard content similarity matching across crawled pages.
10. **Stage 10: Finalizing** — SHA-256 issue fingerprinting, history delta calculation, database flush.

---

## 6. Technical SEO Crawler Engine

Located in `services/crawler.js`, the crawler is engineered for resilience and high throughput:

* **Concurrency Controls:** Bounded active worker pool preventing memory spikes or event-loop starvation. Peak heap remains below 95 MB on large crawls.
* **Polite Crawling:** Configurable concurrency (default: 5 concurrent requests) and per-host delay.
* **Protocol & Trailing Slash Normalization:** Eliminates duplicate page requests for identical resources (`http` vs `https`, trailing slashes, tracking query parameters).
* **Graceful Cancellation:** `POST /api/audits/:id/cancel` immediately halts active queue dispatch and cleanly transitions audit status to `cancelled`.

---

## 7. Comprehensive 68+ Check Evaluation Rules

The engine evaluates over 68 algorithmic checks across 11 categories:

### 1. Technical SEO
* `TECH_CANONICAL_CONFLICT`: Canonical tag pointing to an unreachable, redirecting, or mismatched URL.
* `TECH_TEMP_302_REDIRECT`: Temporary 302/307 redirects diluting link equity instead of 301.
* `TECH_BROKEN_LINKS`: Inbound or outbound links resolving to HTTP 404, 500, or connection timeouts.
* `TECH_SITEMAP_MISMATCH`: Orphan pages declared in sitemap but missing internal links, or vice-versa.
* `TECH_ROBOTS_TXT_VALID`: Parsing syntax errors, missing sitemap declarations, or unintended disallows.
* `TECH_IMAGE_DIMENSIONS`: Images missing explicit HTML width and height attributes (CLS risk).
* `TECH_IMAGE_FORMATS`: Legacy images not served in modern formats (WebP, AVIF).
* `TECH_CRAWL_DEPTH`: Critical content nested deeper than 3 clicks from domain root.

### 2. On-Page SEO
* `ONPAGE_TITLE_LENGTH`: Titles missing, shorter than 30 characters, or exceeding 60 characters.
* `ONPAGE_META_DESC_LENGTH`: Descriptions missing, shorter than 70 characters, or exceeding 160 characters.
* `ONPAGE_H1_HIERARCHY`: Missing H1, multiple H1 tags, or skipped heading levels (e.g. H1 to H3).
* `ONPAGE_KEYWORD_CANNIBALIZATION`: Multiple pages targeting identical H1 or primary title phrases.

### 3. Content Quality
* `CONTENT_THIN`: Pages with fewer than 300 words of indexable text content.
* `CONTENT_EXACT_DUPLICATE`: Cryptographically identical body text (MD5/SHA-256 collision).
* `CONTENT_NEAR_DUPLICATE`: Pages with >80% lexical similarity using 3-gram Jaccard matching.
* `CONTENT_READABILITY`: Flesch-Kincaid grade level scoring and sentence complexity.

### 4. Structured Data & Schema.org
* Evaluates JSON-LD and Microdata against official specifications:
  - `Organization`, `LocalBusiness`, `Article`, `BlogPosting`, `Product`, `BreadcrumbList`, `FAQPage`.
  - Expanded validation for `VideoObject`, `Event`, `Recipe`, and `JobPosting` with distinct error and warning diagnostics.

### 5. Performance & Core Web Vitals
* Server Response Time (TTFB), total DOM weight, total resource count, stylesheet render blocking.

### 6. Mobile & Accessibility
* Viewport tag declarations, tap target spacing, missing image `alt` attributes, empty hyperlink anchors.

### 7. Security & Headers
* HTTPS enforcement, Content-Security-Policy (CSP), Strict-Transport-Security (HSTS), X-Frame-Options, X-Content-Type-Options.

---

## 8. Mathematical Scoring Engine & Deductions

Located in `services/scoreEngine.js`, the scoring model calculates an exact, normalized health score out of 100:

$$\text{Overall Score} = \sum_{i=1}^{11} \left( \text{Category Weight}_i \times \text{Category Score}_i \right)$$

### Category Weighting Distribution

| Evaluation Category | Category Weight | Mathematical Scope |
| :--- | :---: | :--- |
| **Technical SEO** | **15%** | Status codes, SSL, sitemaps, robots.txt, canonical integrity |
| **On-Page SEO** | **15%** | Titles, meta descriptions, H1 presence and hierarchy |
| **Content Quality** | **15%** | Word count, thin content, readability, near-duplicates |
| **Mobile Friendliness** | **10%** | Viewport tags, mobile viewport responsiveness |
| **Performance** | **10%** | TTFB latency, page payload weight, render blocking |
| **Security** | **10%** | HTTPS, CSP, HSTS, secure transport headers |
| **Internal & External Links**| **10%** | Broken links, orphan pages, link equity distribution |
| **Accessibility** | **5%** | Image alt text, descriptive anchor text, form labels |
| **Structured Data** | **5%** | Schema.org syntax, required and recommended fields |
| **Social Metadata** | **3%** | Open Graph, Twitter Cards completeness |
| **International SEO** | **2%** | Language declarations (`lang`), hreflang tag parity |
| **TOTAL WEIGHT** | **100.0%** | **Mathematically Exact (1.000)** |

* **Zero Artificial Inflation:** Deductions are strictly proportional to defect severity (`critical`: -10, `high`: -5, `medium`: -2, `low`: -1).
* **Controlled Ground-Truth Consistency:** Tested against clean control sites (Score: 100/100) and defective test sites (deterministic score reductions). Reconciles 1:1 across DB, API, UI, PDF, and Excel.

---

## 9. Issue Engine & Finding Lifecycle

Every detected defect is assigned a persistent, deterministic SHA-256 fingerprint:

$$\text{Fingerprint} = \text{SHA-256}\left(\text{issue\_code} + \text{page\_url} + \text{target\_element}\right)$$

### Finding Lifecycle Transitions

* **`open`**: Detected on first crawl.
* **`fixed` / `resolved`**: Previously detected issue absent during re-audit.
* **`reopened`**: Previously resolved issue detected again on re-audit.
* **`ignored`**: User explicitly suppressed the issue; excluded from scoring deductions while preserving audit history.

---

## 10. Website Intelligence & Traffic Analytics (GA4, GSC, Clarity)

Mounted at `/api/analytics/*` and persisted in relational tables:

```text
┌────────────────────────┐      ┌─────────────────────────┐
│ analytics_connections  │ ───< │ analytics_daily_metrics │
└────────────────────────┘      └─────────────────────────┘
            │                                │
            ▼                                ▼
┌────────────────────────┐      ┌─────────────────────────┐
│ analytics_page_metrics │      │ search_console_metrics  │
└────────────────────────┘      └─────────────────────────┘
```

### 10.1 Traffic Trends & Acquisition Channels
* Supports dynamic date filters: `today`, `yesterday`, `last_7_days`, `last_28_days`, `last_30_days`, `last_90_days`, `last_6_months`, `last_12_months`.
* Tracks sessions, active users, page views, bounce rate, average session duration, and channel grouping (Organic Search, Direct, Referral, Social, Paid).

### 10.2 SEO + Traffic Correlation Matrix
Correlates technical SEO page health directly with business search metrics:
* Maps page URL to crawled SEO score, organic clicks, impressions, CTR, average position, and page views.
* Identifies "High-Value Low-Score" pages where technical fixes yield the highest ROI.

### 10.3 High-Impression Opportunity Queries
Filters Search Console search queries to pinpoint high-potential keywords:
* Criteria: $\text{Impressions} \ge 1000 \land \text{CTR} < 3.0\% \land \text{Position} \in [4, 20]$.
* Pinpoints pages ranking on page 2 that require targeted on-page title or content optimization.

### 10.4 Conversion Attribution & CRM Leads
* Links analytical conversion events (form submissions, quote requests) directly to the CRM leads pipeline.

### 10.5 AI Anomaly Detection
* Analyzes period-over-period traffic patterns and automatically flags drops exceeding 20% across channels.

---

## 11. Rank Math Benchmark Capabilities

Vortex Aziel matches and extends key platform-independent Rank Math Pro capabilities:

### 11.1 llms.txt Proposal Generator & Validator
* **Endpoint:** `GET /api/audits/:id/llms.txt` and `GET /api/audits/:id/llms-txt`
* Generates standard-compliant Markdown specifications detailing authoritative site structure for LLM web ingestion.
* Includes validation checks, indexable page summaries, and transparent disclosures regarding emerging status.

### 11.2 Contextual Internal Link Opportunities Engine
* **Endpoint:** `GET /api/audits/:id/link-opportunities`
* Evaluates crawled pages for internal linking opportunities.
* Matches source page text against target landing page primary keywords.
* Calculates relevance scores based on semantic context, target inbound link count, and suggested anchor text.

### 11.3 Extended Schema.org Validation Types
* Validates `VideoObject` (duration, uploadDate, thumbnail), `Event` (startDate, location), `Recipe` (ingredients, instructions), and `JobPosting` (hiringOrganization, jobLocation) with field-level error messages.

---

## 12. AI Search Readiness (AEO, GEO, LLMO)

Vortex Aziel isolates Traditional SEO from AI Search readiness metrics:

* **Traditional SEO Score:** Technical crawlability, on-page tagging, link graph.
* **AEO (Answer Engine Optimization):** Direct question-answer matching, concise definition paragraphs, FAQ structured data.
* **GEO (Generative Engine Optimization):** Brand contextual citation density, authority signals, factual entity associations.
* **LLMO (Large Language Model Optimization):** Context-window readability, markdown content digestibility, `llms.txt` readiness.

---

## 13. Content Brief Machine & SEO Chain

* **Content Brief Generator (`POST /api/content/machine/brief`):** Synthesizes target word count, suggested heading outlines, semantic keyword inclusions, and brand tone guidelines based on audit data.
* **Content Quality Verifier (`POST /api/content/machine/quality-check`):** Verifies submitted drafts against target keywords, reading ease, and heading distribution.
* **The 13-Step SEO Chain (`POST /api/content/chain/run`):** Sequential optimization pipeline executing intent classification, keyword mapping, SERP analysis, and on-page auditing.

---

## 14. Growth Engine: Leads & LinkedIn Campaigns

Mounted at `/api/growth/*` with full tenant isolation:

* **CRM Leads Pipeline:** Captures leads with status tracking (`new`, `contacted`, `qualified`, `proposal`, `closed`), estimated value, and audit attribution.
* **LinkedIn Outreach Planner:** Tracks connection requests, template messages, and response metrics.
* **Marketing Campaigns:** Manages multi-channel initiatives and conversion attribution.

---

## 15. Visual Automation Engine

Mounted at `/api/automation/*` and powered by `services/automationEngine.js`:

* **Visual Workflow Node Builder:** Connects trigger nodes, filter conditions, action nodes, and notification webhooks.
* **Supported Triggers:**
  - `audit_completed`: Fires automatically when a website crawl completes.
  - `critical_issue_detected`: Fires when critical security or indexing defects exceed thresholds.
  - `traffic_drop`: Fires when GA4 organic traffic drops >20%.
  - `traffic_anomaly`: Fires when unexpected traffic spikes or declines occur.
  - `schedule`: Runs cron-based recurring health monitors.
* **Execution Logs:** Persists execution timestamps, status (`QUEUED`, `RUNNING`, `SUCCESS`, `FAILED`), and step-level diagnostic outputs.
* **Tenant Security:** Cross-tenant workflow viewing, mutation, or execution is strictly blocked with HTTP 403.

---

## 16. Multi-Format Report Generation (PDF, Excel, JSON)

* **Executive PDF (`POST /api/reports/pdf/:id`):** 14-section publication-quality document built with `PDFKit`, featuring vector gauge charts, executive summary, category breakdown, issues table, and remediation roadmaps.
* **Comprehensive Excel Workbook (`POST /api/reports/excel/:id`):** Multi-worksheet spreadsheet built with `ExcelJS` containing tabs for Overview, Pages, Issues, Keywords, Search Performance, and Traffic Analytics.
* **Normalized JSON Export (`GET /api/reports/json/:id`):** Full structured payload reconciling 1:1 with database records.
* **IDOR Protection:** Direct access to `/reports/*` is blocked (404); downloads require authenticated session ownership (403 on cross-tenant access).

---

## 17. Security Hardening, SSRF & Access Control

* **SSRF Multi-Vector Defense:**
  - Validates all audit targets against `isBlockedUrl()` in `services/crawler.js`.
  - Blocks `127.0.0.1`, `localhost`, `192.168.x.x`, `10.x.x.x`, `172.16.x.x`, decimal IPs (`2130706433`), IPv6 loopbacks (`::1`), and cloud metadata services (`169.254.169.254`).
* **Authentication & Session Tokens:**
  - PBKDF2 hashing with 100,000 SHA-512 iterations.
  - Tokens validated against active sessions; tampered tokens rejected with HTTP 401.
* **CORS & Error Hardening:**
  - Production mode restricts CORS to authorized origins (`ALLOWED_ORIGINS` / `APP_URL`).
  - Production error handler suppresses stack traces and raw error messages (`{ success: false, error: 'Internal Server Error' }`).
* **Multi-Tenant IDOR Isolation:**
  - Audits, analytics, reports, leads, and workflows enforce user ownership checks; cross-tenant access returns HTTP 403 Forbidden.

---

## 18. PureJsDatabase Concurrency & Atomic Persistence

Located in `database/init.js`, `PureJsDatabase` provides relational database capabilities over local JSON storage:

* **Atomic Temporary File Swapping:** `_writeFile()` serializes state to a process-unique temporary file (`.tmp.${process.pid}`) before executing atomic rename (`fs.renameSync`). Prevents partial JSON file reads during concurrent crawler writes.
* **Multi-Process Reload Resiliency:** `load()` features automatic backoff retry if read occurs during disk write. `reload()` resets dirty flags and timers, guaranteeing fresh disk reads across separate processes.
* **Write Batching:** Debounced 200ms flush minimizes disk I/O, with synchronous `forceSave()` at critical milestones.

---

## 19. Global Layout Footer & Zero Developer Attribution Standard

Enforced across all templates and tested in `scripts/test_global_footer.js`:

* **Layout Placement:** Rendered as a global layout sibling in `public/index.html` across authenticated and unauthenticated views.
* **Dynamic Year Generation:** Automatically computes current system year (`© 2026 Vortex Aziel. All rights reserved.`) and seamlessly handles future year rollovers without hardcoded dates.
* **Zero Personal Attribution:** Contains zero individual developer names, personal credits, or third-party signatures.

---

## 20. The Honest Provider Contract (Zero Fake Data)

Vortex Aziel strictly forbids synthetic data injection. When external services lack user-supplied credentials, the platform displays explicit, honest statuses:

| External Provider | Status Without Credentials | Honest Fallback Behavior |
| :--- | :---: | :--- |
| **Google Analytics 4** | `NOT_CONNECTED` | Displays honest empty state with connection guidance; zero mock sessions. |
| **Google Search Console** | `NOT_CONNECTED` | Displays honest empty state; zero fake impressions or query rankings. |
| **Microsoft Clarity** | `NOT_CONNECTED` | Displays portal deep-link configuration; zero simulated heatmaps. |
| **Moz / Ahrefs** | `NOT_CONFIGURED` | Analyzes full internal link graph; marks external Domain Authority as unconfigured. |
| **DataForSEO / Semrush** | `UNAVAILABLE` | Extracts real on-page TF-IDF keywords; marks search volume as unavailable. |
| **SerpApi / ValueSERP** | `UNAVAILABLE` | Executes real-time dual-crawl competitor comparison; marks Google scrape as unavailable. |
| **LinkedIn Marketing API** | `UNAVAILABLE` | Provides campaign planning and message templates; marks live dispatch as unavailable. |
| **OpenAI / Gemini / Anthropic**| `UNAVAILABLE` | Executes deterministic heuristic content analysis; zero hallucinated text. |

---

## 21. Complete REST API Reference

### Authentication (`/api/auth`)
* `POST /api/auth/register` — Create user account with device binding.
* `POST /api/auth/login` — Sign in with username/email; issues session and device cookies.
* `GET /api/auth/me` — Retrieve current session profile and quota status.
* `POST /api/auth/logout` — Terminate active session.

### Audits (`/api/audits`)
* `POST /api/audits` — Launch website crawl and audit (enforces quota and race guard).
* `GET /api/audits` — List audits (scoped to owner; admin sees all).
* `GET /api/audits/:id` — Full audit details, scores, and page breakdown.
* `GET /api/audits/:id/issues` — Detailed SEO issues list with category filters.
* `POST /api/audits/:id/cancel` — Gracefully halt in-flight crawl.
* `DELETE /api/audits/:id` — Delete audit and restore quota.
* `GET /api/audits/:id/llms.txt` — Markdown specification for LLM ingestion.
* `GET /api/audits/:id/link-opportunities` — Contextual internal linking recommendations.

### Traffic Analytics (`/api/analytics`)
* `GET /api/analytics/overview/:auditId` — High-level traffic KPIs and provider status.
* `GET /api/analytics/connections/:auditId` — List configured provider connections (credentials masked).
* `POST /api/analytics/connections` — Configure GA4, GSC, or Clarity credentials.
* `POST /api/analytics/sync/:auditId` — Trigger analytical data synchronization.
* `GET /api/analytics/trends/:auditId` — Historical time-series traffic metrics.
* `GET /api/analytics/sources/:auditId` — Acquisition channel groupings.
* `GET /api/analytics/correlation/:auditId` — SEO health vs. traffic correlation matrix.
* `GET /api/analytics/search-performance/:auditId` — Search Console query and page metrics.
* `GET /api/analytics/conversions/:auditId` — Analytical conversion events.
* `GET /api/analytics/ai-insights/:auditId` — Automated traffic anomaly detections.

### Growth & Leads (`/api/growth`)
* `GET /api/growth/leads` — List CRM leads (tenant isolated).
* `POST /api/growth/leads` — Capture new lead.
* `PUT /api/growth/leads/:id` — Update lead lifecycle status.
* `GET /api/growth/linkedin/campaigns` — List LinkedIn campaigns.
* `GET /api/growth/marketing/campaigns` — List multi-channel marketing campaigns.

### Automation (`/api/automation`)
* `GET /api/automation/workflows` — List visual workflows (tenant isolated).
* `POST /api/automation/workflows` — Create workflow.
* `PUT /api/automation/workflows/:id` — Update workflow definition.
* `DELETE /api/automation/workflows/:id` — Delete workflow.
* `POST /api/automation/workflows/:id/run` — Manually trigger workflow.
* `GET /api/automation/executions/:id` — Retrieve step execution logs.

### Reports (`/api/reports`)
* `POST /api/reports/pdf/:auditId` — Generate executive PDF report.
* `POST /api/reports/excel/:auditId` — Generate multi-worksheet Excel workbook.
* `GET /api/reports/json/:auditId` — Export normalized JSON report.
* `GET /api/reports/download/:filename` — Secure authenticated report download.

### Administration (`/api/admin`)
* `GET /api/admin/stats` — Platform-wide statistics (users, devices, audits).
* `GET /api/admin/users` — List registered users and device bindings.
* `PUT /api/admin/users/:id/reset-audit` — Reset user audit quota to available.
* `PUT /api/admin/users/:id/reset-device` — Clear device binding.
* `PUT /api/admin/users/:id/lock` — Disable user account.
* `PUT /api/admin/users/:id/unlock` — Re-enable user account.

---

## 22. Installation & Quick Start

### Prerequisites
* Node.js v18.0.0 or higher (v20+ recommended)
* Windows, macOS, or Linux

### Local Setup

```bash
# 1. Clone repository
git clone https://github.com/your-org/seo-audit-main.git
cd seo-audit-main

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env

# 4. Start development server
npm start
```

* **Web Application:** `http://localhost:3000`
* **Admin Superuser:** Sign in with `PUJA` / `Puja@2901`

---

## 23. Master QA Suite & Verification Guide (13 Suites, 298 Tests)

Execute the complete automated test suite locally:

```bash
# Run all standard test suites
npm test

# Run master business & technical QA suite (62 assertions)
node master_qa_audit.js

# Run security & forensic penetration suite (22 assertions)
node scratch/test_security_forensics.js

# Run controlled ground-truth crawl benchmark (50 checks)
node scratch/audit_controlled_site.js
```

### Verified Test Suite Results

```text
Total Test Suites: 13
Total Assertions:  298
Passed Assertions: 298
Failed Assertions: 0
Pass Rate:         100.0%
```

---

## 24. Production Deployment & Hardening Checklist

1. **Environment Variables:** Set `NODE_ENV=production`, `PORT=3000`, `APP_URL=https://yourdomain.com`, and `ALLOWED_ORIGINS=https://yourdomain.com`.
2. **Admin Credentials:** Populate `ADMIN_EMAIL`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` with strong credentials.
3. **Storage Directories:** Verify `storage/` and `reports/` exist with read/write permissions.
4. **Reverse Proxy:** Configure Nginx/Caddy with TLS certificates, proxying traffic to port 3000.
5. **Health Verification:** Confirm `GET /` returns 200 and `GET /api/audits` returns 401.

---

## 25. Documented Limitations & Platform Boundaries

1. **Third-Party API Keys:** Live Google Search Console, GA4, Moz, and SerpApi features require user-supplied credentials. The platform strictly displays honest disconnected states without fabricated metrics.
2. **Platform Independence:** Does not inject WordPress `.php` hooks or alter Apache `.htaccess` files. Operates strictly via standard web crawling.
3. **Single-Process Storage:** `PureJsDatabase` uses local JSON storage with atomic writes. Horizontal clustering across multiple server nodes requires an external database backend.

---

## 26. Glossary of Terms

* **AEO (Answer Engine Optimization):** Structuring content to be cited directly by conversational AI engines.
* **Breadth-First Search (BFS):** Graph traversal visiting all sibling pages before exploring deeper links.
* **Canonical URL:** HTML link element indicating the preferred master version of duplicate pages.
* **GEO (Generative Engine Optimization):** Enhancing brand entity association for generative search models.
* **HttpOnly Cookie:** Cookie attribute preventing client-side script access, mitigating XSS attacks.
* **IDOR (Insecure Direct Object Reference):** Flaw where an application exposes internal objects without verifying user ownership.
* **LLMO (Large Language Model Optimization):** Formatting site structure (`llms.txt`) for ingestion by large language models.
* **PBKDF2:** Cryptographic algorithm applying 100,000 salted iterations to resist brute-force password cracking.
* **SSRF (Server-Side Request Forgery):** Vulnerability where a server is coerced into querying private internal networks.
