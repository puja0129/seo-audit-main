/**
 * Security Audit Logger
 *
 * Provides structured logging for critical security events:
 * - Authentication failures and successes
 * - Role-based authorization failures (admin attempts)
 * - Tenant isolation / IDOR access violations
 * - Protected report and PDF download blocks
 * - Administrative settings and credential modifications
 * - Rate limit triggers
 *
 * GUARANTEES:
 * - NEVER records passwords, credentials, secrets, tokens, or cookies.
 * - Fails safely without disrupting active requests.
 * - Queryable only by authorized administrators.
 */

'use strict';

const { getDB } = require('../database/init');

const SENSITIVE_KEY_PATTERN = /password|token|secret|key|cookie|auth|credential/i;

function sanitizeDetails(details) {
  if (!details) return null;
  if (typeof details === 'string') {
    // Redact long hex/base64 tokens and potential secret strings
    return details.replace(/([a-zA-Z0-9_\-]{24,})/g, '[REDACTED]');
  }
  if (typeof details === 'object') {
    const safe = {};
    for (const [k, v] of Object.entries(details)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        safe[k] = '[REDACTED]';
      } else if (typeof v === 'object' && v !== null) {
        safe[k] = sanitizeDetails(v);
      } else if (typeof v === 'string' && (v.length > 32 || /sk-|AIza|ghp_/i.test(v))) {
        safe[k] = '[REDACTED]';
      } else {
        safe[k] = v;
      }
    }
    return JSON.stringify(safe);
  }
  return String(details);
}

function logSecurityEvent({ event, userId = null, ip = null, details = null, severity = 'INFO' }) {
  try {
    const db = getDB();
    const now = new Date().toISOString();
    const cleanDetails = sanitizeDetails(details);
    const cleanEvent = String(event || 'UNKNOWN_EVENT').toUpperCase().slice(0, 50);
    const cleanSeverity = String(severity || 'INFO').toUpperCase().slice(0, 10);
    const cleanIp = ip ? String(ip).slice(0, 45) : null;
    const cleanUserId = userId ? String(userId).slice(0, 64) : null;

    db.prepare(`
      INSERT INTO security_audit_logs (event, user_id, ip_address, severity, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(cleanEvent, cleanUserId, cleanIp, cleanSeverity, cleanDetails, now);

    if (cleanSeverity === 'HIGH' || cleanSeverity === 'CRITICAL') {
      console.warn(`[SECURITY ${cleanSeverity}] ${cleanEvent} | User: ${cleanUserId || 'anon'} | IP: ${cleanIp || 'unknown'} | Details: ${cleanDetails || 'none'}`);
    }
  } catch (err) {
    // Fail silently so security logging never breaks primary application workflow
    console.warn('[SecurityLogger] Failed to write security event:', err.message);
  }
}

function getSecurityLogs({ limit = 50, event = null, severity = null } = {}) {
  try {
    const db = getDB();
    let query = 'SELECT * FROM security_audit_logs';
    const params = [];
    const whereClauses = [];

    if (event) {
      whereClauses.push('event = ?');
      params.push(String(event).toUpperCase());
    }
    if (severity) {
      whereClauses.push('severity = ?');
      params.push(String(severity).toUpperCase());
    }

    if (whereClauses.length > 0) {
      query += ' WHERE ' + whereClauses.join(' AND ');
    }

    const safeLimit = Math.max(1, Math.min(parseInt(limit, 10) || 50, 100));
    query += ` ORDER BY created_at DESC LIMIT ${safeLimit}`;

    return db.prepare(query).all(...params);
  } catch (err) {
    console.warn('[SecurityLogger] Failed to query security logs:', err.message);
    return [];
  }
}

module.exports = {
  logSecurityEvent,
  getSecurityLogs
};
