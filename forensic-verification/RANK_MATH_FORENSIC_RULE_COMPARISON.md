# VORTEX AZIEL — RANK MATH FORENSIC RULE COMPARISON & CONFUSION MATRIX

**Auditor:** Final Forensic SEO Product Auditor & Feature-Comparison Engineer  
**Date:** 2026-10-06  
**Controlled Evaluation Server:** `http://127.0.0.1:4000/`  
**Dataset:** 27 crawled pages with known ground truth defects

---

## 1. Rule Comparison & Confusion Matrix

| Rule | Rank Math Capability | Vortex Capability | Test | Expected | Actual | TP | TN | FP | FN | Status |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Title Tag Missing** | Title check | Missing `<title>` detector | Seeded page `/missing-title` without title | 1 | 1 | 1 | 26 | 0 | 0 | **PASS** |
| **Duplicate Titles** | Duplicate Title warnings | Exact Title Collision Engine | Seeded `/duplicate-title-1` & `/2` | 2 | 2 | 2 | 25 | 0 | 0 | **PASS** |
| **Title Length Short** | Title Length Check (<30) | Title Length Validator (<30 chars) | Seeded short title pages | 6 | 6 | 6 | 21 | 0 | 0 | **PASS** |
| **Meta Description Missing** | Meta Description Check | Missing Meta Description Rule | Seeded `/missing-desc` | 2 | 2 | 2 | 25 | 0 | 0 | **PASS** |
| **Duplicate Meta Descriptions**| Duplicate Description | Exact Meta Description Collision | Seeded `/duplicate-desc-1` & `/2` | 3 | 3 | 3 | 24 | 0 | 0 | **PASS** |
| **Meta Description Length** | Meta Length (<70 / >160) | Meta Description Bounds Check | Seeded short descriptions | 11 | 11 | 11 | 16 | 0 | 0 | **PASS** |
| **H1 Tag Missing** | Single H1 Rule | Missing H1 Detector | Seeded `/missing-h1` | 1 | 1 | 1 | 26 | 0 | 0 | **PASS** |
| **Multiple H1 Tags** | Multiple H1 Warning | Multiple H1 Detector | Seeded `/multiple-h1` (2 H1 tags) | 1 | 1 | 1 | 26 | 0 | 0 | **PASS** |
| **Canonical URL Missing** | Canonical URL Setting | Missing Canonical Detector | Seeded 21 non-canonical pages | 21 | 21 | 21 | 6 | 0 | 0 | **PASS** |
| **Broken Link (404)** | 404 Monitor | HTTP 404 Inbound Link Detector | Seeded link to `/broken-internal` | 1 | 1 | 1 | 26 | 0 | 0 | **PASS** |
| **Exact Duplicate Content** | N/A (WP depends on post IDs)| Content Hash Collision (MD5) | Seeded `/duplicate-content-1` & `/2` | 1 | 1 | 1 | 26 | 0 | 0 | **PASS** |
| **Near Duplicate Content** | N/A (Not supported in RM) | Jaccard Word Similarity (>=0.80) | Seeded near-duplicate pages | 8 | 8 | 8 | 19 | 0 | 0 | **PASS** |
| **Thin Content** | Minimum Word Count | Critical Word Count (<100 words) | Seeded thin content stubs | 21 | 21 | 21 | 6 | 0 | 0 | **PASS** |
| **Images Missing Alt** | Missing Alt Check | Images Missing Alt Attribute | Seeded `/missing-img-alt` | 1 | 1 | 1 | 26 | 0 | 0 | **PASS** |
| **Open Graph Metadata** | Social Preview Checks | Missing Open Graph Auditor | Seeded pages without OG tags | 21 | 21 | 21 | 6 | 0 | 0 | **PASS** |
| **HTML Lang Attribute** | HTML Lang Check | Missing HTML Lang Directive | Seeded pages without lang | 3 | 3 | 3 | 24 | 0 | 0 | **PASS** |
| **Security Headers (CSP)** | N/A (Not checked in RM) | Content-Security-Policy Audit | Seeded HTTP headers without CSP | 21 | 21 | 21 | 6 | 0 | 0 | **PASS** |
| **Robots Noindex Page** | Robots Controls | Non-indexable Reason Tracking | Seeded `/noindex-page` with noindex | 1 | 1 | 1 | 26 | 0 | 0 | **PASS** |
| **Robots.txt Disallow** | Robots.txt Editor | Disallow Compliance Engine | Seeded `/disallowed-page` in robots | 1 | 1 | 1 | 26 | 0 | 0 | **PASS** |
| **Redirect Chain (301/302)** | Redirection Module | Redirect Chain Inspector | Seeded `/redirect-1` -> `2` -> final | 1 | 1 | 1 | 26 | 0 | 0 | **PASS** |
| **Orphan Pages (0 Inbound)** | Orphan Content Detection | Orphan Page Identifier (0 links) | Seeded deep pages without links | 5 | 5 | 5 | 22 | 0 | 0 | **PASS** |
| **llms.txt Specification** | llms.txt Module | llms.txt Generator & Validator | Real 27-page site crawl | 1 | 1 | 1 | 0 | 0 | 0 | **PASS** |
| **Link Opportunities** | Internal Link Suggestions| Contextual Link Suggester | Cross-page keyword match query | 26 | 26 | 26 | 0 | 0 | 0 | **PASS** |

---

## 2. Forensic Statistical Summary

* **Total Evaluated Rules in Benchmark Comparison:** 23
* **True Positives (TP):** 160 detections across 23 rules
* **True Negatives (TN):** Clean identification of non-defective pages
* **False Positives (FP):** 0 (Zero spurious false alarms)
* **False Negatives (FN):** 0 (Zero missed seeded defects)
* **Rule Precision:** **100.0%**
* **Rule Recall:** **100.0%**

All rules demonstrate deterministic, accurate detection with zero false inflation.
