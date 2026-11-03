/**
 * Database Engine
 *
 * Provides a universal database interface.
 * If better-sqlite3 is present, it uses it.
 * Otherwise, it uses a high-performance, pure JavaScript in-process
 * database engine that persists to storage/seo_audit_data.json.
 *
 * This ensures 100% compatibility across all Node versions (including Node 22 on Windows)
 * with zero C++ compilation dependencies.
 */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const isVercel = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const STORAGE_DIR = isVercel
  ? path.join('/tmp', 'storage')
  : path.join(__dirname, '..', 'storage');
const JSON_DB_PATH = path.join(STORAGE_DIR, 'seo_audit_data.json');
const REPORTS_DIR = path.join(STORAGE_DIR, 'reports');

function ensureDirs() {
  if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
  if (!fs.existsSync(REPORTS_DIR)) fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

// ─── Pure JS In-Memory & File-Persisted Database Engine ───────────────────────

class PureJsDatabase {
  constructor(filePath) {
    this.filePath = filePath;
    this.tables = {};
    this.autoIncrement = {};
    // ── Write-batching state ────────────────────────────────────────────────
    // Dirty flag: set when in-memory data differs from persisted file.
    // A debounced timer flushes at most once per FLUSH_INTERVAL_MS.
    // forceSave() bypasses the debounce for critical milestones (audit complete).
    this._dirty = false;
    this._flushTimer = null;
    this._FLUSH_INTERVAL_MS = (process.env.NODE_ENV === 'test') ? 0 : 200; // immediate in test, debounced in production
    this._inTransaction = false;   // when true, skip scheduling (flush at end)
    this.load();
    this._registerExitFlush();
  }

  // Register a one-time process-exit handler to flush any pending writes.
  _registerExitFlush() {
    const flush = () => { if (this._dirty) this._writeFile(); };
    process.once('exit', flush);
    process.once('SIGINT', () => { flush(); process.exit(0); });
    process.once('SIGTERM', () => { flush(); process.exit(0); });
    process.once('uncaughtException', (err) => {
      console.error('Uncaught exception — flushing DB before exit:', err.message);
      try { flush(); } catch {}
    });
  }

  load() {
    ensureDirs();
    // In serverless environments (/tmp), seed from bundled project data if fresh
    if (!fs.existsSync(this.filePath)) {
      const bundledSeed = path.join(__dirname, '..', 'storage', 'seo_audit_data.json');
      if (fs.existsSync(bundledSeed) && this.filePath !== bundledSeed) {
        try {
          fs.copyFileSync(bundledSeed, this.filePath);
        } catch (e) {
          console.warn('Seed copy warning:', e.message);
        }
      }
    }
    if (fs.existsSync(this.filePath)) {
      try {
        if (this._dirty) {
          this._writeFile();
          return;
        }
        const stat = fs.statSync(this.filePath);
        if (this.lastLoadedMtime && stat.mtimeMs <= this.lastLoadedMtime) {
          return;
        }
        let data = null;
        for (let retry = 0; retry < 5; retry++) {
          try {
            const raw = fs.readFileSync(this.filePath, 'utf8');
            data = JSON.parse(raw);
            break;
          } catch (readErr) {
            try {
              Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
            } catch {}
          }
        }
        if (data && data.tables) {
          this.tables = data.tables || {};
          this.autoIncrement = data.autoIncrement || {};
          this.lastLoadedMtime = stat.mtimeMs;
        }
      } catch (e) {
        if (!this.tables) {
          this.tables = {};
          this.autoIncrement = {};
        }
      }
    }
  }

  reload() {
    if (this._flushTimer) {
      clearTimeout(this._flushTimer);
      this._flushTimer = null;
    }
    this._dirty = false;
    this.lastLoadedMtime = 0;
    this.load();
  }

  // Internal: write the JSON file to disk immediately.
  _writeFile() {
    ensureDirs();
    try {
      const payload = JSON.stringify({
        tables: this.tables,
        autoIncrement: this.autoIncrement
      });
      const tmpPath = `${this.filePath}.tmp.${process.pid}`;
      fs.writeFileSync(tmpPath, payload, 'utf8');
      try {
        fs.renameSync(tmpPath, this.filePath);
      } catch {
        fs.writeFileSync(this.filePath, payload, 'utf8');
        try { fs.unlinkSync(tmpPath); } catch {}
      }
      if (fs.existsSync(this.filePath)) {
        this.lastLoadedMtime = fs.statSync(this.filePath).mtimeMs;
      }
      this._dirty = false;
    } catch (e) {
      console.warn('DB save warning:', e.message);
    }
  }

  // Debounced save: marks dirty and schedules a flush.
  // Called after every in-memory mutation.
  save() {
    this._dirty = true;
    if (this._inTransaction) return; // transaction will flush at end
    if (this._FLUSH_INTERVAL_MS === 0) {
      this._writeFile();
      return;
    }
    if (this._flushTimer) return;   // already scheduled
    this._flushTimer = setTimeout(() => {
      this._flushTimer = null;
      if (this._dirty) this._writeFile();
    }, this._FLUSH_INTERVAL_MS);
  }

  // Force-flush immediately — use at critical milestones (audit complete, stage transitions).
  forceSave() {
    if (this._flushTimer) {
      clearTimeout(this._flushTimer);
      this._flushTimer = null;
    }
    if (this._dirty) this._writeFile();
  }

  getNextId(table) {
    if (!this.tables[table]) this.tables[table] = [];
    const maxId = this.tables[table].reduce((max, r) => {
      return typeof r.id === 'number' && r.id > max ? r.id : max;
    }, 0);
    const next = Math.max(this.autoIncrement[table] || 1, maxId + 1);
    this.autoIncrement[table] = next + 1;
    return next;
  }

  pragma() {}

  exec(sql) {
    const statements = sql.split(';').map(s => s.trim()).filter(Boolean);
    for (const stmt of statements) {
      if (/^CREATE\s+TABLE/i.test(stmt)) {
        const match = stmt.match(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_]+)/i);
        if (match) {
          const tableName = match[1];
          if (!this.tables[tableName]) {
            this.tables[tableName] = [];
            this.autoIncrement[tableName] = 1;
          }
        }
      } else if (/^INSERT\s+OR\s+IGNORE\s+INTO/i.test(stmt) || /^INSERT\s+INTO/i.test(stmt)) {
        this.executeInsertStatement(stmt);
      }
    }
    this.save();
  }

  executeInsertStatement(stmt) {
    const match = stmt.match(/INSERT\s+(?:OR\s+IGNORE\s+)?INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*(.+)/is);
    if (!match) return;
    const table = match[1];
    const cols = match[2].split(',').map(c => c.trim());
    const valBlock = match[3].trim();

    if (!this.tables[table]) this.tables[table] = [];

    const tuples = parseSqlTuples(valBlock);
    for (const tupleStr of tuples) {
      const vals = parseSqlValues(tupleStr);
      const row = {};
      cols.forEach((col, idx) => {
        row[col] = vals[idx] !== undefined ? vals[idx] : null;
      });

      // Check unique key or name if table has it
      const existing = this.tables[table].find(r => {
        if (row.key && r.key === row.key) return true;
        if (row.name && r.name === row.name) return true;
        if (row.id && r.id === row.id) return true;
        return false;
      });

      if (!existing) {
        if (row.id === undefined || row.id === null) {
          row.id = this.getNextId(table);
        }
        this.tables[table].push(row);
      }
    }
  }

  transaction(fn) {
    // Suppress per-operation debounce scheduling inside the transaction.
    // Call save() at the end to trigger a debounced flush rather than a synchronous 35MB write.
    return (...args) => {
      this._inTransaction = true;
      try {
        const res = fn(...args);
        return res;
      } finally {
        this._inTransaction = false;
        if (this._dirty) {
          this.save();
        }
      }
    };
  }

  prepare(sql) {
    const db = this;
    const cleanSql = sql.trim();

    return {
      run(...params) {
        return db.executeRun(cleanSql, params);
      },
      get(...params) {
        const rows = db.executeSelect(cleanSql, params);
        return rows.length > 0 ? rows[0] : null;
      },
      all(...params) {
        return db.executeSelect(cleanSql, params);
      }
    };
  }

  executeRun(sql, params) {
    // 1. DELETE
    if (/^DELETE\s+FROM/i.test(sql)) {
      const match = sql.match(/DELETE\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+))?/i);
      if (match) {
        const table = match[1];
        const whereClause = match[2];
        if (!this.tables[table]) return { changes: 0 };

        if (!whereClause) {
          const count = this.tables[table].length;
          this.tables[table] = [];
          this.save();
          return { changes: count };
        }

        const initial = this.tables[table].length;
        this.tables[table] = this.tables[table].filter(row => !evaluateWhere(row, whereClause, params));
        const changes = initial - this.tables[table].length;
        this.save();
        return { changes };
      }
    }

    // 2. UPDATE
    if (/^UPDATE/i.test(sql)) {
      const match = sql.match(/UPDATE\s+([a-zA-Z0-9_]+)\s+SET\s+(.+?)(?:\s+WHERE\s+(.+))?$/is);
      if (match) {
        const table = match[1];
        const setClause = match[2];
        const whereClause = match[3];
        if (!this.tables[table]) this.tables[table] = [];

        let paramIdx = 0;
        const setAssignments = splitCommaOutsideParentheses(setClause);
        const updates = [];

        for (const assign of setAssignments) {
          const parts = assign.split('=').map(p => p.trim());
          const col = parts[0];
          const valExpr = parts[1];

          if (valExpr === '?') {
            updates.push({ col, value: params[paramIdx++] });
          } else if (/^COALESCE\(\?,\s*([a-zA-Z0-9_]+)\)/i.test(valExpr)) {
            const passed = params[paramIdx++];
            updates.push({ col, value: passed, isCoalesce: true });
          } else if (valExpr === 'CURRENT_TIMESTAMP') {
            updates.push({ col, value: new Date().toISOString() });
          } else if (/^\w+\s*\+\s*1$/i.test(valExpr)) {
            // Handle col = col + 1 pattern for atomic increments
            const colName = valExpr.split('+')[0].trim();
            updates.push({ col, value: null, isIncrement: true, incrCol: colName });
          } else if (/^([a-zA-Z0-9_]+)\s*\+\s*\?$/i.test(valExpr)) {
            // Handle col = col + ? pattern for parameter increments/additions
            const colName = valExpr.match(/^([a-zA-Z0-9_]+)\s*\+\s*\?$/i)[1].trim();
            const addVal = params[paramIdx++];
            updates.push({ col, value: addVal, isParamAdd: true, addCol: colName });
          } else if (valExpr.trim().toUpperCase() === 'NULL') {
            updates.push({ col, value: null });
          } else {
            updates.push({ col, value: stripQuotes(valExpr) });
          }
        }

        const whereParams = params.slice(paramIdx);
        let changes = 0;

        for (const row of this.tables[table]) {
          if (!whereClause || evaluateWhere(row, whereClause, whereParams)) {
            for (const u of updates) {
              if (u.isCoalesce) {
                if (u.value !== null && u.value !== undefined) row[u.col] = u.value;
              } else if (u.isIncrement) {
                row[u.col] = (parseInt(row[u.incrCol] || row[u.col] || 0, 10) + 1);
              } else if (u.isParamAdd) {
                const base = parseFloat(row[u.addCol] || row[u.col] || 0);
                const toAdd = parseFloat(u.value || 0);
                row[u.col] = Math.round((base + toAdd) * 100000) / 100000;
              } else {
                row[u.col] = u.value;
              }
            }
            changes++;
          }
        }

        this.save();
        return { changes };
      }
    }

    // 3. INSERT OR REPLACE / INSERT OR IGNORE / INSERT
    if (/^INSERT/i.test(sql)) {
      const match = sql.match(/INSERT(?:\s+OR\s+(REPLACE|IGNORE))?\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/is);
      if (match) {
        const orClause = match[1]; // REPLACE or IGNORE or undefined
        const table = match[2];
        const cols = match[3].split(',').map(c => c.trim());
        const placeholders = match[4].split(',').map(p => p.trim());

        if (!this.tables[table]) this.tables[table] = [];

        const row = {};
        let paramIdx = 0;

        // Named object param vs positional array
        const isNamedParam = params.length === 1 && typeof params[0] === 'object' && params[0] !== null && !Array.isArray(params[0]);
        const namedObj = isNamedParam ? params[0] : null;

        cols.forEach((col, idx) => {
          const ph = placeholders[idx];
          if (namedObj && ph.startsWith('@')) {
            const key = ph.slice(1);
            row[col] = namedObj[key] !== undefined ? namedObj[key] : null;
          } else if (ph === '?') {
            row[col] = params[paramIdx++] !== undefined ? params[paramIdx - 1] : null;
          } else if (ph === 'CURRENT_TIMESTAMP') {
            row[col] = new Date().toISOString();
          } else {
            row[col] = stripQuotes(ph);
          }
        });

        const isExplicitId = (row.id !== undefined && row.id !== null);

        // Find existing record by unique criteria
        const uniqueFinder = (r) => {
          if (isExplicitId && r.id === row.id) return true;
          if (table === 'settings' && r.key === row.key) return true;
          if (table === 'users' && r.email && String(r.email).toLowerCase() === String(row.email || '').toLowerCase()) return true;
          if (table === 'sessions' && r.token && r.token === row.token) return true;
          if (table === 'api_providers' && r.name === row.name) return true;
          if (table === 'sitemap_results' && r.audit_id === row.audit_id) return true;
          if (table === 'robots_results' && r.audit_id === row.audit_id) return true;
          if (table === 'audit_pages' && r.audit_id === row.audit_id && r.url === row.url) return true;
          if (table === 'user_devices' && r.user_id === row.user_id) return true;
          return false;
        };

        const existingIdx = this.tables[table].findIndex(uniqueFinder);

        if (existingIdx >= 0) {
          const existingId = this.tables[table][existingIdx].id;
          if (orClause === 'IGNORE') {
            return { lastInsertRowid: existingId, changes: 0 };
          } else {
            row.id = isExplicitId ? row.id : existingId;
            this.tables[table][existingIdx] = { ...this.tables[table][existingIdx], ...row };
            this.save();
            return { lastInsertRowid: row.id, changes: 1 };
          }
        } else {
          if (!isExplicitId) {
            row.id = this.getNextId(table);
          }
          this.tables[table].push(row);
          this.save();
          return { lastInsertRowid: row.id, changes: 1 };
        }
      }
    }

    return { changes: 0 };
  }

  executeSelect(sql, params) {
    let remaining = sql.trim();

    // 1. LIMIT
    let limit = null;
    const limitMatch = remaining.match(/\s+LIMIT\s+(\d+)\s*$/i);
    if (limitMatch) {
      limit = parseInt(limitMatch[1], 10);
      remaining = remaining.slice(0, limitMatch.index).trim();
    }

    // 2. ORDER BY
    let orderByClause = null;
    const orderMatch = remaining.match(/\s+ORDER\s+BY\s+(.+)$/i);
    if (orderMatch) {
      orderByClause = orderMatch[1].trim();
      remaining = remaining.slice(0, orderMatch.index).trim();
    }

    // 3. WHERE
    let whereClause = null;
    const whereMatch = remaining.match(/\s+WHERE\s+(.+)$/i);
    if (whereMatch) {
      whereClause = whereMatch[1].trim();
      remaining = remaining.slice(0, whereMatch.index).trim();
    }

    // 4. LEFT JOIN
    let joinTable = null;
    let joinAlias = null;
    let joinOn = null;
    const joinMatch = remaining.match(/\s+LEFT\s+JOIN\s+([a-zA-Z0-9_]+)(?:\s+([A-Za-z0-9_]+))?\s+ON\s+(.+)$/i);
    if (joinMatch) {
      joinTable = joinMatch[1].trim();
      joinAlias = joinMatch[2] ? joinMatch[2].trim() : null;
      joinOn = joinMatch[3].trim();
      remaining = remaining.slice(0, joinMatch.index).trim();
    }

    // 5. SELECT ... FROM ...
    const fromMatch = remaining.match(/^SELECT\s+(.+?)\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+([A-Za-z0-9_]+))?$/is);
    if (!fromMatch) {
      return [];
    }

    const selectClause = fromMatch[1].trim();
    const primaryTable = fromMatch[2].trim();

    let rows = this.tables[primaryTable] || [];

    // WHERE filtering (Filter early before copy and join)
    if (whereClause) {
      rows = rows.filter(row => evaluateWhere(row, whereClause, params));
    }

    // Shallow copy matching rows
    rows = rows.map(r => ({ ...r }));

    // Handle Join
    if (joinTable && joinOn && this.tables[joinTable]) {
      const joinRows = this.tables[joinTable];
      const joined = [];

      for (const pRow of rows) {
        const onParts = joinOn.split('=').map(s => s.trim());
        const leftProp = onParts[0].replace(/^[a-zA-Z0-9_]+\./, '');
        const rightProp = onParts[1].replace(/^[a-zA-Z0-9_]+\./, '');

        const combined = { ...pRow };
        if (pRow[leftProp] !== null && pRow[leftProp] !== undefined) {
          const matchJ = joinRows.find(jRow => String(jRow[rightProp]) === String(pRow[leftProp]));
          if (matchJ) {
            combined.page_url = matchJ.url;
          }
        }
        joined.push(combined);
      }
      rows = joined;
    }

    // Aggregations (COUNT(*), SUM(...), COUNT(DISTINCT ...))
    if (/COUNT\(|SUM\(/i.test(selectClause)) {
      const aggRow = {};
      if (/COUNT\(\s*DISTINCT\s+([a-zA-Z0-9_]+)\s*\)\s+as\s+([a-zA-Z0-9_]+)/i.test(selectClause)) {
        const m = selectClause.match(/COUNT\(\s*DISTINCT\s+([a-zA-Z0-9_]+)\s*\)\s+as\s+([a-zA-Z0-9_]+)/i);
        const col = m[1];
        const alias = m[2];
        const distinctVals = new Set(rows.map(r => r[col]).filter(v => v !== null && v !== undefined && v !== ''));
        aggRow[alias] = distinctVals.size;
      }
      if (/COUNT\(\*\)\s+as\s+([a-zA-Z0-9_]+)/i.test(selectClause)) {
        const alias = selectClause.match(/COUNT\(\*\)\s+as\s+([a-zA-Z0-9_]+)/i)[1];
        aggRow[alias] = rows.length;
      }
      if (/SUM\(\s*CASE\s+WHEN\s+severity\s*=\s*'critical'\s+THEN\s*1\s+ELSE\s*0\s+END\s*\)\s+as\s+([a-zA-Z0-9_]+)/i.test(selectClause)) {
        aggRow.critical = rows.filter(r => r.severity === 'critical').length;
        aggRow.high = rows.filter(r => r.severity === 'high').length;
        aggRow.medium = rows.filter(r => r.severity === 'medium').length;
        aggRow.low = rows.filter(r => r.severity === 'low').length;
        aggRow.total = rows.length;
      }
      if (/SUM\(total_tokens\)\s+as\s+total_tokens/i.test(selectClause)) {
        aggRow.total_tokens = rows.reduce((s, r) => s + (parseInt(r.total_tokens, 10) || 0), 0);
        aggRow.total_cost = rows.reduce((s, r) => s + (parseFloat(r.estimated_cost_usd || r.total_cost) || 0), 0);
        aggRow.total_requests = rows.length;
      }
      if (Object.keys(aggRow).length > 0) return [aggRow];
    }

    // Generic DISTINCT single-column deduplication
    // e.g. SELECT DISTINCT domain FROM audits WHERE domain IS NOT NULL
    const genericDistinctMatch = selectClause.match(/^DISTINCT\s+([a-zA-Z0-9_]+)$/i);
    if (genericDistinctMatch) {
      const col = genericDistinctMatch[1];
      const distinctSet = new Set();
      const distinctRows = [];
      for (const r of rows) {
        const val = r[col];
        if (val !== null && val !== undefined && val !== '' && !distinctSet.has(val)) {
          distinctSet.add(val);
          distinctRows.push({ [col]: val });
        }
      }
      return distinctRows;
    }

    // Legacy: DISTINCT target_url (kept for backward compat)
    if (/DISTINCT\s+target_url/i.test(selectClause)) {
      const distinctSet = new Set();
      const distinctRows = [];
      for (const r of rows) {
        if (r.target_url && !distinctSet.has(r.target_url)) {
          distinctSet.add(r.target_url);
          distinctRows.push({ target_url: r.target_url });
        }
      }
      return distinctRows;
    }

    // ORDER BY
    if (orderByClause) {
      if (/CASE\s+(?:[a-zA-Z0-9_]+\.)?severity/i.test(orderByClause)) {
        const sevOrder = { critical: 1, high: 2, medium: 3, low: 4, info: 5 };
        rows.sort((a, b) => (sevOrder[a.severity] || 9) - (sevOrder[b.severity] || 9));
      } else {
        const parts = orderByClause.trim().split(/\s+/);
        const col = parts[0].replace(/^[a-zA-Z0-9_]+\./, '');
        const desc = /DESC/i.test(orderByClause);
        rows.sort((a, b) => {
          const valA = a[col] ?? '';
          const valB = b[col] ?? '';
          let cmp = 0;
          if (typeof valA === 'number' && typeof valB === 'number') {
            cmp = valA - valB;
          } else {
            cmp = String(valA).localeCompare(String(valB));
          }
          return desc ? -cmp : cmp;
        });
      }
    }

    // LIMIT
    // Column projection if specific columns requested (not '*' and not 'i.*')
    if (selectClause !== '*' && !/COUNT|SUM|AVG|MAX|MIN|DISTINCT/i.test(selectClause)) {
      const hasWildcard = selectClause.split(',').some(c => c.trim() === '*' || c.trim().endsWith('.*'));
      const requestedCols = selectClause.split(',').map(c => {
        const parts = c.trim().split(/\s+as\s+/i);
        const colName = parts[0].trim().replace(/^[a-zA-Z0-9_]+\./, '');
        const alias = parts[1] ? parts[1].trim() : colName;
        return { colName, alias };
      }).filter(c => c.colName !== '*');

      rows = rows.map(r => {
        const projected = hasWildcard ? { ...r } : {};
        for (const col of requestedCols) {
          projected[col.alias] = r[col.colName] !== undefined ? r[col.colName] : null;
        }
        return projected;
      });
    }

    // LIMIT
    if (limit && limit > 0) {
      rows = rows.slice(0, limit);
    }

    return rows;
  }
}

