# SiteServe — Specialised SEO Agent Team Architecture
**Document Version:** 1.0.0  
**Status:** Implemented & Regression-Verified  
**Component:** Agent Orchestrator & Cross-Cutting Controls  

---

## 1. Architectural Overview

The SiteServe SEO Agent Architecture establishes an enterprise-grade multi-agent execution pipeline on top of the existing SiteServe core engine. Rather than using unconstrained autonomous loops, it utilizes a **deterministic, evidence-based orchestrator** that delegates specific analytical and optimization tasks to 50 specialist roles across 10 departments.

```
                           ┌────────────────────────┐
                           │   HTTP REST API Client │
                           │  (/api/agents/tasks)   │
                           └───────────┬────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           CENTRAL AGENT ORCHESTRATOR                            │
│                                                                                 │
│  ┌────────────────────┐   ┌────────────────────┐   ┌─────────────────────────┐  │
│  │ Tenant Concurrency │   │   Deduplication    │   │ Prompt Injection / SSRF │  │
│  │   Control (Max 3)  │   │  Cache (SHA-256)   │   │     Security Guards     │  │
│  └────────────────────┘   └────────────────────┘   └─────────────────────────┘  │
│                                      │                                          │
│                                      ▼                                          │
│  ┌───────────────────────────────────────────────────────────────────────────┐  │
│  │                        SAFETY GATE & APPROVAL ENGINE                      │  │
│  │      (Halts live destructive actions for human review in PENDING state)   │  │
│  └───────────────────────────────────┬───────────────────────────────────────┘  │
│                                      │ (Approved / Read-Only)                   │
│                                      ▼                                          │
│  ┌───────────────────────────────────────────────────────────────────────────┐  │
│  │                         BOUNDED RECOVERY EXECUTOR                         │  │
│  │                  (3 Attempts, Timeouts, Latency Logging)                  │  │
│  └───────────────────────────────────┬───────────────────────────────────────┘  │
└──────────────────────────────────────┼──────────────────────────────────────────┘
                                       │
        ┌──────────────────────────────┼──────────────────────────────┐
        ▼                              ▼                              ▼
┌───────────────┐              ┌───────────────┐              ┌───────────────┐
│ Technical SEO │              │  On-Page SEO  │              │ AI Search GEO │
│  Specialists  │              │  Specialists  │              │  Specialists  │
│ (Roles 11-15) │              │ (Roles 16-20) │              │ (Roles 31-35) │
└───────┬───────┘              └───────┬───────┘              └───────┬───────┘
        │                              │                              │
        └──────────────────────────────┼──────────────────────────────┘
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                      REUSED SITESERVE CORE SERVICES & DATA                      │
│                                                                                 │
│   crawler.js        detailedCheckEngine.js   scoreEngine.js   auditModel.js     │
│   keywordService.js llmsTxtService.js        reportService.js n8nService.js     │
└──────────────────────────────────────┬──────────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                       CROSS-CUTTING POST-VALIDATORS & STORAGE                   │
│                                                                                 │
│   Data Quality Check ─── False-Positive Validator ─── PII Scrubber              │
│   Cost Accounting    ─── Trace Persistence         ─── Budget Ledger            │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Central Orchestrator Design

### 2.1 Task Routing & Dispatch Lifecycle
1. **Authentication & RBAC:**
   Every request must carry a valid Bearer token or session cookie. The user's role and account status are verified against the `users` table.
2. **Quota & Budget Validation:**
   The orchestrator invokes `validateUserQuota` to ensure the user has not exceeded their plan limits and `checkUserBudget` to verify monthly token spend has not exceeded their limit ($10.00 default).
3. **Concurrency Control:**
   In-memory tracker `tenantConcurrencyMap` caps non-admin users to a maximum of **3 concurrent tasks**. If a user issues excessive simultaneous requests, the system returns `HTTP 429 Too Many Requests`.
4. **Idempotency & Deduplication:**
   Tasks are fingerprinted using SHA-256 over `(specialistId + normalizedInput)`. Duplicate requests received within a **10-minute TTL window** are resolved instantly from memory with `costUsd: 0` and `durationMs: 0`, preventing redundant model invocations.
5. **Safety Gate:**
   Actions designated as live or potentially destructive require explicit user confirmation. These tasks enter a `PENDING_APPROVAL` status and are held until approved via `POST /api/agents/approvals/:id`.

### 2.2 Execution Tracing & State Persistence
Every task dispatch creates an entry in `agent_tasks`. Each discrete internal operation (tool call, sub-check, fallback) creates an audit record in `agent_execution_traces` capturing:
- `step_name`: Description of the action.
- `tool_called`: Name of the executed tool.
- `tool_input` / `tool_output`: Redacted arguments and outputs.
- `latency_ms`: Duration in milliseconds.
- `status`: `SUCCESS`, `WARN`, or `ERROR`.

---

## 3. The 10 Cross-Cutting Capabilities

| # | Capability | Implementation Mechanism | Enforcement Point |
| :-: | :--- | :--- | :--- |
| **1** | **Security** | Prompt injection regex filters (`sanitizePromptInput`), tool allowlists (`validateToolPermission`), SSRF validation (`validateAgentUrl`), and RBAC. | Pre-execution |
| **2** | **Payment & Quota** | Atomic database checks (`audit_used < audit_limit`), in-memory race-condition locks (`auditInProgress`), and account status verification. | Pre-execution |
| **3** | **Data Quality** | Schema structure verification (`validateDataQuality`), required key assertions, empty array warnings, and NaN/null sanity checks. | Post-execution |
| **4** | **False-Positive Validation** | Ground truth cross-referencing (`validateAgainstGroundTruth`) against crawled DOM tables (`audit_pages`, `sitemap_results`, `robots_results`). | Post-execution |
| **5** | **Cost & Quota Management** | Precise per-token USD accounting (`estimateTaskCostUsd`) based on active model pricing ($0.15/1M input, $0.60/1M output for mini). | Post-execution |
| **6** | **Privacy & PII Scrubbing** | Regex-based redaction (`scrubPii`, `scrubObjectPii`) replacing emails, phone numbers, bearer tokens, and API keys with `[REDACTED_PII]`. | In-flight / Storage |
| **7** | **Experiment Validation** | Structured hypothesis builder (`structureExperimentHypothesis`) formatting recommendations with Null Hypothesis, Control, Variant, and Success Metrics. | Recommendation formatting |
| **8** | **Accessibility (WCAG)** | DOM signal analyzer (`auditAccessibilitySignals`) evaluating image alt tags, semantic landmarks (`main`, `nav`, `header`), and viewport responsiveness. | On-page / Technical checks |
| **9** | **Knowledge Quality** | Strict labeling standards enforcing `FACT` (crawled proof), `AI_INFERENCE` (model suggestion), or `NOT_CONFIGURED` (unconfigured integration). | Result formatting |
| **10** | **Job Recovery** | Bounded retry executor (`executeWithRecovery`) with up to 3 attempts, exponential backoff, per-task timeouts, and graceful error logging. | Execution wrapper |

---

## 4. Database Schema Specification

The agent architecture introduces four specialized tables into `PureJsDatabase`:

```sql
-- Dispatched specialist tasks
CREATE TABLE IF NOT EXISTS agent_tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  audit_id TEXT,
  department TEXT NOT NULL,
  specialist_id TEXT NOT NULL,
  status TEXT NOT NULL, -- PENDING_APPROVAL, RUNNING, COMPLETED, FAILED, CANCELLED
  input_payload TEXT,
  output_payload TEXT,
  evidence TEXT,
  cost_usd REAL DEFAULT 0,
  tokens_used INTEGER DEFAULT 0,
  provider TEXT,
  duration_ms INTEGER DEFAULT 0,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Granular step-by-step latency & tool usage trace
