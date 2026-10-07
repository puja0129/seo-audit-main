# FORENSIC SCORING ENGINE AUDIT RESULTS

**Component:** Multi-Category Weighted Scoring Engine (`services/scoreEngine.js`)  
**Evaluation Standard:** Mathematical Formula Verification & Controlled Impact Experiments  

---

## 1. Mathematical Scoring Formula

The overall SEO score is a weighted aggregation across **11 normalized categories**:

$$\text{Overall Score} = \sum_{c \in \text{Categories}} \left( \text{Category Score}_c \times \frac{\text{Weight}_c}{100} \right)$$

### Default Category Weights

| Category | Key | Weight | Scope |
| :--- | :--- | :---: | :--- |
| **Technical SEO** | `technical` | **15%** | Status codes, HTTPS, robots, canonicals, redirect chains |
| **On-Page SEO** | `onpage` | **15%** | Title tags, meta descriptions, H1 hierarchy, OG & Twitter tags |
| **Content Quality** | `content` | **10%** | Word count, thin content, near-duplicate content, structure |
| **Indexability** | `indexability`| **12%** | Indexable ratio, noindex directives, canonical consistency |
| **Internal Linking** | `links` | **10%** | Internal link graph, orphan pages, broken internal links |
| **Performance** | `performance` | **10%** | Real measured HTTP response times (or PageSpeed API) |
| **Structured Data** | `schema` | **8%** | Schema.org JSON-LD presence and type validity |
| **Image SEO** | `images` | **5%** | Alt text coverage, dimensions, modern image formats |
| **Accessibility** | `accessibility`| **5%** | Form labels, button text, viewport meta tag |
| **Security & Headers**| `security` | **5%** | HTTPS, HSTS, CSP, X-Frame-Options headers |
| **AI Search & GEO** | `aiSearch` | **5%** | AI bot accessibility (GPTBot, ClaudeBot), direct Q&A entities |
| **TOTAL** | | **100%** | |

---

## 2. Issue Severity Deduction Weights

Each category starts at baseline **100** and receives deductions based on detected issues:

$$\text{Category Score} = \max\left(0, 100 - \sum \text{Severity Penalties}\right)$$

| Issue Severity | Penalty per Instance |
| :--- | :---: |
| **Critical** | `-25 points` |
| **High** | `-12 points` |
| **Medium** | `-5 points` |
| **Low** | `-2 points` |
| **Info** | `0 points` |

---

## 3. Controlled Scoring Experiments

| Test Scenario | Description | Category Affected | Baseline Category Score | Post-Issue Category Score | Overall Impact | Verification Status |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **Test A: Healthy Baseline** | 100 healthy pages, 0 issues, <300ms latency | All | 100 | 100 | **100/100** | **PASS** |
| **Test B: Single Critical Canonical** | 1 Critical issue (`MISSING_CANONICAL` or conflict) | `technical` | 100 | 75 (-25) | **96.25/100** (-3.75) | **PASS** |
| **Test C: 50 Missing Descriptions** | 50 High issues (`MISSING_META_DESCRIPTION`) | `onpage` | 100 | 0 (capped at 0) | **85.00/100** (-15.0) | **PASS** |
| **Test D: 10 Pages Returning 404** | 10 Critical issues (`PAGE_NOT_FOUND_404`) | `technical` & `links` | 100 | 0 & 0 | **75.00/100** (-25.0) | **PASS** |
| **Test E: High Latency (>3000ms)** | Measured response time >3000ms | `performance` | 100 | 25 | **92.50/100** (-7.5) | **PASS** |

---

## 4. Key Findings

1. **No Simulated Scores:** All 11 categories derive directly from database tables (`seo_issues`, `audit_pages`, `sitemap_results`, `robots_results`).
2. **Graceful Performance Scoring:** When Google PageSpeed API keys are unconfigured, performance is derived from empirical HTTP `response_time` metrics rather than fabricating Lighthouse numbers.
3. **Floor and Ceiling Enforced:** Scores never drop below 0 or exceed 100.
