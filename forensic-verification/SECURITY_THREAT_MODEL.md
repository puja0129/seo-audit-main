# SiteServe — Security Threat Model
**Platform:** Vortex Aziel / SiteServe Enterprise SEO Audit Platform  
**Repository:** `D:\seo-audit-main`  
**Assessment Date:** 2026-10-31  
**Assessor:** Senior Application Security Engineer & Penetration Tester (Authorized)  
**Classification:** Internal — Security Verification  

---

## 1. System Overview & Architecture

SiteServe is a standalone, full-stack enterprise SEO audit platform designed to analyze on-page SEO, technical crawling performance, schema validation, robots.txt, sitemaps, AI search readiness, and competitor benchmarks.

| Layer | Implementation Component | Technical Mechanism |
|:---|:---|:---|
| **Runtime** | Node.js (≥18), Express 4.18 | Single-process event loop with optional cluster capability |
| **Database** | `PureJsDatabase` / `better-sqlite3` | In-process relational engine writing to `storage/seo_audit_data.json` with write-batching and atomic rename syncs |
| **Authentication** | `services/authService.js` | 256-bit CSPRNG bearer tokens (`crypto.randomBytes(32)`), HttpOnly device tokens (384-bit), PBKDF2 hashing |
| **Password Storage** | Native Node.js crypto PBKDF2 | SHA-512 digest, 100,000 iterations, per-user 16-byte random salt, constant-time verification |
| **Security Controls** | Express middleware stack | Helmet (CSP), express-rate-limit, CORS, cookie-parser, request size limits |
| **Crawler Engine** | `services/crawler.js` | Priority breadth-first worker pool (default 5 concurrency), single-fetch architecture, cheerio DOM parser |
| **Automation & n8n** | `services/n8nService.js` | Webhook dispatch & ingest, HMAC timing-safe secret validation, recursion depth guard (max 3), 10-min LRU dedup |
| **Reporting Engine** | `services/reportService.js` | PDFKit + ExcelJS generation; server-enforced role access (Admins only for raw PDF downloads) |
| **Frontend UI** | `public/index.html`, `app.js`, `app.css` | Client SPA with DOMPurify sanitization, dynamic SVG user watermarking, CSS selection deterrence |

---

## 2. Trust Boundaries & Data Flow Diagram

```
                             [ UNTRUSTED INTERNET ]
                                        │
           ┌────────────────────────────┼────────────────────────────┐
           ▼                            ▼                            ▼
   [Public Web User]          [Registered Customer]       [n8n Webhook Caller]
           │                            │                            │
           │ (HTTPS / Plain HTTP)       │ (Bearer Token + Cookie)    │ (X-Vortex-Secret Header)
           ▼                            ▼                            ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ SITESERVE REVERSE PROXY / EXPRESS APP CONTAINER (PORT 3000)                  │
│                                                                              │
│  [Middleware Pipeline]                                                       │
│  ├─ Helmet CSP (scriptSrc, styleSrc, objectSrc)                              │
│  ├─ CORS (Strict origin verification in production)                          │
│  ├─ Rate Limiters (Auth: 100/15m; API: 500/15m; Crawl: 25/15m; AI: 50/1h)  │
│  ├─ Body Parser (Limit: 10MB; 413 PayloadTooLarge error handling)             │
│  └─ authMiddleware (Bearer Token resolution -> req.user)                    │
│                                                                              │
│  [API Routers]                                                               │
│  ├─ /api/auth       (Registration, Login, Me, Logout, Device binding)        │
│  ├─ /api/audits     (Crawl dispatch, Progress, Issues, Scoring)             │
│  ├─ /api/admin      (User lists, System metrics, Device/Audit resets)        │
│  ├─ /api/reports    (PDF / Excel / JSON dispatch, IDOR-protected views)      │
│  ├─ /api/ai         (LLM insights, Title/Meta generation, Token metrics)    │
│  └─ /api/automation (n8n bidirectional webhooks, Workflow orchestration)     │
│                                                                              │
│  [Storage & File Boundary]                                                   │
│  ├─ PureJsDatabase (`storage/seo_audit_data.json`)                           │
│  └─ Generated PDF/Excel Directory (`storage/reports/`)                       │
└──────────────────────────────────────┬───────────────────────────────────────┘
                                       │ (Outbound HTTP Fetch / REST APIs)
           ┌───────────────────────────┼───────────────────────────┐
           ▼                           ▼                           ▼
[Target Scanned Websites]    [External AI APIs]          [Local Network / Metadata]
  (SSRF-Protected)             (OpenAI, Groq, Gemini)      (127.0.0.1, 169.254.169.254)
                                                                 ❌ BLOCKED
```