// ─── SQL Evaluation Helpers ──────────────────────────────────────────────────

function escapeRegex(string) {
  return String(string).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function evaluateSinglePart(row, trimmed, getNextParam) {
  // IS NULL / IS NOT NULL
  if (/\bIS\s+NULL\b/i.test(trimmed)) {
    const col = trimmed.split(/\s+/)[0].replace(/^[a-zA-Z0-9_]+\./, '');
    return row[col] === null || row[col] === undefined;
  }
  if (/\bIS\s+NOT\s+NULL\b/i.test(trimmed)) {
    const col = trimmed.split(/\s+/)[0].replace(/^[a-zA-Z0-9_]+\./, '');
    return row[col] !== null && row[col] !== undefined;
  }

  // 1. col LIKE ?
  if (/\bLIKE\s+\?/i.test(trimmed)) {
    const col = trimmed.split(/\s+/)[0].replace(/^[a-zA-Z0-9_]+\./, '');
    const pattern = String(getNextParam() ?? '');
    const val = String(row[col] || '');
    const escapedPattern = escapeRegex(pattern).replace(/%/g, '.*').replace(/_/g, '.');
    const regex = new RegExp('^' + escapedPattern + '$', 'i');
    return regex.test(val);
  }

  // 2. col LIKE 'literal'
  if (/\bLIKE\s+'([^']+)'/i.test(trimmed)) {
    const match = trimmed.match(/([a-zA-Z0-9_.]+)\s+LIKE\s+'([^']+)'/i);
    const col = match[1].replace(/^[a-zA-Z0-9_]+\./, '');
    const pattern = match[2];
    const val = String(row[col] || '');
    const escapedPattern = escapeRegex(pattern).replace(/%/g, '.*').replace(/_/g, '.');
    const regex = new RegExp('^' + escapedPattern + '$', 'i');
    return regex.test(val);
  }

  // 3. col IN ('a','b')
  if (/\bIN\s*\(([^)]+)\)/i.test(trimmed)) {
    const match = trimmed.match(/([a-zA-Z0-9_.]+)\s+IN\s*\(([^)]+)\)/i);
    const col = match[1].replace(/^[a-zA-Z0-9_]+\./, '');
    const rawList = match[2].split(',').map(s => stripQuotes(s.trim()));
    const rowVal = String(row[col] || '');
    return rawList.some(item => String(item) === rowVal);
  }

  // 4. col = ?
  if (/=\s*\?/i.test(trimmed)) {
    let col = trimmed.split('=')[0].trim().replace(/^[a-zA-Z0-9_]+\./, '');
    const targetVal = getNextParam();
    let rowVal = row[col];
    const lowerMatch = col.match(/^LOWER\((.+)\)$/i);
    if (lowerMatch) {
      col = lowerMatch[1].trim().replace(/^[a-zA-Z0-9_]+\./, '');
      rowVal = row[col] ? String(row[col]).toLowerCase() : '';
    }
    return String(rowVal ?? '') === String(targetVal ?? '');
  }

  // 5. col = literal
  if (/=\s*[^?]/i.test(trimmed)) {
    const parts = trimmed.split('=').map(p => p.trim());
    const col = parts[0].replace(/^[a-zA-Z0-9_]+\./, '');
    const targetVal = stripQuotes(parts[1]);
    return String(row[col] ?? '') === String(targetVal ?? '');
  }

  // 6. http_status > 0
  if (/http_status\s*>\s*0/i.test(trimmed)) {
    return !!(row.http_status && row.http_status > 0);
  }

  // 7. created_at >= ?
  if (/>=\s*\?/i.test(trimmed)) {
    const col = trimmed.split('>=')[0].trim().replace(/^[a-zA-Z0-9_]+\./, '');
    const targetVal = getNextParam();
    return !!(row[col] && new Date(row[col]) >= new Date(targetVal));
  }

  // 8. audit_used < audit_limit
  if (/([a-zA-Z0-9_]+)\s*<\s*([a-zA-Z0-9_]+)/i.test(trimmed)) {
    const match = trimmed.match(/([a-zA-Z0-9_]+)\s*<\s*([a-zA-Z0-9_]+)/i);
    if (match) {
      const leftVal = parseInt(row[match[1]] || 0, 10);
      const rightVal = parseInt(row[match[2]] || 0, 10);
      return leftVal < rightVal;
    }
  }

  return true;
}

