# VORTEX AZIEL — FINAL KNOWN LIMITATIONS

**Platform:** Vortex Aziel Enterprise SEO & Traffic Intelligence Platform  
**Target Repository:** `D:\seo-audit-main`  
**Date:** 2026-10-07  
**Auditor:** Technical Product Lead & System Architect  

---

## 1. Overview of Platform Boundaries

Vortex Aziel is engineered as a standalone, platform-independent enterprise SEO application. The following limitations are documented transparently and reflect deliberate architectural boundaries, external provider credential dependencies, or standard platform independence decisions.

---

## 2. Documented External Provider Dependencies

The platform adheres strictly to the **Honest Provider Contract**: when third-party API credentials are not supplied by the operator or customer, the system returns explicit status indicators (`NOT_CONNECTED`, `NOT_CONFIGURED`, or `UNAVAILABLE`) and **never injects fabricated or mock metrics**.

| Capability | Dependent Third-Party Provider | Status Without Credentials | Local Fallback Behavior |
| :--- | :--- | :---: | :--- |
| **External Backlink Index** | Moz / Ahrefs API | `NOT_CONFIGURED` | Comprehensive internal link graph, anchor text analysis, and broken link crawler remain 100% active. |
| **External Search Volume** | DataForSEO / Semrush API | `UNAVAILABLE` | Deterministic TF-IDF keyword extraction and landing page mapping remain 100% active. |
| **External Live SERP Scrape** | SerpApi / ValueSERP | `UNAVAILABLE` | Real-time dual-crawl competitor comparison on live URLs remains 100% active. |
| **Outbound LinkedIn Dispatch** | LinkedIn Marketing / Member API | `UNAVAILABLE` | Lead tracker, campaign planner, message templates, and CRM pipeline remain 100% active. |
| **AI LLM Generation** | OpenAI / Gemini / Anthropic API | `UNAVAILABLE` | Local rule-based heuristic content optimizer and SEO brief templates remain 100% active. |
| **Visitor Analytics Sync** | Google Analytics 4 API | `NOT_CONNECTED` | User can configure credentials per audit via UI/API; honest empty state displayed prior to connection. |
| **Search Console Sync** | Google Search Console API | `NOT_CONNECTED` | User can configure credentials per audit via UI/API; honest empty state displayed prior to connection. |

---

## 3. Deliberate Architectural Exclusions (Platform Independence)

As documented in `RANK_MATH_IMPLEMENTATION_DECISIONS.md`, Vortex Aziel is **not** a WordPress plugin and deliberately excludes the following CMS-specific features:

1. **WordPress Block Editor / Gutenberg Hooks:** Vortex Aziel operates via HTTP crawling of rendered DOMs and does not modify WordPress `.php` post rendering pipelines.
2. **Elementor / Divi / Visual Composer Extensions:** No plugin-specific UI hooks into proprietary page builders.
3. **WooCommerce Database Hooks:** E-commerce structured data is evaluated via standard Schema.org (`Product`, `Offer`, `Review`) rather than WordPress database tables (`wp_woocommerce_order_items`).
4. **Apache / Nginx Server File Modification:** The application does not attempt to rewrite local `.htaccess` or `/etc/nginx/nginx.conf` files, preventing dangerous server-level side effects.

---

## 4. Production Operational Notes

* **Single-Process JSON Storage:** While `PureJsDatabase` includes atomic file swaps and debounced disk flushing, multi-server horizontal cluster scaling requires a shared relational backend (e.g., PostgreSQL / MySQL) if run across multiple physical server nodes.
* **Crawler Concurrency:** The embedded crawler defaults to 5 concurrent socket requests to prevent accidental denial-of-service on scanned target websites.