---

## 3. Threat Actor Matrix

| Threat Actor | Motivation | Capability | Primary Vectors Targeted |
|:---|:---|:---:|:---|
| **Anonymous External Attacker** | System takeover, data harvesting | Medium to High | Login brute force, registration manipulation, unauthenticated API scraping, SSRF via target URL |
| **Malicious Customer / Tenant** | Accessing other tenants' data, quota theft | Low to Medium | IDOR on audits/reports, concurrency race on free audits, device lock circumvention, AI resource exhaustion |
| **Compromised Target Website** | Attacking crawler infrastructure | High | Malicious redirect chains (SSRF), infinite loops, zip bombs, runaway payloads |
| **Compromised Webhook Consumer** | Poisoning audit pipeline | Medium | Webhook secret forgery, event replay, infinite recursive callback loops |
| **Rogue Administrator / Insider** | Secret leakage, privilege abuse | High | Environment variable exfiltration, unhashed password acquisition, audit data tampering |

---

## 4. STRIDE Threat Analysis Across Components

### 4.1 Spoofing (Identity & Tokens)
* **Threat:** Attacker impersonates legitimate user or creates forged bearer tokens.
* **Mitigations in Code:**
  * Tokens generated using cryptographically strong pseudo-random numbers (`crypto.randomBytes(32)` = 256 bits of entropy).
  * Session records stored in database (`sessions` table) with strict `expires_at` validation.
  * Device tokens bound to users via HttpOnly `seo_device_token` cookies with timing-safe comparison.
* **Residual Risk:** Low.

### 4.2 Tampering (Data Modification)
* **Threat:** User tampers with audit payloads, modifies scores, or alters audit ownership.
* **Mitigations in Code:**
  * Strict ownership validation in `routes/audit.js`, `routes/report.js`, and `routes/growth.js`.
  * Prepared statements in `database/init.js` completely separate query structure from data values.
  * Score engine recalculates categories from ground-truth database rows rather than accepting client-supplied scores.
* **Residual Risk:** Low.

### 4.3 Repudiation (Audit Trail & Logging)
* **Threat:** Malicious administrative operations (resetting quotas, deleting audits) cannot be traced.
* **Mitigations in Code:**
  * Morgan HTTP access logging (switches to `combined` in production).
  * Dedicated `automation_executions` and `automation_logs` tables record all webhook and automation events with timestamps.
* **Residual Risk:** Medium. Administrative actions (e.g., `resetUserAudit`) are logged to stdout, but a dedicated database audit trail for admin actions is recommended.

### 4.4 Information Disclosure (Leakage of Data)
* **Threat:** Accidental leakage of API keys, admin endpoints, or another tenant's audit details.
* **Mitigations in Code:**
  * `toSafeUser()` explicitly strips `password_hash` and `salt`.
  * `GET /api/status` sanitized to omit internal DB engine details in production (`REM-09`).
  * Admin startup console log suppressed in production (`REM-10`).
  * Direct `/reports/*` static file serving blocked via 404 handler in `server.js`.
* **Residual Risk:** Low.