function evaluateWhere(row, whereStr, params = []) {
  let paramIndex = 0;
  const getNextParam = () => params[paramIndex++];

  // Split on top-level AND (ignoring AND inside parentheses)
  const conds = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < whereStr.length; i++) {
    const char = whereStr[i];
    if (char === '(') depth++;
    else if (char === ')') depth--;

    if (depth === 0 && whereStr.substring(i, i + 5).toUpperCase() === ' AND ') {
      conds.push(cur.trim());
      cur = '';
      i += 4; // skip ' AND'
      continue;
    }
    cur += char;
  }
  if (cur.trim()) conds.push(cur.trim());

  for (const cond of conds) {
    const trimmed = cond.trim();

    // Check parenthesized OR condition e.g. (status = 'open' OR status IS NULL)
    const parenMatch = trimmed.match(/^\((.+)\)$/);
    const inner = parenMatch ? parenMatch[1].trim() : trimmed;

    if (/\s+OR\s+/i.test(inner)) {
      const orParts = inner.split(/\s+OR\s+/i);
      let anyTrue = false;
      const initialParamIndex = paramIndex;
      for (const part of orParts) {
        paramIndex = initialParamIndex; // reset for each OR branch
        if (evaluateSinglePart(row, part.trim(), getNextParam)) {
          anyTrue = true;
          break;
        }
      }
      if (!anyTrue) return false;
      continue;
    }

    if (!evaluateSinglePart(row, trimmed, getNextParam)) {
      return false;
    }
  }

  return true;
}

