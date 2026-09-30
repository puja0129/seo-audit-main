# SEO Audit Tool — Enterprise Product & Architecture Documentation

A complete, high-performance website audit, technical SEO crawler, scoring engine, AI intelligence analyzer, and enterprise PDF report generation platform built on Node.js.

> 🚀 **Quick Start**: Read the complete **[Download & Vercel Deployment Guide](file:///d:/seochecktool/VERCEL_DEPLOYMENT_GUIDE.md)** for step-by-step instructions on cloning, local setup, and 1-click Vercel deployment.

---

## Table of Contents

- [1. Product Overview](#1-product-overview)
- [2. Dedicated Administrator Account (PUJA)](#2-dedicated-administrator-account-puja)
- [3. User vs. Administrator Permissions Matrix](#3-user-vs-administrator-permissions-matrix)
- [4. Core Visual Workflows & Flowcharts](#4-core-visual-workflows--flowcharts)
  - [4.1 SEO Audit Tool Branching Diagram (User vs Admin)](#41-seo-audit-tool-branching-diagram-user-vs-admin)
  - [4.2 User Audit Flow (Single-Use & Device Lock)](#42-user-audit-flow-single-use--device-lock)
  - [4.3 Admin Flow (Unlimited Audits & Platform Management)](#43-admin-flow-unlimited-audits--platform-management)
- [5. What Problem Does It Solve?](#5-what-problem-does-it-solve)
- [6. Who Is It For?](#6-who-is-it-for)
- [7. How It Works (Simple 7-Step Workflow)](#7-how-it-works-simple-7-step-workflow)
- [8. Complete User Journey](#8-complete-user-journey)
- [9. Complete Product Flow](#9-complete-product-flow)
- [10. User Registration & Login System](#10-user-registration--login-system)
- [11. Dashboard & Audit Launcher](#11-dashboard--audit-launcher)
- [12. Website Audit Engine & Pipeline](#12-website-audit-engine--pipeline)
- [13. SEO Checks Visual Map (11 Categories)](#13-seo-checks-visual-map-11-categories)
- [14. Page Discovery & Multi-Page Crawling](#14-page-discovery--multi-page-crawling)
- [15. Result Generation Flow](#15-result-generation-flow)
- [16. SEO Scoring System & Exact Formulas](#16-seo-scoring-system--exact-formulas)
- [17. Issue Engine & Finding Lifecycle](#17-issue-engine--finding-lifecycle)
- [18. AI Recommendations & Intelligence Layer](#18-ai-recommendations--intelligence-layer)
- [19. Report System & Excel Generation](#19-report-system--excel-generation)
- [20. PDF Report Generation Pipeline](#20-pdf-report-generation-pipeline)
- [21. Data Flow Architecture](#21-data-flow-architecture)
- [22. System Architecture](#22-system-architecture)
- [23. User vs. System Interaction Workflow](#23-user-vs-system-interaction-workflow)
- [24. Security, Device Lock & Access Control](#24-security-device-lock--access-control)
- [25. Admin Management Panel & Controls](#25-admin-management-panel--controls)
- [26. Error Handling & Edge Cases](#26-error-handling--edge-cases)
- [27. Technology Stack](#27-technology-stack)
- [28. Project Directory Structure](#28-project-directory-structure)
- [29. Existing APIs & Routes Reference](#29-existing-apis--routes-reference)
- [30. Installation & Setup Instructions](#30-installation--setup-instructions)
- [31. Verification & Testing Guide (User vs Admin)](#31-verification--testing-guide-user-vs-admin)
- [32. Current Limitations](#32-current-limitations)
- [33. Glossary of Terms](#33-glossary-of-terms)

---

## 1. Product Overview

The **SEO Audit Tool** is an all-in-one web platform designed to audit public domains or local development environments. It crawls web pages in real time, validates hundreds of on-page and technical criteria, detects architectural defects and performance bottlenecks, calculates a weighted 0–100 SEO health score across 11 categories, synthesizes actionable remediation roadmaps using AI, and outputs publication-grade PDF and Excel reports.

### Key Capabilities at a Glance

| Capability | Implementation in Existing System |
| :--- | :--- |
| **Crawler Engine** | Real-time asynchronous BFS crawler (`services/crawler.js`) with robots.txt adherence, sitemap parsing, and depth/page limits. |
| **SEO Checks Engine** | 11 comprehensive evaluation categories inspecting headers, metadata, indexability, assets, security, and schema. |
| **Scoring Algorithm** | 100-point normalized weighted engine (`services/scoreEngine.js`) across 11 category weights. |
| **Authentication Gate** | Native PBKDF2 crypto-authenticated session model with 5-field registration and username/email sign-in. |
| **Device Binding Lock** | 48-byte cryptographic token in `HttpOnly` cookie preventing account credential sharing across devices. |
| **Single-Audit Entitlement** | 1-audit limit per standard account with race-condition prevention, atomic updates, and automatic post-crawl lockout. |
| **Dedicated Administrator** | Role-based administrator account with unlimited audits, multi-device testing, and full user management powers. |
| **AI Strategy Layer** | Pluggable OpenAI/Anthropic intelligence engine providing 30/60/90 day roadmaps, meta tag generation, and interactive chat. |
| **Document Generation** | Vector-quality 14-section PDF document generation via `PDFKit` and multi-tab spreadsheet generation via `ExcelJS`. |

---

## 2. Dedicated Administrator Account (PUJA)

The platform includes a dedicated, pre-configured **Administrator Account** with unlimited access to all auditing, reporting, and administrative controls.

### Administrator Profile & Access Specification

| Attribute | Configured Value | Details |
| :--- | :--- | :--- |
| **Username** | `PUJA` | Login identifier (case-insensitive: matches `PUJA`, `puja`, or `Puja`). |
| **Email** | `lakumpooja808@gmail.com` | Primary administrative email address. |
| **Phone** | `8758632908` | Associated administrator contact number. |
| **Role** | `admin` | Stored in database table `users` (`role = 'admin'`). |
| **Audit Limit** | **Unlimited** (`audit_limit = 999999`) | Never blocked by single-use restrictions. |
| **Audit Status** | **Always Available** | Never transitions to `locked` state. |
| **Device Policy** | **Multi-Device Enabled** | Allowed to log in and test from multiple browsers/machines. |

> [!WARNING]
> ### LOCAL DEVELOPMENT CREDENTIALS
> - **Initial Setup Password**: `Puja@2901`
> - **Storage Standard**: Stored in the database as a salted PBKDF2 cryptographic hash (100,000 iterations of SHA-512 with a unique 16-byte random salt). The plaintext password is never stored or transmitted over API responses.
> - **Production Deployment Rule**: Change this initial setup password after your first login and before deploying to a public production environment. **Do not commit plaintext passwords to public GitHub repositories.**

### Administrator Privileges

Unlike standard user accounts, the administrator account features:
1. **Unlimited SEO Audits**: Can audit any number of websites without restriction.
2. **Unlimited Re-Crawls**: Can audit the same website URL repeatedly to test improvements.
3. **Multi-URL Auditing**: Can audit multiple different URLs in succession.
4. **Multi-Device & Browser Access**: Can log in and audit from different computers, mobile devices, and browsers without being blocked by device locks.
5. **Full Report & PDF Access**: Can view and download unlimited PDF and Excel audit reports.
6. **Platform Administration**: Access to the Admin Management Panel to view registered users, review audit statistics, reset user audit quotas, clear device locks, and suspend/restore accounts.

---

## 3. User vs. Administrator Permissions Matrix

The backend strictly distinguishes between standard users and administrators using database-backed role verification (`req.user.role === 'admin'`).

```mermaid
flowchart TD
    Login["User Logs In (Username or Email)"] --> Auth["Verify PBKDF2 Password Hash"]
    Auth --> RoleCheck{"Check Database Role<br/>(users.role)"}

    RoleCheck -- "role == 'admin'" --> AdminPath["ADMINISTRATOR (PUJA)"]
    RoleCheck -- "role == 'user'" --> UserPath["STANDARD USER"]

    subgraph Admin Capabilities [Unlimited Privileges]
        AdminPath --> A1["Unlimited SEO Audits"]
        AdminPath --> A2["Audit Same or Different URLs Freely"]
        AdminPath --> A3["Multi-Device & Multi-Browser Access"]
        AdminPath --> A4["Never Locked After Crawl"]
        AdminPath --> A5["Admin Dashboard Access (/api/admin)"]
        AdminPath --> A6["Reset User Audits & Device Bindings"]
    end

    subgraph User Restrictions [One-Time Guardrails]
        UserPath --> U1["Strict 1-Device Binding (seo_device_token cookie)"]
        UserPath --> U2["Strict 1-Audit Limit (audit_limit = 1)"]
        UserPath --> U3["Audit Slot Claimed Atomically"]
        UserPath --> U4["Post-Crawl Lockout (audit_status = 'locked')"]
        UserPath --> U5["Further Audits Blocked (403 auditLocked)"]
        UserPath --> U6["Second Device Login Blocked (403 deviceBlocked)"]
    end

    style AdminPath fill:#D1FAE5,stroke:#059669,stroke-width:2px,color:#065F46
    style UserPath fill:#FEF3C7,stroke:#D97706,stroke-width:2px,color:#92400E
    style A1 fill:#ECFDF5,stroke:#10B981,color:#064E3B
    style U5 fill:#FEE2E2,stroke:#EF4444,color:#7F1D1D
```

| Feature / Action | Standard User Account | Dedicated Administrator (`PUJA`) |
| :--- | :---: | :---: |
| **Account Registration** | Requires 5 unique fields | Pre-seeded / configurable |
| **Sign In Identifier** | Username or Email Address | Username (`PUJA`) or Email (`lakumpooja808@gmail.com`) |
| **SEO Audit Quota** | **1 Free Audit** | **Unlimited Audits** |
| **Audit Re-run (Same URL)** | Blocked (`403 auditLocked`) | **Allowed** |
| **Audit Different URL** | Blocked (`403 auditLocked`) | **Allowed** |
| **Post-Crawl Status** | Automatically set to `locked` | Remains `available` permanently |
| **Device Binding** | Locked to 1st device (`HttpOnly` cookie) | **Multi-device testing permitted** |
| **Concurrent Audits** | Single audit in-progress guard | **Allowed** |
| **View Audit Results & Web UI** | Allowed for own audit | Allowed for all audits |
| **Download PDF & Excel Reports** | Allowed for own audit | Allowed for all audits |
| **Admin Panel Access (`/api/admin`)** | Blocked (`403 Forbidden`) | **Full Access** |
| **Reset User Audit Quotas** | No | **Yes** |
| **Reset User Device Bindings** | No | **Yes** |
| **Lock / Unlock User Accounts** | No | **Yes** |

---

## 4. Core Visual Workflows & Flowcharts

### 4.1 SEO Audit Tool Branching Diagram (User vs Admin)

```text
                           SEO AUDIT TOOL
                                 │
                                 ▼
                            Registration
                                 │
                                 ▼
                               Login
                                 │
                   ┌─────────────┴─────────────┐
                   ▼                           ▼
              ADMIN USER                  NORMAL USER
                   │                           │
                   ▼                           ▼
            Unlimited Audits                1 Audit
                   │                           │
                   ▼                           ▼
            Multi-Device Test             Device Lock
                   │                           │
                   ▼                           ▼
             Audit Same or                 Audit Used
             Different URL                     │
                   │                           ▼
                   ▼                     Further Audit
            Admin Dashboard                 BLOCKED
                   │                           ▲
                   └─────────── Reset ─────────┘
```

### 4.2 User Audit Flow (Single-Use & Device Lock)

```mermaid
flowchart TD
    U1["1. Register Account<br/>(Username, Phone, Email, Password, Confirm)"] --> U2["2. First Login<br/>(Authenticates with credentials)"]
    U2 --> U3["3. Device Registration<br/>(Server issues 48-byte HttpOnly cookie token)"]
    U3 --> U4["4. Enter Website URL<br/>(Preserves URL; selects Live or Local mode)"]
    U4 --> U5["5. Start SEO Audit<br/>(Atomic slot claimed; auditInProgress lock engaged)"]
    U5 --> U6["6. Audit Processing<br/>(BFS crawler inspects pages, scores 11 categories)"]
    U6 --> U7["7. Report Generated<br/>(Results saved; PDF/Excel generated)"]
    U7 --> U8["8. Audit Consumed & Locked<br/>(audit_used = 1, audit_status = 'locked')"]
    U8 --> U9["9. Account Audit Locked<br/>(Further audit attempts rejected with 403 Forbidden)"]

    style U1 fill:#E0F2FE,stroke:#0284C7
    style U3 fill:#FEF3C7,stroke:#D97706
    style U5 fill:#F3E8FF,stroke:#7E22CE
    style U7 fill:#ECFDF5,stroke:#059669
    style U9 fill:#FEE2E2,stroke:#DC2626
```

### 4.3 Admin Flow (Unlimited Audits & Platform Management)

```mermaid
flowchart TD
    A1["1. Admin Login<br/>(Username: PUJA or Email: lakumpooja808@gmail.com)"] --> A2["2. Role Verification<br/>(Backend verifies users.role == 'admin')"]
    A2 --> A3["3. ADMIN PRIVILEGES CONFIRMED<br/>(One-time restrictions & device blocks bypassed)"]
    A3 --> A4["4. UNLIMITED ACCESS ACTIVE"]

    A4 --> A5["Action A: Run SEO Audits<br/>• Audit URL #1<br/>• Audit URL #2<br/>• Re-audit same URL<br/>• Never locked out"]
    A4 --> A6["Action B: Reports & PDFs<br/>• View all audit data<br/>• Download Executive PDFs<br/>• Export multi-tab Excel workbooks"]
    A4 --> A7["Action C: User Management<br/>• View registered users list<br/>• Inspect user devices & IPs<br/>• Lock / unlock user accounts"]
    A4 --> A8["Action D: Audit & Device Control<br/>• Reset user audit usage to available<br/>• Reset device binding so user can re-bind<br/>• View real-time platform stats"]

    style A1 fill:#F1F5F9,stroke:#475569
    style A3 fill:#D1FAE5,stroke:#059669,stroke-width:2px
    style A4 fill:#ECFDF5,stroke:#10B981,stroke-width:2px
    style A5 fill:#E0F2FE,stroke:#0284C7
    style A6 fill:#F3E8FF,stroke:#7E22CE
    style A7 fill:#FEF3C7,stroke:#D97706
    style A8 fill:#FFF1F2,stroke:#E11D48
```

---

## 5. What Problem Does It Solve?

Search engine algorithms evaluate hundreds of ranking signals. Modern websites frequently suffer from technical debt that damages search visibility:

1. **Undetected Technical Failures**: Broken links, redirect loops, missing canonical tags, and improper `robots.txt` directives silently prevent search engine bots from indexing pages.
2. **Suboptimal Metadata**: Duplicate page titles, missing meta descriptions, and non-hierarchical heading tags weaken search snippet click-through rates.
3. **Asset Bloat & Slow Performance**: Large images (>100 KB) without modern compression, excessive page weights, and slow Time to First Byte (TTFB) degrade Core Web Vitals.
4. **Security Vulnerabilities**: Insecure HTTP assets (mixed content), missing HSTS, or missing frame protection headers reduce user trust and search engine safety ratings.
5. **Lack of Actionable Guidance**: Standard web crawlers output raw CSV data without severity categorization or developer remediation instructions.

---

## 6. Who Is It For?

- **Business Owners & Non-Technical Stakeholders**: Need an intuitive executive summary, color-coded health gauges, and plain-English recommendations.
- **SEO Specialists & Digital Agencies**: Require granular inspection of canonical links, OpenGraph metadata, robots rules, and white-label PDF/Excel reports for clients.
- **Web Developers & DevOps**: Need actionable error logs, exact HTTP status codes, missing DOM selectors, and specific technical remediation instructions.

---

## 7. How It Works (Simple 7-Step Workflow)

For non-technical readers, the tool operates through seven straightforward stages:

```mermaid
flowchart TD
    S1["1. GIVE US YOUR WEBSITE<br/>Enter domain or local URL"]
    S2["2. WE CHECK THE WEBSITE<br/>Automated crawler reads pages"]
    S3["3. WE FIND SEO PROBLEMS<br/>Inspects 100+ technical signals"]
    S4["4. WE GIVE YOU A SCORE<br/>Calculates 0–100 health rating"]
    S5["5. WE EXPLAIN THE PROBLEMS<br/>Classifies issues by severity"]
    S6["6. WE SHOW WHAT TO IMPROVE<br/>Actionable step-by-step fixes"]
    S7["7. YOU GET THE FULL REPORT<br/>Interactive UI + Executive PDF"]

    S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7

    style S1 fill:#E0F2FE,stroke:#0EA5E9,stroke-width:2px,color:#0F172A
    style S2 fill:#E0F2FE,stroke:#0EA5E9,stroke-width:2px,color:#0F172A
    style S3 fill:#E0F2FE,stroke:#0EA5E9,stroke-width:2px,color:#0F172A
    style S4 fill:#FEF3C7,stroke:#F59E0B,stroke-width:2px,color:#0F172A
    style S5 fill:#FEE2E2,stroke:#EF4444,stroke-width:2px,color:#0F172A
    style S6 fill:#D1FAE5,stroke:#10B981,stroke-width:2px,color:#0F172A
    style S7 fill:#E0E7FF,stroke:#6366F1,stroke-width:2px,color:#0F172A
```

---

## 8. Complete User Journey

```mermaid
journey
    title End-to-End User Experience
    section Discovery & Access
      Discover Tool & Landing Page: 5: User
      Attempt Audit / Click Sign In: 4: User
      Complete 5-Field Registration: 4: User
      Device Binding Confirmed: 5: System
    section Configuration & Crawl
      Open Dashboard & Launcher: 5: User
      Enter Website URL & Select Mode: 5: User
      Start Audit & Claim 1-Audit Slot: 5: User, System
      Watch Real-Time Crawler Terminal: 4: User, System
    section Analysis & Insights
      Audit Completes & Account Locks: 5: System
      Review Overall Score (0-100): 5: User
      Inspect Category Health Gauges: 4: User
      Examine Critical Issues & Fixes: 4: User
    section Action & Export
      Explore AI Strategic Roadmap: 5: User
      Interact with AI SEO Assistant: 4: User
      Download Executive PDF Report: 5: User
      Export Multi-Tab Excel Workbook: 5: User
```

---

## 9. Complete Product Flow

```mermaid
flowchart TD
    A["LANDING PAGE<br/>(public/index.html)"] --> B{"User Authenticated?"}
    B -- No --> C["LOGIN / REGISTER MODAL<br/>Preserve Entered URL"]
    C --> D["Native Auth Service<br/>(services/authService.js)"]
    D --> E["Bind Device via HttpOnly Cookie<br/>(seo_device_token)"]
    E --> F["DASHBOARD<br/>Audit Banner: Available / Locked / Admin"]
    B -- Yes --> F

    F --> G["ENTER TARGET URL<br/>Live Mode or Local Dev Mode"]
    G --> H["START AUDIT BUTTON<br/>(POST /api/audits)"]
    H --> I{"Admin OR<br/>(Valid Device & Unused?)"}
    I -- Rejected --> J["Display Error Banner<br/>(403 auditLocked / deviceBlocked)"]
    I -- Approved --> K["Claim Audit Slot<br/>(auditInProgress Set + SQL Update)"]

    K --> L["WEBSITE CRAWLER<br/>(services/crawler.js)"]
    L --> M["HTML & ASSET PARSER<br/>(services/pageAnalyzer.js)"]
    M --> N["ISSUE DETECTION ENGINE<br/>(services/issueEngine.js)"]
    N --> O["11-CATEGORY SCORING ENGINE<br/>(services/scoreEngine.js)"]
    O --> P["AI STRATEGY GENERATOR<br/>(services/aiService.js)"]
    P --> Q["DATABASE PERSISTENCE<br/>(database/init.js)"]

    Q --> R{"Is User Admin?"}
    R -- Yes --> S1["Keep Available<br/>(Unlimited Audits)"]
    R -- No --> S2["Lock Audit Quota<br/>(audit_status = 'locked')"]

    S1 --> T["DASHBOARD RESULTS VIEW"]
    S2 --> T
    T --> U["EXECUTIVE PDF GENERATION<br/>(services/reportService.js)"]
    T --> V["EXCEL WORKBOOK EXPORT<br/>(exceljs)"]

    style A fill:#F8FAFC,stroke:#0F172A,stroke-width:2px
    style C fill:#FEF3C7,stroke:#F59E0B,stroke-width:2px
    style F fill:#E0F2FE,stroke:#0EA5E9,stroke-width:2px
    style L fill:#F0FDF4,stroke:#16A34A,stroke-width:2px
    style S1 fill:#D1FAE5,stroke:#059669,stroke-width:2px
    style S2 fill:#FEE2E2,stroke:#EF4444,stroke-width:2px
    style U fill:#FDF2F8,stroke:#DB2777,stroke-width:2px
```

---

## 10. User Registration & Login System

The authentication layer is built directly using native Node.js cryptographic primitives without external authentication dependencies:

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Browser
    participant AuthRoute as /api/auth
    participant AuthService as services/authService.js
    participant DB as Database (init.js)

    User->>Browser: Submit Registration (5 fields)
    Browser->>AuthRoute: POST /api/auth/register
    AuthRoute->>AuthService: Validate formats & uniqueness
    AuthService->>DB: Check username, phone, email
    alt Field already exists
        DB-->>AuthService: Found existing record
        AuthService-->>Browser: 400 Bad Request (Explicit error message)
    else All fields unique
        AuthService->>AuthService: Hash password (PBKDF2 + 100k iter + SHA-512)
        AuthService->>DB: INSERT INTO users & sessions
        AuthService->>AuthService: Generate 48-byte Device Token
        AuthService->>DB: INSERT INTO user_devices (active)
        AuthService-->>AuthRoute: Return user, session token, device token
        AuthRoute-->>Browser: Set HttpOnly Cookie (seo_device_token) + Return JSON
        Browser->>Browser: Store session in localStorage (seo_auth_token)
        Browser->>User: Auto-start pending audit if URL was preserved
    end
```

### Registration Validation Criteria

| Field Name | Type / Restrictions | Uniqueness | Purpose |
| :--- | :--- | :--- | :--- |
| **`username`** | String (3–30 chars, `[a-zA-Z0-9_.-]`) | **Strictly Unique** | Primary handle, used for sign in. |
| **`phone`** | Numeric String (7–20 chars, normalized) | **Strictly Unique** | Contact verification & multi-account prevention. |
| **`email`** | Valid RFC-compliant Email Address | **Strictly Unique** | Notifications, reports, sign in. |
| **`password`** | Minimum 8 characters | N/A | Secured with PBKDF2 + 100k rounds + unique salt. |
| **`confirmPassword`**| Must strictly match `password` | N/A | Client and server-side verification. |
| **`fullName`** | String (optional, fallback to email prefix) | N/A | Displayed on dashboard and executive reports. |

---

## 11. Dashboard & Audit Launcher

The Dashboard (`#view-dashboard`) provides an intuitive command center with four primary functional zones:

1. **Audit Status Banner (`#auditStatusBanner`)**:
   - **Admin State**: Displays blue banner confirming `ADMIN: UNLIMITED AUDITS` with full access notice.
   - **Available State**: Displays green banner confirming `1 REMAINING` audit with action prompt.
   - **Locked State**: Displays red alert notifying that the account's 1-time audit has been completed and locked.
   - **Device Blocked State**: Displays amber warning if access is attempted from an unauthorized machine.
2. **Environment Mode Selector**:
   - **Live Website Mode**: Enforces public domain resolution, SSL verification, robots.txt fetching, and external connectivity. Blocks private networks (SSRF defense).
   - **Local Dev Server Mode**: Audits `localhost`, `127.0.0.1`, and development ports (3000, 5173, 8080) for staging environments without requiring live DNS.
3. **Quick Audit Launcher**:
   - URL input bar with auto-protocol prepending (`https://`).
   - Advanced options collapsible panel (crawl depth, max pages, business name, target keywords, geographic targeting).
4. **Recent Audits Table (`#recentAuditsTbody`)**:
   - Lists previous crawls with domain, date, total pages crawled, issues count, overall health score, and quick navigation actions.

---

## 12. Website Audit Engine & Pipeline

The audit execution pipeline runs sequentially through nine distinct stages:

```mermaid
flowchart TD
    A["Target URL Received"] --> B["Stage 1: Validation & SSRF Guard<br/>Verify protocol, check private IP restrictions"]
    B --> C["Stage 2: Robots.txt Analysis<br/>Parse robots.txt, check crawl-delay & user-agent rules"]
    C --> D["Stage 3: XML Sitemap Discovery<br/>Fetch /sitemap.xml, extract canonical page URLs"]
    D --> E["Stage 4: Asynchronous BFS Crawl<br/>Cheerio HTML parsing, fetch pages up to max_pages/depth"]
    E --> F["Stage 5: Deep Page Analysis<br/>Examine title, meta, H1-H6, images, links, performance"]
    F --> G["Stage 6: Structured Data & Schema<br/>Validate JSON-LD, Microdata, OpenGraph, Twitter cards"]
    G --> H["Stage 7: Link Equity & Backlinks<br/>Classify internal/external links, verify nofollow/dofollow"]
    H --> I["Stage 8: Rule-Based Issue Engine<br/>Generate categorized findings with severity ratings"]
    I --> J["Stage 9: 11-Category Scorecard & AI<br/>Compute scores, compile 30/60/90-day AI roadmap"]
    J --> K["Database Persistence & Status Check<br/>Save audit records; lock user quota unless role == 'admin'"]

    style A fill:#F1F5F9,stroke:#475569,stroke-width:2px
    style B fill:#FEE2E2,stroke:#EF4444,stroke-width:2px
    style E fill:#E0F2FE,stroke:#0EA5E9,stroke-width:2px
    style H fill:#FEF3C7,stroke:#F59E0B,stroke-width:2px
    style J fill:#D1FAE5,stroke:#10B981,stroke-width:2px
    style K fill:#EDE9FE,stroke:#8B5CF6,stroke-width:2px
```

---

## 13. SEO Checks Visual Map (11 Categories)

```mermaid
graph TD
    Audit["SEO AUDIT ENGINE"]

    Audit --> C1["1. Technical SEO (15%)"]
    C1 --> C1a["HTTP Status Codes (200, 301, 404, 500)"]
    C1 --> C1b["SSL / HTTPS Certificate Validity"]
    C1 --> C1c["Robots.txt & Meta Robots Tags"]
    C1 --> C1d["XML Sitemap Accessibility"]
    C1 --> C1e["Canonical Tag Configuration"]

    Audit --> C2["2. On-Page SEO (15%)"]
    C2 --> C2a["Title Tag (Length 30–60 chars, presence)"]
    C2 --> C2b["Meta Description (Length 120–160 chars)"]
    C2 --> C2c["H1 Tag (Exactly one per page, unique)"]
    C2 --> C2d["Heading Hierarchy (H2, H3 sequential)"]
    C2 --> C2e["OpenGraph & Twitter Card Metadata"]

    Audit --> C3["3. Content Quality (10%)"]
    C3 --> C3a["Word Count & Thin Content Detection"]
    C3 --> C3b["Text-to-HTML Code Ratio"]
    C3 --> C3c["Reading Time & Readability"]
    C3 --> C3d["Duplicate Title / Content Hashes"]

    Audit --> C4["4. Indexability (12%)"]
    C4 --> C4a["Noindex / Nofollow Directives"]
    C4 --> C4b["Canonical Mismatches"]
    C4 --> C4c["Redirect Chains & Loops"]
    C4 --> C4d["Orphan Page Detection"]

    Audit --> C5["5. Link Architecture (10%)"]
    C5 --> C5a["Internal vs External Link Distribution"]
    C5 --> C5b["Broken Links (404 Detection)"]
    C5 --> C5c["Empty or Generic Anchor Text ('click here')"]
    C5 --> C5d["Nofollow vs Dofollow Ratio"]

    Audit --> C6["6. Performance & Speed (10%)"]
    C6 --> C6a["Time to First Byte (TTFB)"]
    C6 --> C6b["Total Page Weight & HTML Size"]
    C6 --> C6c["Static Asset Count (JS, CSS, Fonts)"]
    C6 --> C6d["Compression (Gzip / Brotli)"]

    Audit --> C7["7. Schema & Structured Data (8%)"]
    C7 --> C7a["JSON-LD Structured Data Syntax"]
    C7 --> C7b["Schema Types (Organization, Article, etc.)"]
    C7 --> C7c["Microdata & RDFa Validation"]

    Audit --> C8["8. Image Optimization (5%)"]
    C8 --> C8a["Missing Alt Text Detection"]
    C8 --> C8b["Oversized Images (> 100 KB)"]
    C8 --> C8c["Next-Gen Formats (WebP, AVIF, SVG)"]

    Audit --> C9["9. Accessibility (5%)"]
    C9 --> C9a["HTML Lang Attribute"]
    C9 --> C9b["Viewport & Mobile Responsiveness"]
    C9 --> C9c["Form Labels & ARIA Attributes"]

    Audit --> C10["10. Security (5%)"]
    C10 --> C10a["Mixed Content Insecure Scripts/Images"]
    C10 --> C10b["Strict-Transport-Security (HSTS)"]
    C10 --> C10c["X-Frame-Options & CSP Headers"]

    Audit --> C11["11. AI Search Optimization (5%)"]
    C11 --> C11a["Entity Density & Structured Facts"]
    C11 --> C11b["Conversational Query Readiness"]
    C11 --> C11c["Direct Answer Snippet Viability"]
```

---

## 14. Page Discovery & Multi-Page Crawling

When crawling a domain, the tool explores multiple pages using Breadth-First Search (BFS):

```mermaid
flowchart TD
    Root["Root Domain<br/>https://example.com/"] --> SMap["Sitemap Parser<br/>Extract URLs"]
    Root --> SeedQueue["Crawl Queue (Depth 0)"]
    SMap -.-> SeedQueue

    SeedQueue --> FetchP1["Fetch Page 1 (Root)"]
    FetchP1 --> ParseP1["Parse HTML & Extract Links"]

    ParseP1 --> Q1["Discovered Links (Depth 1)"]
    Q1 --> P2["/about"]
    Q1 --> P3["/pricing"]
    Q1 --> P4["/blog"]

    P2 --> ParseP2["Parse /about Links"]
    P3 --> ParseP3["Parse /pricing Links"]
    P4 --> ParseP4["Parse /blog Links"]

    ParseP4 --> Q2["Discovered Links (Depth 2)"]
    Q2 --> P5["/blog/seo-guide"]
    Q2 --> P6["/blog/tech-audit"]

    P1Results["Page 1 Metrics"] --- Aggregator["Audit Aggregator"]
    P2Results["Page 2 Metrics"] --- Aggregator
    P3Results["Page 3 Metrics"] --- Aggregator
    P4Results["Page 4 Metrics"] --- Aggregator
    P5Results["Page 5 Metrics"] --- Aggregator
    P6Results["Page 6 Metrics"] --- Aggregator

    Aggregator --> Combined["Domain-Wide Health Score & Issues"]

    style Root fill:#0F172A,stroke:#38BDF8,stroke-width:2px,color:#FFF
    style Aggregator fill:#1E3A5F,stroke:#0EA5E9,stroke-width:2px,color:#FFF
    style Combined fill:#10B981,stroke:#059669,stroke-width:2px,color:#FFF
```

---

## 15. Result Generation Flow

```mermaid
flowchart LR
    Raw["Raw HTML & Headers"] --> Extract["Data Extraction<br/>(Cheerio & Axios)"]
    Extract --> Checks["SEO Check Evaluation<br/>(services/pageAnalyzer.js)"]
    Checks --> Issues["Issue Compilation<br/>(services/issueEngine.js)"]
    Issues --> Weights["Weighted Category Scoring<br/>(services/scoreEngine.js)"]
    Weights --> AI["AI Strategic Plan<br/>(services/aiAnalyzer.js)"]
    AI --> Store["Database Tables<br/>(audits, pages, issues)"]
    Store --> View["Interactive UI & PDF<br/>(reportService.js)"]

    style Raw fill:#F8FAFC,stroke:#64748B
    style Checks fill:#E0F2FE,stroke:#0EA5E9
    style Issues fill:#FEE2E2,stroke:#EF4444
    style Weights fill:#FEF3C7,stroke:#F59E0B
    style AI fill:#EDE9FE,stroke:#8B5CF6
    style View fill:#D1FAE5,stroke:#10B981
```

---

## 16. SEO Scoring System & Exact Formulas

### The 11 Weight Categories

| Category Key | Category Name | Weight | What It Evaluates |
| :--- | :--- | :---: | :--- |
| `score_weight_technical` | Technical SEO | **15%** | Status codes, SSL, robots.txt, XML sitemap, canonicals. |
| `score_weight_onpage` | On-Page SEO | **15%** | Title tag length, meta descriptions, H1 presence/uniqueness, headings. |
| `score_weight_content` | Content Quality | **10%** | Word count, text-to-code ratio, thin content, readability. |
| `score_weight_indexability`| Indexability | **12%** | Noindex directives, canonical mismatches, redirect chains. |
| `score_weight_links` | Link Architecture | **10%** | Internal link distribution, broken links (404), anchor texts. |
| `score_weight_performance`| Performance | **10%** | TTFB, page response time, HTML payload weight, asset volume. |
| `score_weight_schema` | Schema / Structured | **8%** | JSON-LD syntax, schema types, OpenGraph, Twitter cards. |
| `score_weight_images` | Image Optimization | **5%** | Alt text presence, oversized images (>100KB), modern formats. |
| `score_weight_accessibility`| Accessibility | **5%** | HTML lang, viewport tag, mobile scaling, semantic landmarks. |
| `score_weight_security` | Security | **5%** | HTTPS enforcement, mixed content, HSTS, secure headers. |
| `score_weight_aiSearch` | AI Search Readiness | **5%** | Entity density, structured facts, LLM answerability. |
| **TOTAL** | | **100%** | Fully normalized scale |

### The Scoring Formula

```text
Category Score = 100 - SUM(Issue Deductions within Category)

Issue Deductions:
  - Critical Severity : -15 points per occurrence
  - High Severity     : -8 points per occurrence
  - Medium Severity   : -4 points per occurrence
  - Low / Info        : -1 point per occurrence

Overall SEO Score = ROUND( SUM( Category Score × (Category Weight / 100) ) )
```

---

## 17. Issue Engine & Finding Lifecycle

```mermaid
flowchart TD
    Detect["Defect Detected on Page<br/>e.g. Missing Title Tag on /pricing"] --> Classify["Assign Category & Severity<br/>Category: On-Page | Severity: CRITICAL"]
    Classify --> Explain["Construct Issue Payload<br/>Title, Problem Description, Impact, Recommendation"]
    Explain --> Persist["Save to 'seo_issues' Table<br/>Linked via audit_id and page_id"]
    Persist --> Group["Group by Severity on Dashboard<br/>Critical (Red), High (Orange), Medium (Yellow), Low (Blue)"]
    Group --> Action["Developer Fix Guidance<br/>Concrete HTML/Config code example provided"]

    style Detect fill:#FEE2E2,stroke:#EF4444,stroke-width:2px
    style Classify fill:#FEF3C7,stroke:#F59E0B,stroke-width:2px
    style Explain fill:#E0F2FE,stroke:#0EA5E9,stroke-width:2px
    style Action fill:#D1FAE5,stroke:#10B981,stroke-width:2px
```

---

## 18. AI Recommendations & Intelligence Layer

```mermaid
flowchart LR
    A["Audit Findings & Metrics"] --> B["AI Strategic Analyzer<br/>(OpenAI / Claude API)"]
    B --> C["30/60/90 Day Roadmap<br/>Phase 1: Critical Fixes<br/>Phase 2: Content Optimization<br/>Phase 3: Authority Building"]
    B --> D["Automated Meta Suggestions<br/>Click-worthy Title & Meta Descriptions"]
    B --> E["Interactive AI Chat Assistant<br/>Direct Q&A grounded in audit data"]

    style A fill:#F8FAFC,stroke:#475569
    style B fill:#EDE9FE,stroke:#8B5CF6,stroke-width:2px
    style C fill:#D1FAE5,stroke:#10B981
    style D fill:#E0F2FE,stroke:#0EA5E9
    style E fill:#FEF3C7,stroke:#F59E0B
```

---

## 19. Report System & Excel Generation

Reports are accessible through the web UI (`#view-reports`) or downloaded as standalone artifacts:

- **Interactive Web Report**: Displays executive summaries, interactive category cards, filterable issue tables, and page explorer views.
- **Multi-Tab Excel Workbook (`services/reportService.js` via `ExcelJS`)**:
  - `Summary Sheet`: Overall health score, domain metadata, category breakdown.
  - `Pages Sheet`: Complete list of audited URLs with status codes, load times, titles, H1s, word counts, and issue counts.
  - `Issues Sheet`: Full log of every discovered issue with severity, category, URL, description, and recommendation.
  - `Links Sheet`: Catalog of internal and external hyperlinks with HTTP status and anchor text.
  - `Images Sheet`: Every image asset with source URL, alt text presence, and file size.

---

## 20. PDF Report Generation Pipeline

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Browser
    participant ReportRoute as /api/reports/download/:file
    participant ReportService as services/reportService.js
    participant DB as Database (init.js)
    participant PDFKit as PDFKit Engine

    User->>Browser: Click "Download Executive PDF"
    Browser->>ReportRoute: GET /api/reports/download/audit-report-*.pdf?token=...
    ReportRoute->>ReportService: generateAuditPdf(auditId)
    ReportService->>DB: Fetch audit, pages, issues, category scores, AI insights
    ReportService->>PDFKit: Initialize Document (A4, 595.28 x 841.89 pt)
    PDFKit->>PDFKit: 1. Render Cover Page (Title, URL, Score Ring, Date)
    PDFKit->>PDFKit: 2. Executive Summary & KPIs Grid
    PDFKit->>PDFKit: 3. 11-Category Score Breakdown Dashboard
    PDFKit->>PDFKit: 4. Technical SEO Deep Dive
    PDFKit->>PDFKit: 5. On-Page SEO Analysis
    PDFKit->>PDFKit: 6. Performance & Speed Assessment
    PDFKit->>PDFKit: 7. Content Quality & Thin Content Table
    PDFKit->>PDFKit: 8. Security & SSL Compliance
    PDFKit->>PDFKit: 9. Complete Issues Log (Critical to Low)
    PDFKit->>PDFKit: 10. Paginated Page-by-Page Audit Table
    PDFKit->>PDFKit: 11. AI Strategic 30/60/90 Day Roadmap
    PDFKit->>PDFKit: 12. Priority Developer Action Plan
    PDFKit->>PDFKit: 13. Header & Footer (Page X of Y, Timestamp)
    PDFKit-->>ReportService: Write to storage/reports/audit-report-*.pdf
    ReportService-->>ReportRoute: Stream binary PDF to client
    ReportRoute-->>Browser: Content-Type: application/pdf (Inline / Download)
```

---

## 21. Data Flow Architecture

```mermaid
flowchart TD
    User([User In Browser]) -->|1. Enter URL & Credentials| WebUI[Frontend Application]
    WebUI -->|2. HTTP POST with Cookie| Server[Express Backend API]

    subgraph Security & Access Layer
        Server --> AuthCheck{Auth Middleware}
        AuthCheck --> RoleCheck{Admin Role?}
        RoleCheck -- Admin --> Claim[Unconditional Slot Claimed]
        RoleCheck -- Normal User --> LockCheck{Audit Quota Check}
        LockCheck -->|1-Time Slot Available| Claim
    end

    subgraph Crawler & Analyzer Engine
        Claim --> Crawler[BFS Crawler Engine]
        Crawler -->|HTTP GET Request| TargetSite[(Target Website)]
        TargetSite -->|HTML & Assets| Crawler
        Crawler --> Parser[Page Analyzer & Cheerio]
        Parser --> Rules[Issue Engine Rules]
        Rules --> Scorer[Weighted Scoring Engine]
        Scorer --> AIModule[AI Intelligence Analyzer]
    end

    subgraph Persistence Layer
        Crawler -.-> DB[(Database: SQLite / PureJS)]
        Parser -.-> DB
        Rules -.-> DB
        Scorer -.-> DB
        AIModule -.-> DB
    end

    subgraph Reporting Layer
        DB --> PDFEngine[PDFKit Document Generator]
        DB --> ExcelEngine[ExcelJS Spreadsheet Generator]
        PDFEngine --> Storage[(storage/reports/)]
        ExcelEngine --> Storage
        Storage --> Delivery[Protected File Stream]
    end

    Delivery -->|PDF / Excel Download| WebUI
    WebUI -->|Visual Dashboard & Charts| User

    style User fill:#F8FAFC,stroke:#0F172A,stroke-width:2px
    style TargetSite fill:#FEF3C7,stroke:#D97706,stroke-width:2px
    style DB fill:#E0F2FE,stroke:#0284C7,stroke-width:2px
    style Storage fill:#F3E8FF,stroke:#7E22CE,stroke-width:2px
```

---

## 22. System Architecture

```mermaid
graph TD
    subgraph Client Tier [Frontend Client]
        HTML[public/index.html<br/>Responsive Single-Page Layout]
        CSS[public/css/app.css<br/>CSS Variables & Modern Palette]
        JS[public/js/app.js<br/>Vanilla State, Router & Event Handlers]
    end

    subgraph Server Tier [Node.js / Express Server]
        ServerJS[server.js<br/>Middleware, Helmet, Rate Limits, CookieParser]
        AuthRoute[routes/auth.js<br/>Register, Login, Me, Logout]
        AuditRoute[routes/audit.js<br/>Create, Status, Single, Delete]
        PagesRoute[routes/pages.js<br/>Page Explorer & Details]
        ReportRoute[routes/report.js<br/>PDF & Excel Generation & Download]
        AdminRoute[routes/admin.js<br/>Stats, User Management, Resets]
        SettingsRoute[routes/settings.js<br/>Weights & API Provider Config]
        AIRoute[routes/ai.js<br/>Analysis, Suggestions, Chat]
    end

    subgraph Service Tier [Core Business Logic]
        AuthSvc[services/authService.js<br/>PBKDF2, Tokens, Device Binding]
        CrawlSvc[services/crawler.js<br/>BFS Crawling, Robot & Sitemap Sync]
        AnalyzeSvc[services/pageAnalyzer.js<br/>HTML Extraction & Checks]
        ScoreSvc[services/scoreEngine.js<br/>11 Weighted Categories]
        IssueSvc[services/issueEngine.js<br/>Finding Generation & Remediation]
        AISvc[services/aiService.js<br/>Roadmap, Chat, Meta Generator]
        ReportSvc[services/reportService.js<br/>PDFKit Enterprise Reports]
    end

    subgraph Storage Tier [Persistence]
        DBInit[database/init.js<br/>Universal Dual-Engine DB Interface]
        DBFile[(storage/seo_audit_data.json<br/>or SQLite Database)]
        PDFStore[(storage/reports/<br/>Generated Documents)]
    end

    HTML --> JS
    JS -->|REST API Calls| ServerJS
    ServerJS --> AuthRoute & AuditRoute & PagesRoute & ReportRoute & AdminRoute & SettingsRoute & AIRoute

    AuthRoute --> AuthSvc
    AuditRoute --> AuthSvc & CrawlSvc & ScoreSvc & IssueSvc & AISvc
    PagesRoute --> AnalyzeSvc
    ReportRoute --> ReportSvc & AuthSvc
    AdminRoute --> AuthSvc
    AIRoute --> AISvc

    AuthSvc & CrawlSvc & AnalyzeSvc & ScoreSvc & IssueSvc & ReportSvc --> DBInit
    DBInit --> DBFile
    ReportSvc --> PDFStore
```

---

## 23. User vs. System Interaction Workflow

| Stage | User Action | System Execution | Output / Feedback |
| :---: | :--- | :--- | :--- |
| **1** | Navigates to web application | Serves `index.html`, initializes UI state | Dashboard displayed; checks session token |
| **2** | Clicks "Sign In" or "Register" | Validates input format, hashes password, verifies uniqueness | Sets `seo_device_token` cookie, returns session |
| **3** | Enters website URL & clicks "Start Audit" | Checks auth, checks role, validates device cookie | Claims audit slot; returns `auditId` |
| **4** | Watches audit progress | Runs BFS crawler, parses DOM, validates robots/sitemap | Real-time terminal logs stage updates |
| **5** | Waiting for completion | Calculates 11 category scores, generates issues, runs AI | Locks user account unless `role == 'admin'` |
| **6** | Explores audit results | Queries database for compiled scorecard and issues | Health gauge, category cards, issues table |
| **7** | Filters issues by severity | Filters `seo_issues` by Critical / High / Medium / Low | Filtered cards with problem, impact, code fix |
| **8** | Clicks "Download PDF" | Triggers `generateAuditPdf`, streams binary buffer | Browser downloads executive 14-section PDF |
| **9** | User attempts 2nd audit | Checks user `audit_status` and `role` | Standard user: 403 Forbidden; Admin: Allowed |
| **10**| Admin accesses admin panel | Validates `req.user.role === 'admin'` | Admin dashboard with stats and user controls |

---

## 24. Security, Device Lock & Access Control

```mermaid
stateDiagram-v2
    [*] --> Unauthenticated

    Unauthenticated --> Registered: POST /api/auth/register
    Registered --> DeviceBound: Set HttpOnly Cookie (seo_device_token)

    Unauthenticated --> LoggingIn: POST /api/auth/login
    LoggingIn --> ValidatingRole: Verify Password Hash

    ValidatingRole --> AdminBypass: Role == 'admin' (PUJA)
    ValidatingRole --> ValidatingDevice: Role == 'user'

    ValidatingDevice --> DeviceBound: Device Token Matches
    ValidatingDevice --> DeviceBlocked: Unrecognized Device (403 deviceBlocked)

    AdminBypass --> UnlimitedAudits: Never Locked
    DeviceBound --> AuditAvailable: audit_used = 0 & audit_status = 'available'

    AuditAvailable --> AuditInProgress: POST /api/audits (Slot Claimed)
    AuditInProgress --> AuditLocked: Crawl Completes (Normal User Locked)

    AuditLocked --> AuditBlocked: Subsequent Audit Attempt (403 auditLocked)

    AuditLocked --> AuditAvailable: Admin Reset (PUT /api/admin/users/:id/reset-audit)
    DeviceBlocked --> DeviceBound: Admin Reset (PUT /api/admin/users/:id/reset-device)
```

---

## 25. Admin Management Panel & Controls

Users with `role: 'admin'` gain access to the dedicated Admin Panel (`#view-admin` via `/api/admin/`):

- **Real-Time Platform KPI Cards**:
  - Total Users registered (active vs disabled).
  - Audit Usage metrics (locked accounts vs available accounts).
  - Total Active Device Bindings.
  - Total Audits Run across the platform.
- **User Management Operations**:
  - **Reset Audit (`PUT /api/admin/users/:id/reset-audit`)**: Resets `audit_used = 0` and `audit_status = 'available'`, enabling the user to run another audit.
  - **Reset Device (`PUT /api/admin/users/:id/reset-device`)**: Removes the existing device binding, allowing the user to bind a new computer or browser.
  - **Lock Account (`PUT /api/admin/users/:id/lock`)**: Suspends the user account (`account_status = 'disabled'`), terminating active sessions.
  - **Unlock Account (`PUT /api/admin/users/:id/unlock`)**: Restores account access.

---

## 26. Error Handling & Edge Cases

```mermaid
flowchart TD
    Action["User Action / Request"] --> Valid{"Request Valid?"}

    Valid -- Invalid URL --> E1["400 Bad Request<br/>'Invalid URL format'"]
    Valid -- Private IP in Live Mode --> E2["400 Bad Request<br/>'Blocked URL: Scanning internal addresses is prohibited'"]
    Valid -- Unauthenticated --> E3["401 Unauthorized<br/>'Authentication required'"]
    Valid -- Duplicate User/Phone/Email --> E4["400 Bad Request<br/>'This username/phone/email is already taken'"]
    Valid -- Device Mismatch (User) --> E5["403 Forbidden<br/>'Device not authorized. Account linked to another device'"]
    Valid -- Audit Already Used (User) --> E6["403 Forbidden<br/>'Your SEO audit has already been used'"]
    Valid -- Target Site Down/Timeout --> E9["Audit Failed Status<br/>'Connection timed out after 15000ms'"]
    Valid -- Success / Admin --> OK["Execute Process Successfully"]

    style E1 fill:#FEE2E2,stroke:#EF4444
    style E2 fill:#FEE2E2,stroke:#EF4444
    style E3 fill:#FEF3C7,stroke:#F59E0B
    style E4 fill:#FEE2E2,stroke:#EF4444
    style E5 fill:#FEE2E2,stroke:#EF4444
    style E6 fill:#FEE2E2,stroke:#EF4444
    style E9 fill:#FEE2E2,stroke:#EF4444
    style OK fill:#D1FAE5,stroke:#10B981
```

---

## 27. Technology Stack

| Layer | Component / Package | Version | Purpose in Application |
| :--- | :--- | :---: | :--- |
| **Runtime** | Node.js | `>= 18.0.0` | Server execution environment. |
| **Backend Framework**| Express | `^4.18.2` | RESTful API server, routing, static file delivery. |
| **Database Engine** | Universal Dual Engine | Custom | `better-sqlite3` when compiled, or fallback `PureJsDatabase` (`storage/seo_audit_data.json`). |
| **HTML Parser** | Cheerio | `^1.0.0-rc.12`| High-speed DOM scraping, selector extraction, metadata parsing. |
| **HTTP Client** | Axios | `^1.6.7` | Asynchronous page fetching, header inspection, SSL validation. |
| **Robots Parser** | robots-parser | `^3.0.1` | Standards-compliant parsing of robots.txt directives. |
| **XML Parser** | xml2js | `^0.6.2` | XML sitemap parsing and URL extraction. |
| **PDF Generation** | PDFKit | `^0.14.0` | Vector document builder for 14-section executive PDF reports. |
| **Excel Export** | ExcelJS | `^4.4.0` | Multi-tab spreadsheet generation (Summary, Pages, Issues). |
| **Security Headers** | Helmet | `^7.1.0` | Content-Security-Policy and HTTP security headers. |
| **Rate Limiting** | express-rate-limit | `^7.2.0` | Brute-force and resource exhaustion mitigation. |
| **Cookies** | cookie-parser | `^1.4.7` | HttpOnly cookie parsing for device lock token verification. |
| **Cryptography** | Native `node:crypto` | Built-in | PBKDF2 hashing, secure random tokens, UUID generation. |
| **Frontend Styling** | Vanilla CSS3 | Custom | Custom design tokens, responsive flex/grid layouts, no Tailwind. |
| **Frontend Logic** | Vanilla JavaScript (ES6+)| Custom | Component routing, live scan animation, modal management. |
| **Icons & Fonts** | FontAwesome & Inter | CDN | UI icons and typography. |

---

## 28. Project Directory Structure

```text
seochecktool/
├── database/
│   └── init.js                  # Universal DB engine (PureJS & SQLite) + Dedicated Admin Seeder
├── public/
│   ├── css/
│   │   └── app.css              # Design system tokens, layouts, gauges, modals
│   ├── js/
│   │   └── app.js               # Client state, router, auth gate, admin banner & panel
│   └── index.html               # Single-page interface with 13 functional views
├── routes/
│   ├── admin.js                 # Admin management APIs (stats, resets, lock/unlock)
│   ├── ai.js                    # AI analysis triggers, suggestions, assistant chat
│   ├── audit.js                 # Audit initiation, progress polling, single audit view
│   ├── auth.js                  # User registration, login, logout, session verification
│   ├── pages.js                 # Page explorer and single-page inspection
│   ├── report.js                # PDF and Excel generation & protected download
│   └── settings.js              # Scoring weight adjustments & API provider keys
├── services/
│   ├── aiAnalyzer.js            # Strategic roadmap compiler & SEO insight engine
│   ├── aiChatService.js         # Interactive contextual AI chatbot
│   ├── aiSearchService.js       # LLM search readiness & entity analysis
│   ├── aiService.js             # Multi-provider AI coordinator (OpenAI, Claude)
│   ├── auditModel.js            # Audit normalization & consistency checks
│   ├── authService.js           # PBKDF2 hashing, device tokens, 1-audit slots & admin bypass
│   ├── competitorService.js     # Side-by-side domain comparison engine
│   ├── crawler.js               # Asynchronous BFS web crawler with queue management
│   ├── historyService.js        # Audit comparison & delta tracking over time
│   ├── issueEngine.js           # Rule-based issue generator with 4 severity tiers
│   ├── jsRenderer.js            # Headless JavaScript rendering fallback
│   ├── pageAnalyzer.js          # DOM scraper (meta, headings, content, images, links)
│   ├── reportService.js         # PDFKit enterprise report & ExcelJS generator
│   ├── robotsService.js         # Robots.txt fetcher & directive evaluator
│   ├── schemaValidator.js       # JSON-LD & structured data validator
│   ├── scoreEngine.js           # 11-category weighted 0-100 scoring algorithm
│   └── sitemapService.js        # XML sitemap fetcher & URL extractor
├── storage/
│   ├── reports/                 # Directory containing generated PDF & Excel files
│   └── seo_audit_data.json      # Persistent database JSON store
├── package.json                 # Project dependencies and startup scripts
├── server.js                    # Express application entrypoint, middleware, routes
├── test_auth_audit_lock.js      # Automated 23-step verification test suite
└── test_admin_and_user_flows.js # Automated 15-step user vs admin verification suite
```

---

## 29. Existing APIs & Routes Reference

### Authentication Routes (`/api/auth`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Registers new user (5 fields), binds device, sets HttpOnly cookie. |
| `POST` | `/api/auth/login` | Public | Authenticates via username/email + password; checks device token. |
| `GET` | `/api/auth/me` | User / Admin | Returns current user profile, audit quota, and device binding status. |
| `POST` | `/api/auth/logout` | Authenticated| Terminates session and clears `seo_device_token` cookie. |

### Audit Engine Routes (`/api/audits`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/audits` | Authenticated| Returns history of audits with scores and page counts. |
| `POST` | `/api/audits` | User / Admin | Initiates audit. Enforces device lock & quota for users; unlimited for admin. |
| `GET` | `/api/audits/:id` | Authenticated| Returns full audit data: scores, category summaries, issues. |
| `DELETE`| `/api/audits/:id` | User / Admin | Deletes audit record and associated pages/issues. |

### Admin Management Routes (`/api/admin`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/stats` | Admin Only | System stats (total users, active devices, audits completed). |
| `GET` | `/api/admin/users` | Admin Only | Full list of registered users, audit statuses, and devices. |
| `PUT` | `/api/admin/users/:id/reset-audit` | Admin Only | Resets user audit count to 0 and status to `available`. |
| `PUT` | `/api/admin/users/:id/reset-device`| Admin Only | Clears registered device token, allowing new device binding. |
| `PUT` | `/api/admin/users/:id/lock` | Admin Only | Disables user account (`account_status = 'disabled'`). |
| `PUT` | `/api/admin/users/:id/unlock` | Admin Only | Restores disabled user account to active status. |

---

## 30. Installation & Setup Instructions

### Prerequisites
- Node.js version 18.0.0 or higher
- Windows, macOS, or Linux operating system

### Quick Start

```bash
# 1. Clone or open repository folder
cd d:\seochecktool

# 2. Install dependencies
npm install

# 3. Start the application
npm start
```

The application will start, automatically configure the database engine and the dedicated administrator account, and listen on port `3000`:
- **Web Dashboard**: `http://localhost:3000`
- **Admin Management Panel**: `http://localhost:3000` (click Admin Panel in sidebar after signing in as `PUJA`)
- **API Health Check**: `http://localhost:3000/api/audits`

---

## 31. Verification & Testing Guide (User vs Admin)

The repository includes automated test suites to verify both account types independently:

### Automated Test Suites

```bash
# 1. Run User Lifecycle & Security Test Suite (23 assertions)
node test_auth_audit_lock.js

# 2. Run User vs Administrator Comparative Test Suite (15 assertions)
node test_admin_and_user_flows.js
```

### Manual Testing Walkthrough

#### A. Standard User Test Flow
1. Open `http://localhost:3000` in your browser.
2. Click **Register** and create a new test user account with a unique username, mobile number, and email.
3. Observe the dashboard banner: **"SEO Audit Available (1 Remaining)"**.
4. Enter `https://example.com` and click **START AUDIT**.
5. Wait for the audit to finish.
6. Notice the banner updates to: **"Your SEO Audit Has Already Been Used"**. The submit button is disabled.
7. Attempting to start another audit is rejected by the server (`403 Forbidden`).
8. Attempting to sign in to this user account from a different browser or incognito window is blocked with **"Device Not Authorized"**.

#### B. Administrator Test Flow
1. Open `http://localhost:3000`.
2. Click **Sign In** and authenticate using:
   - **Username**: `PUJA` (or Email: `lakumpooja808@gmail.com`)
   - **Password**: `Puja@2901`
3. Observe the banner: **"ADMIN: UNLIMITED AUDITS"** ("You are signed in as an Administrator. You have unlimited audits, searches, and report downloads.").
4. Enter a website (e.g. `https://example.com`) and start an audit.
5. Once complete, run another audit with a different URL (e.g. `https://example.org`). Notice it succeeds.
6. Run an audit on the same URL again. Notice it succeeds without restriction.
7. Click **Admin Panel** in the sidebar:
   - Review platform statistics.
   - View the registered users table.
   - Click **Reset Audit** on the test user from Step A to restore their audit access.
   - Click **Reset Device** on any user to clear their device binding.

---

## 32. Current Limitations

> As determined strictly from the existing implementation:

1. **JavaScript-Rendered SPAs (Client-Side Rendering)**: The crawler primarily uses `Cheerio` over raw HTML responses. Websites that rely entirely on client-side JavaScript hydration (e.g. CSR React/Angular/Vue without SSR) may not have dynamically injected elements indexed.
2. **Single Device Policy for Standard Users**: Non-admin users are strictly bound to the first browser used. Switching browsers requires an administrator to reset the device binding.
3. **One-Time Free Audit for Standard Users**: Non-admin accounts include exactly 1 audit run. Additional audits require an administrator reset or registration of a new unique account.

---

## 33. Glossary of Terms

- **Breadth-First Search (BFS)**: A crawling algorithm that visits all neighbor pages at depth level $N$ before proceeding to pages at depth $N+1$.
- **Canonical Tag**: An HTML `<link rel="canonical" href="...">` element telling search engines which URL represents the master copy of a page.
- **Cheerio**: Fast, flexible, and lean implementation of core jQuery designed specifically for the server to parse and manipulate HTML DOM structures.
- **HttpOnly Cookie**: A cookie attribute preventing client-side JavaScript from accessing session data, mitigating Cross-Site Scripting (XSS) token theft.
- **OpenGraph (OG)**: Metadata protocols (e.g. `og:title`, `og:image`) enabling web pages to become rich preview objects on social media platforms.
- **PBKDF2 (Password-Based Key Derivation Function 2)**: A cryptographic key derivation algorithm applying a pseudorandom function (SHA-512) along with salt across 100,000 iterations to resist brute-force attacks.
- **Robots.txt**: A text file placed at domain root instructing web crawlers which URLs they are permitted or forbidden to access.
- **SSRF (Server-Side Request Forgery)**: A security vulnerability where an attacker manipulates a server into issuing requests to internal or private IP addresses.
- **Time to First Byte (TTFB)**: The time elapsed between the client sending an HTTP request and receiving the first byte of response data from the server.
- **XML Sitemap**: A structured XML document listing all canonical pages on a website to help search engine crawlers discover content efficiently.
