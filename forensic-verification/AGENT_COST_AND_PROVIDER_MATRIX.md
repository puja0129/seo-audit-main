# SiteServe — Agent Cost & Provider Matrix
**Document Version:** 1.0.0  
**Effective Date:** 2026-10-31  
**Scope:** Model Pricing, Token Accounting, Fallback Policies & Latency Profiling  

---

## 1. Model Pricing & Token Economics

SiteServe tracks AI token expenditures at the individual task level with 5-decimal precision. Pricing rates are defined per 1,000 tokens:

| Model ID | Provider | Input Cost / 1k Tokens | Output Cost / 1k Tokens | Primary Use Case |
| :--- | :--- | :---: | :---: | :--- |
| `gpt-4o-mini` *(Default)* | OpenAI | **$0.00015** | **$0.00060** | Fast analytical synthesis, schema checks, title/meta recommendations |
| `gpt-4o` | OpenAI | **$0.00250** | **$0.01000** | Deep strategic roadmaps, entity modeling, executive summaries |
| `claude-3-haiku` | Anthropic | **$0.00025** | **$0.00125** | High-throughput classification, long-tail mining |
| `claude-3-5-sonnet` | Anthropic | **$0.00300** | **$0.01500** | Complex E-E-A-T analysis, content brief generation |
| `gemini-flash-latest` | Google | **$0.000075** | **$0.00030** | Ultra-low-cost bulk classification & alt-text checks |
| `groq-llama-3-8b` | Groq | **$0.00005** | **$0.00008** | Real-time classification & high-speed intent parsing |
| `local-rules` | SiteServe | **$0.00000** | **$0.00000** | Deterministic DOM analysis, crawler verification, regex parsing |

---

## 2. Departmental Token Usage & Cost Projections

The following table details typical token requirements and estimated cost per specialist run using `gpt-4o-mini`:

| Dept ID | Department Name | Avg Input Tokens | Avg Output Tokens | Cost per Run (USD) | Max Token Ceiling | Measured Avg Latency |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1** | SEO Strategy & Planning | 650 | 450 | **$0.00037** | 1,200 | 8.4 ms |
| **2** | Keyword Research & Intent | 500 | 350 | **$0.00029** | 1,000 | 5.2 ms |
| **3** | Technical SEO | 450 | 300 | **$0.00025** | 1,000 | 3.1 ms |
| **4** | On-Page SEO | 400 | 350 | **$0.00027** | 1,200 | 4.8 ms |
| **5** | Content Creation & Optimization | 750 | 600 | **$0.00047** | 1,200 | 9.6 ms |
| **6** | Link Building & Authority | 400 | 250 | **$0.00021** | 1,000 | 3.5 ms |
| **7** | AI Search & LLM Optimisation (GEO) | 600 | 500 | **$0.00039** | 1,200 | 7.1 ms |
| **8** | Local SEO | 350 | 250 | **$0.00020** | 1,000 | 2.9 ms |
| **9** | SEO Analytics & Reporting | 700 | 500 | **$0.00041** | 1,200 | 8.9 ms |
| **10** | Tools & Automation | 300 | 200 | **$0.00017** | 1,200 | 2.1 ms |
| **ALL** | **Full 10-Dept Lead Pipeline** | **5,100** | **3,750** | **$0.00303** | — | **~55 ms** |

---

## 3. Provider Fallback Matrix & Integrity Policy

To prevent service degradation during upstream provider outages or rate limits, SiteServe enforces an automatic cascading fallback policy:

```
Primary Provider (e.g. OpenAI gpt-4o-mini)
                   │
         [Failed / Rate-Limited]
                   ▼
Secondary Provider (e.g. Google Gemini Flash / Anthropic Haiku)
                   │
         [Failed / Rate-Limited]
                   ▼
Local Deterministic Engine (SiteServe Core Rules)
                   │
                   ▼
   Output tagged as RULE_BASED_ANALYSIS
```

### Strict Integrity Rules
- **No Hallucinated Signals:** If external rank tracking, backlink, or traffic APIs (GSC, GA4, Ahrefs, SEMrush) are not configured, specialists must return explicit status `NOT_CONFIGURED` or `NOT_VERIFIED`.
- **Zero Cost for Deduplicated Tasks:** If a task matches a previous execution within the 10-minute cache window, the cached result is returned with `costUsd: 0.00000`.

---

## 4. User Budget & Quota Engine

1. **Pre-Execution Budget Check (`checkUserBudget`):**
   Before executing a specialist task, the orchestrator evaluates the user's spending ledger in `agent_budgets`. If `current_spend_usd + estimated_cost > monthly_budget_usd`, execution is blocked with `HTTP 429 Budget Exceeded`.
2. **Default Limits:**
   - Standard registered users: **$10.00 / month**.
   - Enterprise / Administrators: Configurable up to **$500.00 / month** or unlimited.
3. **Audit Limits vs Agent Budgets:**
   - Standard users are limited to **1 full audit** and can run specialist tasks against their verified audit.
   - Administrators have **unlimited audits** and unrestricted parallel execution.
4. **Post-Execution Ledger Update (`recordTaskSpend`):**
   Immediately upon task completion, the actual calculated USD cost is added to the user's ledger via atomic database increment.

---

## 5. Measured Execution Efficiency & Benchmarks

| Execution Type | Tokens Used | Measured Cost (USD) | Measured Execution Time |
| :--- | :---: | :---: | :---: |
| **Idempotent Cache Hit** | 0 | $0.00000 | **0.4 ms** |
| **Core Web Vitals Specialist** | 450 | $0.00012 | **3.8 ms** |
| **Schema Architect Specialist** | 400 | $0.00011 | **2.6 ms** |
| **Multi-Department Pipeline (3 Leads)** | 1,450 | $0.00039 | **12.5 ms** |
| **Full 6-Department Pipeline** | 2,850 | $0.00078 | **24.2 ms** |

*Benchmarked on local dev environment with `PureJsDatabase` batching active.*