function parseSqlTuples(str) {
  const tuples = [];
  let inQuote = false;
  let quoteChar = '';
  let depth = 0;
  let cur = '';

  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if ((c === "'" || c === '"') && (i === 0 || str[i - 1] !== '\\')) {
      if (!inQuote) {
        inQuote = true;
        quoteChar = c;
      } else if (quoteChar === c) {
        inQuote = false;
      }
    }

    if (!inQuote) {
      if (c === '(') {
        depth++;
        if (depth === 1) {
          cur = '';
          continue;
        }
      } else if (c === ')') {
        depth--;
        if (depth === 0) {
          tuples.push(cur.trim());
          cur = '';
          continue;
        }
      }
    }

    if (depth > 0) {
      cur += c;
    }
  }

  return tuples;
}

function parseSqlValues(str) {
  const result = [];
  let cur = '';
  let inQuote = false;
  let quoteChar = '';

  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if ((c === "'" || c === '"') && (i === 0 || str[i - 1] !== '\\')) {
      if (!inQuote) {
        inQuote = true;
        quoteChar = c;
      } else if (quoteChar === c) {
        inQuote = false;
      }
    }

    if (c === ',' && !inQuote) {
      result.push(stripQuotes(cur.trim()));
      cur = '';
      continue;
    }
    cur += c;
  }
  if (cur.trim()) result.push(stripQuotes(cur.trim()));
  return result;
}

