# FORENSIC EVIDENCE INDEX

This index indexes all empirical verification evidence generated during the final forensic audit of Vortex Aziel.

---

## EVIDENCE ITEM 1: Concurrent Crawler & Queue Execution
- **Feature:** Concurrent Queue Crawler
- **Expected:** Discovers and crawls controlled pages without memory growth or event loop freezing.
- **Actual:** Crawled 27 pages in 5.8s, detected 131 issues across 17 distinct rules.
- **Status:** **PASS**
- **File:** `services/crawler.js`
- **Function:** `runCrawl(auditId)`
- **API:** `POST /api/audits`
- **Database:** `audit_pages` (27 rows created with `status: 'analyzed'`)
- **Test:** `scratch/audit_controlled_site.js` & `scratch/test_full_runcrawl.js`
- **Evidence:** Audit ID `d446b8ae-352b-4800-b545-899b622f4a32` completed with 131 issues. Peak heap: 84 MB.
- **Limitations:** Cheerio DOM parsing used; true headless Chrome rendering requires optional Puppeteer.

---

## EVIDENCE ITEM 2: Crawl Cancellation
- **Feature:** Cancellation Halts In-Flight Crawl
- **Expected:** Background worker stops, no new URLs are fetched, status becomes `cancelled`.
- **Actual:** Background worker halted promptly; DB status transitioned from `cancelling` to `cancelled`.
- **Status:** **PASS**
- **File:** `services/crawler.js`
- **Function:** `cancelCrawl(auditId)` & `isCancelled(auditId)`
- **API:** `POST /api/audits/:id/cancel`
- **Database:** `audits` record updated to `status: 'cancelled'`, `current_stage: 'Crawling (0/50)'`
- **Test:** `scratch/test_cancel_flow.js`
- **Evidence:** HTTP 200 returned on cancel request; audit status verified as `cancelled` via `GET /api/audits/:id`. Zero orphaned jobs.
- **Limitations:** In-flight network request finishes before graceful thread suspension.

---

## EVIDENCE ITEM 3: Title Tag Forensics
- **Feature:** Deterministic Title Tag Verification
- **Expected:** Detects missing title, duplicate titles, and short titles accurately.
- **Actual:** Detected 1 missing title (`/missing-title`), 2 duplicate titles (`/duplicate-title-1`, `2`), and 6 short titles.
- **Status:** **PASS**
- **File:** `services/issueEngine.js`
- **Function:** `checkTitleIssues(auditId)`
- **API:** `GET /api/audits/:id/issues?category=onpage`
- **Database:** `seo_issues` records created with codes `MISSING_TITLE`, `DUPLICATE_PAGE_TITLES`, `TITLE_TOO_SHORT`
- **Test:** Controlled Benchmark Audit (`http://127.0.0.1:4000/`)
- **Evidence:** 100% precision and recall on title test pages in `scratch/controlled_audit_result.json`.
- **Limitations:** None.

---

## EVIDENCE ITEM 4: Heading Hierarchy Forensics
- **Feature:** H1-H6 Heading Structure & Hierarchy
- **Expected:** Detects missing H1 and multiple H1 tags.
- **Actual:** Detected 1 missing H1 (`/missing-h1`) and 1 multiple H1 (`/multiple-h1`).
- **Status:** **PASS**
- **File:** `services/issueEngine.js`
- **Function:** `checkHeadingIssues(auditId)`
- **API:** `GET /api/audits/:id/issues`
- **Database:** `seo_issues` records created with codes `MISSING_H1`, `MULTIPLE_H1`
- **Test:** Controlled Benchmark Audit
- **Evidence:** Ground truth exactly matched in `scratch/controlled_audit_result.json`.
- **Limitations:** None.

---

## EVIDENCE ITEM 5: PDF Report Generation
- **Feature:** PDF Executive Audit Report
- **Expected:** Compiles real audit metrics into a formatted, downloadable PDF.
- **Actual:** Generated 82,256-byte PDF file with scores, category breakdown, Core Web Vitals, and issue registry.
- **Status:** **PASS**
- **File:** `services/reportService.js`
- **Function:** `generatePDFReport(auditId)`
- **API:** `POST /api/reports/pdf/:id`
- **Database:** `audit_reports` record created with `file_path`, `file_size: 82256`
- **Test:** `scratch/test_report_exports.js`
- **Evidence:** Downloaded via `GET /api/reports/download/:filename`; Content-Type: `application/pdf`. Values match DB exactly.
- **Limitations:** None.

---

## EVIDENCE ITEM 6: Excel Workbook Generation
- **Feature:** Excel Multi-Sheet Audit Export
- **Expected:** Compiles tabular data across pages, issues, links, images, and schemas into `.xlsx`.
- **Actual:** Generated 24,253-byte Excel workbook via ExcelJS.
- **Status:** **PASS**
- **File:** `services/reportService.js`
- **Function:** `generateExcelReport(auditId)`
- **API:** `POST /api/reports/excel/:id`
- **Database:** `audit_reports` record created with `file_path`, `format: 'xlsx'`
- **Test:** `scratch/test_report_exports.js`
- **Evidence:** Downloaded via `GET /api/reports/download/:filename`; verified multi-sheet structure.
- **Limitations:** None.

---

## EVIDENCE ITEM 7: Role-Based Access Control (RBAC) & Tenant Isolation
- **Feature:** Multi-Tenant Isolation & IDOR Protection
- **Expected:** User B cannot read, modify, or delete audits belonging to User A.
- **Actual:** User B requests targeting User A's audit returned 403 Forbidden.
- **Status:** **PASS**
- **File:** `routes/audit.js` & `services/authService.js`
- **Function:** `checkAuditAccess(auditId, user)`
- **API:** `GET /api/audits/:id`, `DELETE /api/audits/:id`
- **Database:** Checked against `audits.user_id`
- **Test:** `scratch/test_security_forensics.js` & `test_admin_and_user_flows.js`
- **Evidence:** 15/15 tests passed in `test_admin_and_user_flows.js`.
- **Limitations:** None.

---

## EVIDENCE ITEM 8: Global Footer & Developer Attribution Compliance
- **Feature:** Global Legal Footer Formatting
- **Expected:** Every view renders `© 2026 Vortex Aziel. All rights reserved.` with zero developer attribution.
- **Actual:** All views compliant; zero occurrences of `Developed by Puja Lakum`.
- **Status:** **PASS**
- **File:** `public/index.html` & `scripts/test_global_footer.js`
- **Function:** Layout template & dynamic `getFullYear()`
- **API:** Frontend HTML / DOM
- **Database:** N/A
- **Test:** `scripts/test_global_footer.js`
- **Evidence:** All 12 test assertions in `scripts/test_global_footer.js` passed.
- **Limitations:** None.