CREATE TABLE IF NOT EXISTS agent_execution_traces (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  audit_id TEXT,
  specialist_id TEXT NOT NULL,
  step_name TEXT NOT NULL,
  tool_called TEXT,
  tool_input TEXT,
  tool_output TEXT,
  latency_ms INTEGER DEFAULT 0,
  status TEXT DEFAULT 'SUCCESS',
  timestamp TEXT NOT NULL
);

-- Per-user agent spending ledger
CREATE TABLE IF NOT EXISTS agent_budgets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  monthly_budget_usd REAL DEFAULT 10.0,
  current_spend_usd REAL DEFAULT 0.0,
  updated_at TEXT NOT NULL
);

-- Safety gate approvals for destructive or live actions
CREATE TABLE IF NOT EXISTS agent_safety_approvals (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL, -- PENDING, APPROVED, REJECTED
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT
);
```

---

## 5. Safety Approval Gate Workflow

```
Specialist Dispatched (requireApproval: true)
                     │
                     ▼
Task saved in DB (status: 'PENDING_APPROVAL')
Approval record created in agent_safety_approvals
                     │
                     ▼
Client receives HTTP 202 Accepted + approvalId
                     │
         ┌───────────┴───────────┐
         ▼                       ▼
    [User Approves]         [User Rejects]
         │                       │
         ▼                       ▼
POST /api/agents/       POST /api/agents/
approvals/:id (APPROVE) approvals/:id (REJECT)
         │                       │
         ▼                       ▼
Task executes handler   Task marked CANCELLED
status: 'COMPLETED'     status: 'CANCELLED'
```

---

## 6. API Route Contracts

All agent endpoints are routed under `/api/agents` and protected by `requireAuth`:

1. `GET /api/agents/departments`: Catalog of all 10 departments and leads.
2. `GET /api/agents/specialists`: Catalog of all 50 specialists (supports `?department=<id>`).
3. `GET /api/agents/specialists/:id`: Returns schema, limits, and tools for a specific role.
4. `POST /api/agents/tasks`: Dispatches a task `{ specialistId, input, requireApproval }`.
5. `GET /api/agents/tasks`: Returns task history for the user (supports `?auditId=&limit=`).
6. `GET /api/agents/tasks/:id`: Returns task details including full execution traces.
7. `POST /api/agents/pipeline`: Runs an orchestrated workflow across multiple departments.
8. `GET /api/agents/budget`: Returns current USD spend, monthly limit, and remaining budget.
9. `GET /api/agents/approvals`: Lists pending approvals.
10. `POST /api/agents/approvals/:id`: Resolves an approval with `{ action: 'APPROVE' | 'REJECT' }`.