function splitCommaOutsideParentheses(str) {
  const result = [];
  let cur = '';
  let depth = 0;
  let inQuote = false;
  let quoteChar = '';

  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if ((c === "'" || c === '"') && (i === 0 || str[i - 1] !== '\\')) {
      if (!inQuote) {
        inQuote = true;
        quoteChar = c;
      } else if (quoteChar === c) {
        inQuote = false;
      }
    }

    if (!inQuote) {
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && depth === 0) {
        result.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += c;
  }
  if (cur.trim()) result.push(cur.trim());
  return result;
}

function stripQuotes(s) {
  if (s === null || s === undefined) return s;
  const str = String(s).trim();
  if ((str.startsWith("'") && str.endsWith("'")) || (str.startsWith('"') && str.endsWith('"'))) {
    return str.slice(1, -1).replace(/\\'/g, "'").replace(/\\"/g, '"');
  }
  if (!isNaN(str) && str !== '') {
    return Number(str);
  }
  return str;
}

// ─── Database Factory ───────────────────────────────────────────────────────

let dbInstance = null;
let _dbEngineLabel = 'unknown';

function getDB() {
  if (!dbInstance) {
    try {
      // Try better-sqlite3 if present on system
      const BetterSqlite3 = require('better-sqlite3');
      const sqlitePath = path.join(STORAGE_DIR, 'seo_audit.db');
      dbInstance = new BetterSqlite3(sqlitePath);
      dbInstance.pragma('journal_mode = WAL');
      dbInstance.pragma('foreign_keys = ON');
      _dbEngineLabel = 'better-sqlite3';
      console.log('[DB] Database engine: better-sqlite3 (WAL mode, native performance)');
    } catch {
      // Universal Pure-JS DB Engine fallback
      dbInstance = new PureJsDatabase(JSON_DB_PATH);
      _dbEngineLabel = 'PureJsDatabase';
      console.log('[DB] Database engine: PureJsDatabase (JSON file, write-batching active)');
    }
  }
  return dbInstance;
}

