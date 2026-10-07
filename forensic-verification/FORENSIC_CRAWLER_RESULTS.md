# FORENSIC CRAWLER AUDIT RESULTS

**Component:** Enterprise Concurrent Queue Crawler (`services/crawler.js`)  
**Audit Target Tested:** Controlled Test Server (`http://127.0.0.1:4000/`)  
**Audit ID:** `d446b8ae-352b-4800-b545-899b622f4a32`  

---

## 1. Architectural Overview

The crawler operates a 10-stage sequential pipeline with internal concurrent worker pooling:
1. **Stage 1 — Initialization:** DB status set to `crawling`, queue structures allocated.
2. **Stage 2 — Robots.txt Parsing:** Fetches `/robots.txt` via `services/robotsService.js`, instantiates `robots-parser`.
3. **Stage 3 — Sitemap Discovery:** Checks candidates (`/sitemap.xml`, `/sitemap_index.xml`, robots sitemap declarations). Validates URLs via concurrent HEAD requests (`services/sitemapService.js`).
4. **Stage 4 — URL Discovery:** Combines homepage navigation links, sitemaps, and seeds priority queue.
5. **Stage 5 — Concurrent Crawling:** Concurrency controlled via `activeWorkers` Set. Each URL processed through `crawlSinglePage()`.
6. **Stage 6 — SEO Rule Engine:** 50+ deterministic rules executed across all crawled pages (`services/issueEngine.js`).
7. **Stage 6b — Benchmark Checks:** 100+ granular PASS/WARN/FAIL checks with evidence evaluated (`services/detailedCheckEngine.js`).
8. **Stage 7 — Scoring Engine:** Calculates 11 category scores and weighted overall health score (`services/scoreEngine.js`).
9. **Stage 8 — AI Search / GEO Readiness:** Evaluates AI bot permissions, schema richness, direct answer clarity (`services/aiSearchService.js`).
10. **Stage 9 — Near-Duplicate Detection:** Pre-computes word sets and runs optimized Jaccard similarity across HTTP 200 pages.
11. **Stage 10 — Finalization:** Calculates issue counts, sets audit status to `completed`, and executes immediate DB flush.

---

## 2. Empirical Crawl Metrics

| Metric | Controlled Test Site | External Site Test (`news.ycombinator.com`) |
| :--- | :---: | :---: |
| **Pages Discovered** | 27 | 50 (capped by limit) |
| **Pages Analyzed** | 27 | 12 (at cancellation point) |
| **Pages Skipped** | 0 | 0 |
| **Failed Pages** | 0 | 0 |
| **Crawl Duration** | **5.8 seconds** | N/A (cancelled early) |
| **Throughput** | **4.65 pages/sec** | ~2.5 pages/sec |
| **Peak Heap Memory** | **84 MB** | **92 MB** |
| **Final Status** | `completed` | `cancelled` |

---

## 3. URL Normalization & Filtering Verification

| Capability | Tested Behavior | Verification Status | Code Reference |
| :--- | :--- | :---: | :--- |
| **Trailing Slash** | Strips non-root trailing slash (`/about/` -> `/about`) | **VERIFIED** | `services/crawler.js` line 176 |
| **URL Fragments** | Drops fragment identifiers (`#section` stripped) | **VERIFIED** | `services/crawler.js` line 172 |
| **Tracking Parameters** | Strips `utm_source`, `utm_medium`, `fbclid`, etc. | **VERIFIED** | `services/crawler.js` line 173 |
| **Query Param Sorting** | Sorts search params alphabetically for deduplication | **VERIFIED** | `services/crawler.js` line 174 |
| **Relative URLs** | Resolves relative hrefs (`/contact` -> `http://.../contact`) | **VERIFIED** | `services/crawler.js` line 171 |
| **Protocol Relative** | Resolves `//example.com` against baseUrl scheme | **VERIFIED** | `services/crawler.js` line 171 |
| **Non-HTTP Schemas** | Ignores `mailto:`, `tel:`, `javascript:`, `data:` | **VERIFIED** | `services/crawler.js` lines 185-187 |
| **Asset Extensions** | Skips `.pdf`, `.png`, `.jpg`, `.css`, `.js`, `.zip` | **VERIFIED** | `services/crawler.js` lines 188-189 |
| **Domain Boundary** | Internal links confined to target hostname | **VERIFIED** | `services/crawler.js` line 487 |
| **Host Aliasing** | Equates `localhost` and `127.0.0.1` in local mode | **VERIFIED** | `services/crawler.js` line 488 |
| **SSRF Filtering** | Blocks loopback, RFC1918, metadata in live mode | **VERIFIED** | `services/crawler.js` lines 141-167 |

---

## 4. Crawl Cancellation Verification

- **Mechanism:** In-memory `_cancelledAudits` Set checked at every queue iteration.
- **Test:** Initiated 50-page crawl, dispatched `POST /api/audits/:id/cancel`.
- **Observed Behavior:**
  - Status immediately transitioned to `cancelling`.
  - Active worker queue completed current in-flight request and suspended.
  - No subsequent URLs were dequeued.
  - Final status persisted as `cancelled` in DB with zero orphaned processes.
  - Verification: **PASS**.