### 4.5 Denial of Service (Resource Exhaustion)
* **Threat:** Flooding login routes, exhausting AI tokens, running runaway concurrent audits.
* **Mitigations in Code:**
  * Multi-tiered rate limiting: General API (500/15m), Auth (100/15m, localhost included per `REM-01`), Audits (25/15m), AI (50/1h per `REM-03`).
  * Request body capped at 10MB with clean HTTP 413 handling (`REM-04`).
  * Concurrency guard (`auditInProgress` Set) and atomic SQL update prevent parallel audit consumption.
  * Crawler caps max crawl depth, skips binary file extensions, respects timeout (10s), and enforces max response size (2048 KB).
* **Residual Risk:** Low.

### 4.6 Elevation of Privilege
* **Threat:** Normal registered user elevates role to `admin` or executes administrative commands.
* **Mitigations in Code:**
  * Registration route explicitly sets `role: 'user'` and ignores any `role` or `audit_limit` fields passed in the request body.
  * Admin endpoints protected by `requireAuth` + `requireAdmin` (`req.user.role === 'admin'`).
  * PDF report download restricted strictly to administrators.
* **Residual Risk:** Low.

---

## 5. SSRF Defense-in-Depth Analysis (`services/crawler.js`)

The crawler represents the most complex outbound component. The implementation in `services/crawler.js` enforces a 4-layer defense:

1. **Hostname Canonicalization (`canonicalizeHostname`):**
   * Decodes decimal IP representations (e.g., `http://2130706433` → `127.0.0.1`).
   * Decodes hexadecimal representations (e.g., `http://0x7f000001` → `127.0.0.1`).
   * Handles octal notations (`0177.0.0.1`).
   * Normalizes IPv4-mapped IPv6 (`::ffff:127.0.0.1`).
2. **IP Range Filtering (`isPrivateOrReservedIp`):**
   * Loopback: `127.0.0.0/8`, `::1`
   * RFC1918 Private: `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`
   * Cloud Metadata: `169.254.0.0/16`, `fe80::/10`, `metadata.google.internal`
   * Shared / Carrier-Grade: `100.64.0.0/10`
   * Local hostnames: `localhost`, `*.localhost`, `*.local`, `*.internal`, `*.lan`
3. **Strict Protocol Allowlisting (`shouldSkipUrl`):**
   * Blocks non-HTTP protocols: `file:`, `data:`, `javascript:`, `mailto:`, `tel:`.
4. **Manual Redirect Hop Validation (`fetchPageWithRedirects`):**
   * Axios `maxRedirects` is explicitly configured to `0`.
   * Crawler intercepts 301, 302, 303, 307, 308 responses.
   * Target redirect URL is extracted from the `Location` header.
   * **Crucial:** The destination URL is re-evaluated via `isBlockedUrl()` BEFORE the next HTTP request is initiated.
   * Redirect loops are halted (`visitedUrls` tracking); maximum hops capped at 10.

---

## 6. Threat Model Verification Summary

| Threat Category | Target Surface | Control Mechanism | Model Status |
|:---|:---|:---|:---:|
| **Authentication** | Login & Sessions | PBKDF2 (100k iterations) + 256-bit Token + Device Lock | **VALIDATED** |
| **Authorization** | Multi-Tenant Data | Audit user_id checks, 403 on IDOR, Admin-only PDF | **VALIDATED** |
| **API Abuse** | AI & Audits | express-rate-limit across auth, crawl, and AI routes | **VALIDATED** |
| **SSRF** | Outbound Crawler | Canonical IP parser, loopback/RFC1918 filter, redirect hop inspection | **VALIDATED** |
| **Input Handling** | SQL & Traversal | Prepared statements, path.basename enforcement | **VALIDATED** |
| **n8n / Webhooks** | Inbound Pipeline | Timing-safe secret comparison, LRU dedup, depth guard | **VALIDATED** |