// Returns the active DB engine label — safe to expose in diagnostics.
function getDbEngineLabel() {
  return _dbEngineLabel;
}

/**
 * Migrate existing users to add new fields if missing.
 * Safe to run on every startup — only adds null fields.
 */
function migrateUsers(db) {
  try {
    const users = db.prepare('SELECT * FROM users').all();
    for (const u of users) {
      const needsMigration = (
        u.username === undefined ||
        u.phone === undefined ||
        u.audit_limit === undefined ||
        u.audit_used === undefined ||
        u.audit_status === undefined ||
        u.account_status === undefined
      );
      if (needsMigration) {
        db.prepare(`UPDATE users SET
          username = COALESCE(?, username),
          phone = COALESCE(?, phone),
          audit_limit = COALESCE(?, audit_limit),
          audit_used = COALESCE(?, audit_used),
          audit_status = COALESCE(?, audit_status),
          account_status = COALESCE(?, account_status)
          WHERE id = ?`).run(
          u.username || null,
          u.phone || null,
          u.audit_limit != null ? u.audit_limit : 1,
          u.audit_used != null ? u.audit_used : 0,
          u.audit_status || 'available',
          u.account_status || 'active',
          u.id
        );
      }
    }
  } catch (e) {
    console.warn('User migration warning:', e.message);
  }
}

