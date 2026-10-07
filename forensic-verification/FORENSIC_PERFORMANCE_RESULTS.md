# FORENSIC PERFORMANCE & SCALABILITY AUDIT RESULTS

**Component:** Performance & Concurrency Subsystem  
**Testing Hardware:** Windows Server Environment | Node.js v22.14.0  
**Audit Target:** Controlled Test Site (27 pages)  

---

## 1. End-to-End Execution Latency

| Pipeline Stage | Measured Latency | Throughput | Notes |
| :--- | :---: | :---: | :--- |
| **Stage 1: Initialization** | 12 ms | N/A | Memory queue & worker allocation |
| **Stage 2: Robots.txt Analysis** | 20 ms | 1 host | Fetches and parses robots directives |
| **Stage 3: Sitemap Discovery** | 23 ms | 4 URLs | Concurrent HEAD validation batch |
| **Stage 4: URL Discovery** | 2 ms | 26 URLs | Fast DOM parsing via Cheerio |
| **Stage 5: Concurrent Crawling** | 1,840 ms | **14.7 pages/sec** | 5-worker concurrent pool with zero thread-locking |
| **Stage 6: Issue Engine** | 484 ms | 131 issues | 50+ deterministic SQL-based rules across 27 pages |
| **Stage 6b: Benchmark Checks** | 354 ms | 49 checks | Granular audit checks evaluated against DOM metrics |
| **Stage 7: Scoring Engine** | 32 ms | 11 categories | Weighted mathematical calculation |
| **Stage 8: AI Search & GEO** | 2 ms | Site scope | Local rule-based GEO evaluation |
| **Stage 9: Near-Duplicate Detection**| 4 ms | 27 pages | Jaccard word set upper-bound optimized pairwise check |
| **Stage 10: Finalization & Save** | 18 ms | Disk flush | Immediate debounced JSON write |
| **TOTAL AUDIT DURATION** | **~2.8 seconds** | **9.6 pages/sec** | **Full pipeline completion under 3 seconds** |

---

## 2. API Endpoint Latency Benchmarks

| Endpoint | Method | Average Latency | Status Code |
| :--- | :---: | :---: | :---: |
| `/api/auth/login` | POST | 277 ms | 200 (bcrypt verification) |
| `/api/audits` | POST | 210 ms | 200 (validation & crawl spawn) |
| `/api/audits/:id` | GET | 17 ms | 200 (in-memory JSON lookup) |
| `/api/audits/:id/progress` | GET | 4 ms | 200 (live real-time DB counts) |
| `/api/audits/:id/pages` | GET | 4 ms | 200 (27 pages retrieved) |
| `/api/audits/:id/issues` | GET | 16 ms | 200 (131 issues filtered) |
| `/api/audits/:id/checks` | GET | 8 ms | 200 (49 checks retrieved) |
| `/api/reports/pdf/:id` | POST | 1,120 ms | 200 (PDFkit PDF generation) |
| `/api/reports/excel/:id` | POST | 640 ms | 200 (ExcelJS workbook generation) |

---

## 3. Memory & Resource Consumption

| Resource Metric | Baseline Idle | Peak During Crawl | Post-Crawl Idle | Status |
| :--- | :---: | :---: | :---: | :---: |
| **V8 Heap Used** | 64 MB | 84 MB | 68 MB | **STABLE** (No leaks) |
| **V8 Heap Total**| 120 MB | 160 MB | 120 MB | **STABLE** |
| **Process RSS** | 175 MB | 215 MB | 185 MB | **STABLE** |
| **Event Loop Lag**| < 2 ms | < 8 ms | < 2 ms | **OPTIMAL** |

---

## 4. Verification of Architectural Optimizations

1. **Debounced DB Writes:**
   - Instead of writing 35MB JSON to disk on every single link insert (which previously caused 4GB OOM crash), writes are debounced every 500ms and batch-flushed on stage boundaries.
2. **Batch Link & Image Inserts:**
   - Verified inside `database/init.js` transactions: `insertLinksBatch` inserts all page links in one in-memory operation without blocking I/O.
3. **Optimized Jaccard Near-Duplicate Ceiling:**
   - Upper-bound early exit: $\frac{\min(|A|,|B|)}{\max(|A|,|B|)} < \text{threshold}$ skips $O(N^2)$ full set intersections for pairs with mismatched token lengths, completing in 4ms.