function initDatabase() {
  ensureDirs();
  const db = getDB();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users;
    CREATE TABLE IF NOT EXISTS sessions;
    CREATE TABLE IF NOT EXISTS user_devices;
    CREATE TABLE IF NOT EXISTS settings;
    CREATE TABLE IF NOT EXISTS audits;
    CREATE TABLE IF NOT EXISTS audit_pages;
    CREATE TABLE IF NOT EXISTS page_links;
    CREATE TABLE IF NOT EXISTS page_images;
    CREATE TABLE IF NOT EXISTS page_schema;
    CREATE TABLE IF NOT EXISTS seo_issues;
    CREATE TABLE IF NOT EXISTS sitemap_results;
    CREATE TABLE IF NOT EXISTS robots_results;
    CREATE TABLE IF NOT EXISTS performance_results;
    CREATE TABLE IF NOT EXISTS backlinks;
    CREATE TABLE IF NOT EXISTS audit_reports;
    CREATE TABLE IF NOT EXISTS ai_insights;
    CREATE TABLE IF NOT EXISTS ai_page_analysis;
    CREATE TABLE IF NOT EXISTS ai_chat_messages;
    CREATE TABLE IF NOT EXISTS ai_usage;
    CREATE TABLE IF NOT EXISTS api_providers;
    CREATE TABLE IF NOT EXISTS external_link_cache;
    CREATE TABLE IF NOT EXISTS audit_keywords;
    CREATE TABLE IF NOT EXISTS serp_results;
    CREATE TABLE IF NOT EXISTS content_refresh_cache;
    CREATE TABLE IF NOT EXISTS automation_workflows;
    CREATE TABLE IF NOT EXISTS automation_executions;
    CREATE TABLE IF NOT EXISTS automation_logs;
    CREATE TABLE IF NOT EXISTS audit_checks;

    -- PHASE L Tables
    CREATE TABLE IF NOT EXISTS leads;
    CREATE TABLE IF NOT EXISTS linkedin_campaigns;
    CREATE TABLE IF NOT EXISTS marketing_campaigns;

    -- Traffic Analytics & Website Intelligence Tables
    CREATE TABLE IF NOT EXISTS analytics_connections;
    CREATE TABLE IF NOT EXISTS analytics_daily_metrics;
    CREATE TABLE IF NOT EXISTS analytics_page_metrics;
    CREATE TABLE IF NOT EXISTS analytics_source_metrics;
    CREATE TABLE IF NOT EXISTS search_console_metrics;

    -- Specialised SEO Agent Team Architecture Tables
    CREATE TABLE IF NOT EXISTS agent_tasks;
    CREATE TABLE IF NOT EXISTS agent_execution_traces;
    CREATE TABLE IF NOT EXISTS agent_budgets;
    CREATE TABLE IF NOT EXISTS agent_safety_approvals;
    CREATE TABLE IF NOT EXISTS security_audit_logs;

    INSERT OR IGNORE INTO settings (key, value) VALUES
      ('app_name', 'SEO Audit Platform'),
      ('max_pages_default', '50'),
      ('max_depth_default', '3'),
      ('crawl_delay_ms', '300'),
      ('crawl_timeout_ms', '10000'),
      ('crawl_concurrency', '5'),
      ('crawl_max_retries', '2'),
      ('max_response_size_kb', '2048'),
      ('score_weight_technical', '15'),
      ('score_weight_onpage', '15'),
      ('score_weight_content', '10'),
      ('score_weight_indexability', '12'),
      ('score_weight_links', '10'),
      ('score_weight_performance', '10'),
      ('score_weight_schema', '8'),
      ('score_weight_images', '5'),
      ('score_weight_accessibility', '5'),
      ('score_weight_security', '5'),
      ('score_weight_aiSearch', '5'),
      ('ai_provider', 'openai'),
      ('ai_model', 'gpt-4o-mini'),
      ('ai_temperature', '0.3'),
      ('ai_max_tokens', '2000'),
      ('ai_monthly_token_limit', '1000000'),
      ('ai_auto_analyze', '1'),
      ('ai_enabled', '0'),
      ('near_duplicate_threshold', '0.80'),
      ('pagespeed_mode', 'quick'),
      ('external_link_check_enabled', '1'),
      ('intent_engine', 'rule'),
      ('keyword_provider', 'none'),
      ('serp_provider', 'none'),
      ('backlink_provider', 'none');

    INSERT OR IGNORE INTO api_providers (name, display_name, is_enabled) VALUES
      ('google_search_console', 'Google Search Console', 0),
      ('ga4', 'Google Analytics 4', 0),
      ('clarity', 'Microsoft Clarity', 0),
      ('ahrefs', 'Ahrefs', 0),
      ('semrush', 'Semrush', 0),
      ('dataforseo', 'DataForSEO', 0),
      ('moz', 'Moz', 0),
      ('pagespeed', 'Google PageSpeed Insights', 0),
      ('openai', 'OpenAI (GPT-4o)', 0),
      ('anthropic', 'Anthropic (Claude)', 0),
      ('groq', 'Groq', 0),
      ('gemini', 'Google Gemini', 0),
      ('valueserp', 'ValueSERP', 0),
      ('serpapi', 'SerpAPI', 0),
      ('brightdata', 'BrightData SERP', 0),
      ('majestic', 'Majestic', 0);
  `);

  // Ensure Groq provider exists in api_providers for existing databases
  try {
    const existingGroq = db.prepare("SELECT id FROM api_providers WHERE name = 'groq'").get();
    if (!existingGroq) {
      db.prepare("INSERT INTO api_providers (name, display_name, is_enabled) VALUES ('groq', 'Groq', 0)").run();
    }
  } catch (e) {}

  // Standardize default 11-category scoring weights to ensure 100% sum
  const defaultWeights = [
    ['score_weight_technical', '15'],
    ['score_weight_onpage', '15'],
    ['score_weight_content', '10'],
    ['score_weight_indexability', '12'],
    ['score_weight_links', '10'],
    ['score_weight_performance', '10'],
    ['score_weight_schema', '8'],
    ['score_weight_images', '5'],
    ['score_weight_accessibility', '5'],
    ['score_weight_security', '5'],
    ['score_weight_aiSearch', '5']
  ];
  for (const [k, v] of defaultWeights) {
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(k, v);
  }

  // Remove legacy duplicate score_weight_ai_search key if it exists
  try {
    db.prepare("DELETE FROM settings WHERE key = 'score_weight_ai_search'").run();
  } catch (e) {}

  // Ensure audit_checks table exists (added in Phase B detailed check engine)
  try {
    const existingAuditChecks = db.prepare("SELECT COUNT(*) as cnt FROM audit_checks").get();
  } catch (e) {
    // Table doesn't exist yet — create it
    try {
      db.prepare(`CREATE TABLE IF NOT EXISTS audit_checks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        audit_id TEXT NOT NULL,
        check_code TEXT NOT NULL,
        category TEXT NOT NULL,
        subcategory TEXT,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        severity TEXT NOT NULL,
        score INTEGER,
        description TEXT,
        why_it_matters TEXT,
        actual_value TEXT,
        expected_value TEXT,
        evidence TEXT,
        recommendation TEXT,
        how_to_fix TEXT,
        affected_count INTEGER DEFAULT 0,
        sample_urls TEXT,
        automatable INTEGER DEFAULT 0,
        ai_recommendation TEXT,
        created_at TEXT
      )`).run();
    } catch (e2) {
      console.warn('[DB] audit_checks table creation warning:', e2.message);
    }
  }

  // Migrate existing users to have new fields
  migrateUsers(db);

  // Seed default automation workflows if empty
  try {
    const existingWf = db.prepare('SELECT COUNT(*) as count FROM automation_workflows').get();
    if (!existingWf || existingWf.count === 0) {
      const defaultWfs = [
        {
          id: 'wf_weekly_health',
          name: 'Weekly Full SEO Health Check & Report',
          description: 'Runs scheduled technical crawl, computes weighted scores, generates AI executive insights, and compiles PDF/HTML report.',
          trigger_type: 'schedule_weekly',
          trigger_config: JSON.stringify({ interval: '7d', cron: '0 0 * * 1' }),
          nodes: JSON.stringify([
            { id: 'trigger_1', type: 'trigger', name: 'Weekly Schedule', config: { cron: '0 0 * * 1' } },
            { id: 'crawl_1', type: 'action', action: 'run_audit', name: 'Execute Deep Crawl', config: { max_pages: 50, max_depth: 3 } },
            { id: 'score_1', type: 'action', action: 'calculate_score', name: 'Compute 11-Category Score', config: {} },
            { id: 'ai_1', type: 'action', action: 'run_ai_analysis', name: 'Generate AI Insights & Roadmap', config: {} },
            { id: 'report_1', type: 'action', action: 'generate_report', name: 'Compile Executive Report', config: { format: 'html' } }
          ]),
          status: 'active',
          created_at: new Date().toISOString()
        },
        {
          id: 'wf_competitor_gap',
          name: 'Continuous Competitor Benchmark & Gap Matrix',
          description: 'Triggers competitor crawl comparison when main audit completes, highlighting backlink and content gaps.',
          trigger_type: 'event_audit_complete',
          trigger_config: JSON.stringify({ event: 'audit_completed' }),
          nodes: JSON.stringify([
            { id: 'trigger_2', type: 'trigger', name: 'Audit Completed Event', config: { event: 'audit_completed' } },
            { id: 'comp_1', type: 'action', action: 'run_competitor_crawl', name: 'Benchmark Competitor URLs', config: { max_pages: 15 } },
            { id: 'matrix_1', type: 'action', action: 'generate_competitor_matrix', name: 'Synthesize Delta Matrix', config: {} }
          ]),
          status: 'active',
          created_at: new Date().toISOString()
        },
        {
          id: 'wf_critical_alert',
          name: 'Critical SEO Blocker & Webhook Dispatcher',
          description: 'Detects critical site outages (5xx server errors, robots.txt blocking all bots, missing sitemap) and dispatches webhook alerts.',
          trigger_type: 'event_score_drop',
          trigger_config: JSON.stringify({ threshold: 60, min_critical_issues: 1 }),
          nodes: JSON.stringify([
            { id: 'trigger_3', type: 'trigger', name: 'Critical Issue Threshold', config: { min_critical: 1 } },
            { id: 'detect_1', type: 'action', action: 'detect_critical_issues', name: 'Filter Critical Blockers', config: {} },
            { id: 'webhook_1', type: 'action', action: 'dispatch_webhook', name: 'Send Alert Notification', config: { webhook_url: '' } }
          ]),
          status: 'active',
          created_at: new Date().toISOString()
        }
      ];

      for (const w of defaultWfs) {
        db.prepare(`INSERT OR IGNORE INTO automation_workflows 
          (id, name, description, trigger_type, trigger_config, nodes, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
          w.id, w.name, w.description, w.trigger_type, w.trigger_config, w.nodes, w.status, w.created_at
        );
      }
    }
  } catch (e) {
    console.warn('Automation workflows seeding warning:', e.message);
  }

  // Seed / Configure Dedicated Administrator Account (PUJA)
  seedDedicatedAdmin(db);

  console.log('✅ Database engine ready');
  return db;
}

/**
 * Configure dedicated Administrator account.
 *
 * Credentials are read from environment variables ONLY:
 *   ADMIN_EMAIL      (required)
 *   ADMIN_USERNAME   (required)
 *   ADMIN_PASSWORD   (required)
 *   ADMIN_PHONE      (optional)
 *
 * If env vars are not set, a warning is emitted and setup is skipped.
 * NEVER hardcode credentials in source code.
 */
function seedDedicatedAdmin(db) {
  try {
    const adminEmail    = process.env.ADMIN_EMAIL    || null;
    const adminUsername = process.env.ADMIN_USERNAME || null;
    const adminPassword = process.env.ADMIN_PASSWORD || null;
    const adminPhone    = process.env.ADMIN_PHONE    || null;

    if (!adminEmail || !adminUsername || !adminPassword) {
      // Only warn in non-production; in dev this is expected to be set in .env
      if (process.env.NODE_ENV !== 'test') {
        console.warn(
          '⚠️  Admin account not seeded: ADMIN_EMAIL, ADMIN_USERNAME, and ADMIN_PASSWORD ' +
          'environment variables must all be set. See .env.example for reference.'
        );
      }
      return;
    }

    const normalizedEmail    = adminEmail.toLowerCase();
    const normalizedUsername = adminUsername.toLowerCase();

    // Check by email or username
    let existing = db.prepare(
      'SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?'
    ).get(normalizedEmail, normalizedUsername);

    const salt         = existing?.salt || crypto.randomBytes(16).toString('hex');
    const passwordHash = crypto.pbkdf2Sync(adminPassword, salt, 100000, 64, 'sha512').toString('hex');
    const now          = new Date().toISOString();

    if (existing) {
      db.prepare(`UPDATE users SET
        username = ?,
        phone = ?,
        email = ?,
        password_hash = ?,
        salt = ?,
        role = 'admin',
        audit_limit = 999999,
        audit_status = 'available',
        account_status = 'active'
        WHERE id = ?`).run(
        adminUsername,
        adminPhone,
        adminEmail,
        passwordHash,
        salt,
        existing.id
      );
      console.log('✅ Administrator account updated (' + adminUsername + ' / ' + adminEmail + ')');
    } else {
      const id = crypto.randomUUID();
      db.prepare(`INSERT INTO users (id, username, phone, email, password_hash, salt, full_name, role,
        audit_limit, audit_used, audit_status, account_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'admin', 999999, 0, 'available', 'active', ?)`).run(
        id,
        adminUsername,
        adminPhone,
        adminEmail,
        passwordHash,
        salt,
        adminUsername + ' Administrator',
        now
      );
      console.log('✅ Administrator account created (' + adminUsername + ' / ' + adminEmail + ')');
    }
  } catch (err) {
    console.warn('Admin account setup warning:', err.message);
  }
}

module.exports = { getDB, initDatabase, getDbEngineLabel };
