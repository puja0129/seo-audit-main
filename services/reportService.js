/**
 * Premium SEO Audit Report Generation Service
 *
 * PDF: 14-section enterprise report — cover, executive summary, score dashboard,
 *      technical SEO, on-page SEO, performance, content, security, full issues list,
 *      page-by-page audit table (paginated), AI recommendations, priority actions,
 *      final SEO health summary.
 *
 * Excel: unchanged multi-tab workbook.
 *
 * Design: Blue/Cyan SaaS palette matching the dashboard.
 * Data:   100% real audit data — no hardcoded values.
 */

const PDFDocument = require('pdfkit');
const ExcelJS    = require('exceljs');
const fs         = require('fs');
const path       = require('path');
const { getDB }  = require('../database/init');

const isVercel = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const STORAGE_REPORTS = isVercel
  ? path.join('/tmp', 'storage', 'reports')
  : path.join(__dirname, '..', 'storage', 'reports');

function ensureDir() {
  if (!fs.existsSync(STORAGE_REPORTS)) fs.mkdirSync(STORAGE_REPORTS, { recursive: true });
}

// ─── Design System ────────────────────────────────────────────────────────────

const C = {
  navy:      '#0F172A',
  navyMid:   '#1E3A5F',
  blue:      '#0EA5E9',
  sky:       '#38BDF8',
  lightBlue: '#E0F2FE',
  veryLight: '#F0F9FF',
  white:     '#FFFFFF',
  green:     '#10B981',
  amber:     '#F59E0B',
  red:       '#EF4444',
  critRed:   '#DC2626',
  orange:    '#F97316',
  gray:      '#64748B',
  grayLight: '#94A3B8',
  border:    '#DCEAF5',
  textDark:  '#0F172A',
  textMid:   '#334155',
};

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 44;
const CONT_W = PAGE_W - MARGIN * 2;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function scoreColor(score) {
  const s = Math.round(Number(score) || 0);
  if (s >= 90) return C.green;
  if (s >= 70) return C.blue;
  if (s >= 50) return C.amber;
  return C.red;
}

function severityColor(sev) {
  switch ((sev || '').toLowerCase()) {
    case 'critical': return C.critRed;
    case 'high':     return C.orange;
    case 'medium':   return C.amber;
    case 'low':      return C.blue;
    default:         return C.gray;
  }
}

function safeNum(v, fallback) {
  if (fallback === undefined) fallback = 0;
  const n = Number(v);
  return isNaN(n) ? fallback : n;
}

function safeStr(v, fallback) {
  if (fallback === undefined) fallback = 'N/A';
  return (v === null || v === undefined || v === '') ? fallback : String(v);
}

function fmtDate(d) {
  if (!d) return 'N/A';
  try { return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }); }
  catch (e) { return 'N/A'; }
}

function trunc(str, len) {
  if (len === undefined) len = 60;
  if (!str) return '';
  const s = String(str);
  return s.length > len ? s.substring(0, len) + '...' : s;
}

function gradeFor(score) {
  if (score >= 90) return 'A+';
  if (score >= 80) return 'A';
  if (score >= 70) return 'B';
  if (score >= 60) return 'C';
  if (score >= 50) return 'D';
  return 'F';
}

// ─── Drawing Primitives ───────────────────────────────────────────────────────

function progressBar(doc, x, y, w, h, pct, fill, bg) {
  if (!bg) bg = '#E2EAF2';
  doc.roundedRect(x, y, w, h, h / 2).fill(bg);
  const fw = Math.max(0, Math.min(1, pct / 100)) * w;
  if (fw > 2) doc.roundedRect(x, y, fw, h, h / 2).fill(fill);
}

function sectionBanner(doc, title, sub, icon) {
  if (!sub) sub = '';
  if (!icon) icon = '-';
  const y = doc.y;
  doc.rect(MARGIN, y, CONT_W, 30).fill(C.navyMid);
  doc.rect(MARGIN, y, 4, 30).fill(C.sky);
  doc.fillColor(C.white).fontSize(12).font('Helvetica-Bold')
     .text('  ' + icon + '  ' + title, MARGIN + 8, y + 9, { width: CONT_W - 16, lineBreak: false });
  doc.y = y + 36;
  if (sub) {
    doc.fillColor(C.gray).fontSize(8).font('Helvetica').text(sub, MARGIN, doc.y, { width: CONT_W, lineBreak: false });
    doc.moveDown(0.5);
  }
}

function pageHeader(doc, domain, label) {
  doc.rect(0, 0, PAGE_W, 30).fill(C.veryLight);
  doc.rect(0, 30, PAGE_W, 1).fill(C.border);
  doc.rect(MARGIN, 7, 16, 16).fill(C.blue);
  doc.fillColor(C.white).fontSize(6.5).font('Helvetica-Bold')
     .text('SEO', MARGIN + 1, 13, { width: 16, align: 'center', lineBreak: false });
  doc.fillColor(C.navy).fontSize(8.5).font('Helvetica-Bold').text('SEO Audit AI', MARGIN + 20, 11, { lineBreak: false });
  doc.fillColor(C.gray).fontSize(7.5).font('Helvetica')
     .text(safeStr(domain, ''), PAGE_W / 2 - 100, 11, { width: 200, align: 'center', lineBreak: false });
  if (label) {
    doc.fillColor(C.grayLight).fontSize(7).font('Helvetica')
       .text(label, PAGE_W - MARGIN - 90, 12, { width: 90, align: 'right', lineBreak: false });
  }
}

function pageFooter(doc, num, total, date) {
  const y = PAGE_H - 26;
  doc.rect(0, y - 1, PAGE_W, 1).fill(C.border);
  doc.rect(0, y - 1, PAGE_W, 28).fill(C.veryLight);
  doc.fillColor(C.gray).fontSize(7).font('Helvetica')
     .text('SEO Audit AI  |  AI Intelligence Layer', MARGIN, y + 6, { lineBreak: false });
  doc.fillColor(C.gray).fontSize(7).font('Helvetica')
     .text('Page ' + num + ' of ' + total, PAGE_W / 2 - 40, y + 6, { width: 80, align: 'center', lineBreak: false });
  doc.fillColor(C.gray).fontSize(7).font('Helvetica')
     .text('Audit: ' + date, PAGE_W - MARGIN - 100, y + 6, { width: 100, align: 'right', lineBreak: false });
}


// ─── PDF Generator ────────────────────────────────────────────────────────────

async function generatePDFReport(auditId) {
  ensureDir();
  const db    = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) throw new Error('Audit ' + auditId + ' not found');

  const pages    = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ? ORDER BY id ASC').all(auditId);
  const issues   = db.prepare(
    "SELECT * FROM seo_issues WHERE audit_id = ? ORDER BY CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END"
  ).all(auditId);
  const insights = db.prepare('SELECT * FROM ai_insights WHERE audit_id = ?').all(auditId);

  let sitemap = null, robots = null;
  try { sitemap = db.prepare('SELECT * FROM sitemap_results WHERE audit_id = ?').get(auditId); } catch (e) {}
  try { robots  = db.prepare('SELECT * FROM robots_results WHERE audit_id = ?').get(auditId);  } catch (e) {}

  const critI      = issues.filter(function(i) { return i.severity === 'critical'; });
  const highI      = issues.filter(function(i) { return i.severity === 'high'; });
  const medI       = issues.filter(function(i) { return i.severity === 'medium'; });
  const lowI       = issues.filter(function(i) { return i.severity === 'low'; });
  const indexable  = pages.filter(function(p)  { return p.is_indexable; });
  const withTitle  = pages.filter(function(p)  { return p.page_title && p.page_title.trim(); });
  const withMeta   = pages.filter(function(p)  { return p.meta_description && p.meta_description.trim(); });
  const withH1     = pages.filter(function(p)  { return p.h1 && p.h1.trim(); });
  const ok2xx      = pages.filter(function(p)  { return p.http_status >= 200 && p.http_status < 300; });
  const err404     = pages.filter(function(p)  { return p.http_status === 404; });
  const err5xx     = pages.filter(function(p)  { return p.http_status >= 500; });
  const redir3xx   = pages.filter(function(p)  { return p.http_status >= 300 && p.http_status < 400; });
  const thinPages  = pages.filter(function(p)  { return safeNum(p.word_count) > 0 && safeNum(p.word_count) < 300; });
  const noContent  = pages.filter(function(p)  { return safeNum(p.word_count) === 0; });

  const overallScore  = safeNum(audit.overall_score);
  const domain        = safeStr(audit.domain, safeStr(audit.url, 'Unknown'));
  const auditDate     = fmtDate(audit.created_at || audit.started_at);
  const totalPages    = pages.length;
  const isHttps       = String(audit.url || '').startsWith('https');

  let avgResp = 0, avgWords = 0, totalImgNoAlt = 0;
  if (totalPages > 0) {
    avgResp  = pages.reduce(function(s, p) { return s + safeNum(p.response_time); }, 0) / totalPages;
    avgWords = pages.reduce(function(s, p) { return s + safeNum(p.word_count); }, 0) / totalPages;
  }
  totalImgNoAlt = pages.reduce(function(s, p) { return s + safeNum(p.images_without_alt); }, 0);

  const execInsight = insights.find(function(i) { return i.insight_type === 'executive_summary'; });

  const filename = 'SEO-Audit-Report-' + domain.replace(/[^a-z0-9.-]/gi, '-') + '-' + auditId.slice(0, 8) + '-' + new Date().toISOString().slice(0, 10) + '.pdf';
  const filePath = path.join(STORAGE_REPORTS, filename);

  return new Promise(function(resolve, reject) {
    const doc = new PDFDocument({
      margin: 0,
      size: 'A4',
      bufferPages: true,
      info: {
        Title:    'SEO Audit Report - ' + domain,
        Author:   'SEO Audit AI',
        Subject:  'SEO Audit Report',
        Keywords: 'SEO, Audit, AI, Report',
      },
    });
    const ws = fs.createWriteStream(filePath);
    doc.pipe(ws);

    let pageNum = 0;

    // =====================================================================
    // PAGE 1 — COVER
    // =====================================================================
    pageNum++;
    doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.navy);
    doc.rect(0, 0, PAGE_W, 5).fill(C.sky);
    doc.rect(0, 0, 6, PAGE_H).fill(C.blue);

    [200, 150, 100].forEach(function(r) {
      doc.circle(PAGE_W - 30, 210, r).lineWidth(1).strokeColor('#1E3A5F').stroke();
    });

    doc.roundedRect(52, 52, 44, 44, 8).fill(C.blue);
    doc.fillColor(C.white).fontSize(9.5).font('Helvetica-Bold').text('SEO', 52, 59, { width: 44, align: 'center' });
    doc.fillColor(C.sky).fontSize(7).font('Helvetica').text('AUDIT AI', 52, 73, { width: 44, align: 'center' });
    doc.fillColor(C.white).fontSize(12).font('Helvetica-Bold').text('SEO Audit AI', 104, 59);
    doc.fillColor(C.grayLight).fontSize(8.5).font('Helvetica').text('AI-Powered SEO Intelligence Platform', 104, 76);
    doc.rect(52, 110, CONT_W, 1).fill('#1E3A5F');

    doc.roundedRect(52, 128, 148, 22, 11).fill(C.blue);
    doc.fillColor(C.white).fontSize(8).font('Helvetica-Bold')
       .text('COMPLETE SEO AUDIT REPORT', 52, 135, { width: 148, align: 'center' });

    doc.fillColor(C.white).fontSize(26).font('Helvetica-Bold').text('SEO Audit Report', 52, 164);
    doc.fillColor(C.grayLight).fontSize(10).font('Helvetica').text(trunc(safeStr(audit.url, domain), 70), 52, 196);

    var statusBgColor = audit.status === 'completed' ? C.green : audit.status === 'failed' ? C.critRed : C.amber;
    doc.roundedRect(52, 218, 90, 18, 9).fill(statusBgColor);
    doc.fillColor(C.white).fontSize(8).font('Helvetica-Bold')
       .text((audit.status || 'Unknown').toUpperCase(), 52, 224, { width: 90, align: 'center' });

    var isScoreUnavailable = (audit.overall_score === null || audit.score_status === 'unavailable');
    var coverScoreText = isScoreUnavailable ? '--' : String(overallScore);
    var coverScoreSubText = isScoreUnavailable ? 'N/A' : '/100';
    var coverScoreColor = isScoreUnavailable ? C.gray : scoreColor(overallScore);

    var scx = 455, scy = 205, scr = 60;
    doc.circle(scx, scy, scr).lineWidth(10).strokeColor('#1E3A5F').stroke();
    doc.fillColor(coverScoreColor).fontSize(36).font('Helvetica-Bold')
       .text(coverScoreText, scx - 32, scy - 24, { width: 64, align: 'center' });
    doc.fillColor(C.grayLight).fontSize(10).font('Helvetica').text(coverScoreSubText, scx - 20, scy + 14, { width: 40, align: 'center' });
    doc.fillColor(C.sky).fontSize(7.5).font('Helvetica-Bold').text(isScoreUnavailable ? 'SCORE N/A' : 'SEO SCORE', scx - 32, scy + 30, { width: 64, align: 'center' });

    var coverStats = [
      { label: 'Audit Date',       value: auditDate.slice(0, 18) },
      { label: 'Pages Discovered', value: safeStr(audit.pages_discovered, '0') },
      { label: 'Pages Analyzed',   value: safeStr(audit.pages_analyzed || totalPages) },
      { label: 'Total Issues',     value: String(issues.length) },
      { label: 'Critical Issues',  value: String(critI.length) },
      { label: 'High Issues',      value: String(highI.length) },
    ];
    var csW = (CONT_W - 20) / 3;
    coverStats.forEach(function(cs, i) {
      var col = i % 3, row = Math.floor(i / 3);
      var cx2 = MARGIN + col * (csW + 10);
      var cy2 = 248 + row * 68;
      doc.roundedRect(cx2, cy2, csW, 60, 6).fill('#0D2035');
      doc.rect(cx2, cy2, 3, 60).fill(C.sky);
      var vc = (cs.label.indexOf('Critical') >= 0 && parseInt(cs.value) > 0) ? C.critRed
        : (cs.label.indexOf('High') >= 0 && parseInt(cs.value) > 0) ? C.orange : C.sky;
      doc.fillColor(vc).fontSize(20).font('Helvetica-Bold').text(cs.value, cx2 + 10, cy2 + 8, { width: csW - 16 });
      doc.fillColor(C.grayLight).fontSize(8).font('Helvetica').text(cs.label, cx2 + 10, cy2 + 36, { width: csW - 16 });
    });

    var coverScores = [
      { label: 'Technical SEO', score: audit.technical_score != null ? safeNum(audit.technical_score) : null },
      { label: 'On-Page SEO',   score: audit.onpage_score != null ? safeNum(audit.onpage_score) : null },
      { label: 'Content',       score: audit.content_score != null ? safeNum(audit.content_score) : null },
      { label: 'Indexability',  score: audit.indexability_score != null ? safeNum(audit.indexability_score) : null },
      { label: 'Links',         score: audit.links_score != null ? safeNum(audit.links_score) : null },
      { label: 'Images',        score: audit.images_score != null ? safeNum(audit.images_score) : null },
    ];
    var bStart = 400;
    doc.fillColor(C.grayLight).fontSize(8).font('Helvetica-Bold').text('SCORE BREAKDOWN', MARGIN, bStart - 14);
    doc.rect(MARGIN, bStart - 6, CONT_W, 0.5).fill('#1E3A5F');
    coverScores.forEach(function(cs, i) {
      var by = bStart + i * 26;
      doc.fillColor(C.grayLight).fontSize(8.5).font('Helvetica').text(cs.label, MARGIN, by + 1, { width: 100 });
      var csColor = cs.score != null ? scoreColor(cs.score) : C.gray;
      var csText = cs.score != null ? String(cs.score) : '--';
      progressBar(doc, MARGIN + 108, by, CONT_W - 160, 12, cs.score != null ? cs.score : 0, csColor, '#0D2035');
      doc.fillColor(csColor).fontSize(8.5).font('Helvetica-Bold')
         .text(csText, MARGIN + 108 + CONT_W - 160 + 6, by);
    });

    doc.rect(0, PAGE_H - 36, PAGE_W, 36).fill('#0D2035');
    doc.rect(0, PAGE_H - 36, PAGE_W, 1).fill('#1E3A5F');
    doc.fillColor(C.grayLight).fontSize(7.5).font('Helvetica')
       .text('Generated by SEO Audit AI  |  ' + auditDate + '  |  Confidential', MARGIN, PAGE_H - 20, { align: 'center', width: CONT_W });

    // =====================================================================
    // PAGE 2 — EXECUTIVE SUMMARY
    // =====================================================================
    doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
    pageHeader(doc, domain, 'Executive Summary');
    doc.y = 42;
    doc.fillColor(C.navy).fontSize(17).font('Helvetica-Bold').text('Executive Summary', MARGIN, doc.y);
    doc.moveDown(0.2);
    doc.rect(MARGIN, doc.y, CONT_W, 2).fill(C.sky);
    doc.moveDown(0.5);

    var esbY = doc.y;
    doc.roundedRect(MARGIN, esbY, CONT_W, 68, 8).fill(C.veryLight);
    doc.rect(MARGIN, esbY, 4, 68).fill(coverScoreColor);
    doc.fillColor(coverScoreColor).fontSize(44).font('Helvetica-Bold')
       .text(coverScoreText, MARGIN + 14, esbY + 6, { width: 72 });
    doc.fillColor(C.gray).fontSize(13).font('Helvetica').text(coverScoreSubText, MARGIN + 14, esbY + 50);
    var healthLabel = isScoreUnavailable
      ? 'SCORE UNAVAILABLE'
      : (overallScore >= 90 ? 'EXCELLENT' : overallScore >= 70 ? 'GOOD' : overallScore >= 50 ? 'NEEDS IMPROVEMENT' : 'POOR');
    doc.fillColor(C.navy).fontSize(13).font('Helvetica-Bold')
       .text('Overall Health: ' + healthLabel, MARGIN + 92, esbY + 12, { width: CONT_W - 108 });
    doc.fillColor(C.gray).fontSize(8.5).font('Helvetica')
       .text(safeStr(audit.url) + '  |  ' + totalPages + ' pages  |  ' + issues.length + ' issues  |  ' + critI.length + ' critical',
         MARGIN + 92, esbY + 32, { width: CONT_W - 108 });
    doc.fillColor(C.gray).fontSize(8.5).font('Helvetica')
       .text('Audit Date: ' + auditDate + '  |  Status: ' + (audit.status || 'N/A').toUpperCase(),
         MARGIN + 92, esbY + 50, { width: CONT_W - 108 });
    doc.y = esbY + 78;

    var isScoreUnavailable = (audit.overall_score === null || audit.score_status === 'unavailable');
    var execText = (execInsight && (execInsight.summary || execInsight.content)) ||
      (isScoreUnavailable
        ? ('SEO score unavailable — insufficient crawl data. 0 usable HTML pages could be crawled and analyzed because the target server restricted crawler access (HTTP 403/429/bot protection) or disallowed crawling via robots.txt. Review the diagnostic issues below.')
        : ('The SEO audit analyzed ' + totalPages + ' pages and identified ' + issues.length + ' total issues (' +
           critI.length + ' critical, ' + highI.length + ' high, ' + medI.length + ' medium, ' + lowI.length + ' low). ' +
           'Overall SEO health score is ' + overallScore + '/100. ' +
           (overallScore >= 70 ? 'The website shows solid SEO fundamentals with targeted improvements available.'
             : 'Significant improvements are needed to increase search engine visibility.')));

    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('AI Analysis', MARGIN, doc.y);
    doc.moveDown(0.3);
    doc.fillColor(C.textMid).fontSize(9.5).font('Helvetica').text(trunc(execText, 700), MARGIN, doc.y, { width: CONT_W, lineGap: 3 });
    doc.moveDown(0.8);

    var kpiList = [
      { label: 'Overall Score', score: audit.overall_score != null ? safeNum(audit.overall_score) : null },
      { label: 'Technical SEO', score: audit.technical_score != null ? safeNum(audit.technical_score) : null },
      { label: 'On-Page SEO',   score: audit.onpage_score != null ? safeNum(audit.onpage_score) : null },
      { label: 'Content',       score: audit.content_score != null ? safeNum(audit.content_score) : null },
      { label: 'Indexability',  score: audit.indexability_score != null ? safeNum(audit.indexability_score) : null },
      { label: 'Links',         score: audit.links_score != null ? safeNum(audit.links_score) : null },
      { label: 'Images',        score: audit.images_score != null ? safeNum(audit.images_score) : null },
      { label: 'Schema',        score: audit.schema_score != null ? safeNum(audit.schema_score) : null },
    ];
    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('Score Cards', MARGIN, doc.y);
    doc.moveDown(0.35);
    var kW = (CONT_W - 21) / 4, kH = 58, kY0 = doc.y;
    kpiList.forEach(function(k, i) {
      var kx = MARGIN + (i % 4) * (kW + 7);
      var ky = kY0 + Math.floor(i / 4) * (kH + 6);
      var sc = k.score != null ? scoreColor(k.score) : C.gray;
      var scoreText = k.score != null ? String(k.score) : '--';
      doc.roundedRect(kx, ky, kW, kH, 6).fill(C.white);
      doc.rect(kx, ky, kW, 3).fill(sc);
      doc.fillColor(sc).fontSize(19).font('Helvetica-Bold').text(scoreText, kx + 7, ky + 8, { width: kW - 30 });
      doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text(k.score != null ? '/100' : 'N/A', kx + kW - 28, ky + 13, { width: 24 });
      doc.fillColor(C.textMid).fontSize(8).font('Helvetica').text(k.label, kx + 7, ky + 36, { width: kW - 14 });
      progressBar(doc, kx + 7, ky + kH - 10, kW - 14, 5, k.score != null ? k.score : 0, sc);
    });
    doc.y = kY0 + 2 * (kH + 6) + 8;

    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('Issues Breakdown', MARGIN, doc.y);
    doc.moveDown(0.35);
    var issTiles = [
      { label: 'Critical', count: critI.length, color: C.critRed },
      { label: 'High',     count: highI.length, color: C.orange },
      { label: 'Medium',   count: medI.length,  color: C.amber },
      { label: 'Low',      count: lowI.length,  color: C.blue },
    ];
    var itW = (CONT_W - 21) / 4, itH = 52, itY = doc.y;
    issTiles.forEach(function(it, i) {
      var ix = MARGIN + i * (itW + 7);
      doc.roundedRect(ix, itY, itW, itH, 6).fill(C.white);
      doc.rect(ix, itY, itW, 3).fill(it.color);
      doc.fillColor(it.color).fontSize(22).font('Helvetica-Bold').text(String(it.count), ix + 8, itY + 8, { width: itW - 16 });
      doc.fillColor(C.textMid).fontSize(9).font('Helvetica').text(it.label, ix + 8, itY + 36, { width: itW - 16 });
    });
    doc.y = itY + itH + 14;
    // page footer handled in finalize loop

    // =====================================================================
    // PAGE 3 — SCORE DASHBOARD
    // =====================================================================
    doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
    pageHeader(doc, domain, 'Score Dashboard');
    doc.y = 42;
    doc.fillColor(C.navy).fontSize(17).font('Helvetica-Bold').text('SEO Score Dashboard', MARGIN, doc.y);
    doc.moveDown(0.2);
    doc.rect(MARGIN, doc.y, CONT_W, 2).fill(C.blue);
    doc.moveDown(0.6);

    var detailScores = [
      { label: 'Technical SEO',   score: safeNum(audit.technical_score),   weight: '20%', desc: 'Crawl, index, redirects, SSL, speed' },
      { label: 'On-Page SEO',     score: safeNum(audit.onpage_score),       weight: '20%', desc: 'Titles, meta, H1, canonicals, schema' },
      { label: 'Content Quality', score: safeNum(audit.content_score),      weight: '15%', desc: 'Word count, quality, duplicates' },
      { label: 'Indexability',    score: safeNum(audit.indexability_score), weight: '15%', desc: 'Robots, noindex, canonical' },
      { label: 'Internal Links',  score: safeNum(audit.links_score),        weight: '10%', desc: 'Link equity, anchor text' },
      { label: 'Performance',     score: safeNum(audit.performance_score),  weight: '10%', desc: 'Response time, Core Web Vitals' },
      { label: 'Schema Markup',   score: safeNum(audit.schema_score),       weight: '5%',  desc: 'Structured data coverage' },
      { label: 'Image SEO',       score: safeNum(audit.images_score),       weight: '5%',  desc: 'Alt text, lazy loading, format' },
    ];
    doc.roundedRect(MARGIN, doc.y, CONT_W, detailScores.length * 36 + 16, 8).fill(C.white);
    doc.y += 8;
    detailScores.forEach(function(s, i) {
      var sy = doc.y;
      var sc = scoreColor(s.score);
      doc.fillColor(C.navy).fontSize(9.5).font('Helvetica-Bold').text(s.label, MARGIN + 8, sy, { width: 122 });
      doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text(s.desc, MARGIN + 8, sy + 13, { width: 122 });
      doc.roundedRect(MARGIN + 136, sy + 2, 26, 13, 4).fill(C.lightBlue);
      doc.fillColor(C.blue).fontSize(7).font('Helvetica-Bold').text(s.weight, MARGIN + 136, sy + 5, { width: 26, align: 'center' });
      var barWd = CONT_W - 230;
      progressBar(doc, MARGIN + 168, sy + 4, barWd, 14, s.score, sc);
      doc.fillColor(sc).fontSize(9.5).font('Helvetica-Bold').text(String(s.score), MARGIN + 168 + barWd + 5, sy + 4, { width: 28 });
      var grade = gradeFor(s.score);
      doc.roundedRect(MARGIN + CONT_W - 22, sy + 2, 20, 20, 4).fill(sc);
      doc.fillColor(C.white).fontSize(8).font('Helvetica-Bold').text(grade, MARGIN + CONT_W - 22, sy + 7, { width: 20, align: 'center' });
      if (i < detailScores.length - 1) {
        doc.rect(MARGIN + 8, sy + 32, CONT_W - 16, 0.4).fill(C.border);
      }
      doc.y = sy + 36;
    });
    doc.y += 8;

    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('Issues by Severity', MARGIN, doc.y);
    doc.moveDown(0.35);
    var maxIss = Math.max(critI.length, highI.length, medI.length, lowI.length, 1);
    [
      { label: 'Critical', count: critI.length, color: C.critRed },
      { label: 'High',     count: highI.length, color: C.orange },
      { label: 'Medium',   count: medI.length,  color: C.amber },
      { label: 'Low',      count: lowI.length,  color: C.blue },
    ].forEach(function(sb) {
      var sy = doc.y;
      doc.fillColor(C.textMid).fontSize(9).font('Helvetica').text(sb.label, MARGIN, sy + 2, { width: 58 });
      var barW2 = CONT_W - 130;
      var bw = (sb.count / maxIss) * barW2;
      doc.roundedRect(MARGIN + 64, sy, barW2, 18, 4).fill('#F0F4F8');
      if (sb.count > 0) {
        doc.roundedRect(MARGIN + 64, sy, bw, 18, 4).fill(sb.color);
        doc.fillColor(C.white).fontSize(8.5).font('Helvetica-Bold')
           .text(String(sb.count), MARGIN + 64 + bw - 22, sy + 5, { width: 20, align: 'center' });
      }
      doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica')
         .text(sb.count + ' issue' + (sb.count !== 1 ? 's' : ''), MARGIN + 64 + barW2 + 8, sy + 3, { width: 60 });
      doc.y = sy + 26;
    });

    doc.moveDown(0.4);
    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('Issues by Category', MARGIN, doc.y);
    doc.moveDown(0.3);
    var catCounts = {};
    issues.forEach(function(i) { catCounts[i.category] = (catCounts[i.category] || 0) + 1; });
    var catVals = Object.values(catCounts);
    var maxCat = catVals.length > 0 ? Math.max.apply(null, catVals) : 1;
    var catBarW = CONT_W - 130;
    Object.entries(catCounts).slice(0, 8).forEach(function(entry) {
      var cat = entry[0], count = entry[1];
      var sy = doc.y;
      doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica')
         .text(cat.charAt(0).toUpperCase() + cat.slice(1), MARGIN, sy + 2, { width: 78 });
      doc.roundedRect(MARGIN + 84, sy, catBarW, 16, 4).fill('#F0F4F8');
      var bw2 = (count / maxCat) * catBarW;
      if (bw2 > 0) doc.roundedRect(MARGIN + 84, sy, bw2, 16, 4).fill(C.blue);
      doc.fillColor(C.textMid).fontSize(8).font('Helvetica').text(String(count), MARGIN + 84 + catBarW + 6, sy + 2, { width: 30 });
      doc.y = sy + 22;
    });
    if (Object.keys(catCounts).length === 0) {
      doc.fillColor(C.green).fontSize(9).font('Helvetica').text('No issues detected.', MARGIN, doc.y);
      doc.moveDown(0.5);
    }
    // page footer handled in finalize loop

    // =====================================================================
    // PAGE 4 — TECHNICAL SEO
    // =====================================================================
    doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
    pageHeader(doc, domain, 'Technical SEO');
    doc.y = 42;
    sectionBanner(doc, 'Technical SEO Analysis', 'Crawlability, indexability, redirects, SSL, HTTP status codes', '*');

    var techTiles = [
      { label: 'Pages Discovered', value: safeStr(audit.pages_discovered, '0'), color: C.blue },
      { label: 'Pages Analyzed',   value: safeStr(audit.pages_analyzed || totalPages), color: C.green },
      { label: 'Indexable',        value: String(indexable.length), color: indexable.length > 0 ? C.green : C.critRed },
      { label: '200 OK',           value: String(ok2xx.length),  color: C.green },
      { label: '404 Errors',       value: String(err404.length), color: err404.length > 0 ? C.critRed : C.green },
      { label: '5xx Errors',       value: String(err5xx.length), color: err5xx.length > 0 ? C.critRed : C.green },
      { label: '3xx Redirects',    value: String(redir3xx.length), color: C.amber },
      { label: 'HTTPS',            value: isHttps ? 'YES' : 'NO', color: isHttps ? C.green : C.critRed },
    ];
    var ttW = (CONT_W - 21) / 4, ttH = 48, ttY = doc.y;
    techTiles.forEach(function(t, i) {
      var tx = MARGIN + (i % 4) * (ttW + 7);
      var ty = ttY + Math.floor(i / 4) * (ttH + 7);
      doc.roundedRect(tx, ty, ttW, ttH, 6).fill(C.white);
      doc.rect(tx, ty, ttW, 3).fill(t.color);
      doc.fillColor(t.color).fontSize(18).font('Helvetica-Bold').text(t.value, tx + 8, ty + 7, { width: ttW - 16 });
      doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text(t.label, tx + 8, ty + 32, { width: ttW - 16 });
    });
    doc.y = ttY + 2 * (ttH + 7) + 10;

    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('HTTP Status Distribution', MARGIN, doc.y);
    doc.moveDown(0.3);
    var statusGroupsData = [
      { label: '2xx OK', count: ok2xx.length, color: C.green },
      { label: '3xx Redirect', count: redir3xx.length, color: C.amber },
      { label: '4xx Error', count: err404.length, color: C.critRed },
      { label: '5xx Server Error', count: err5xx.length, color: C.critRed },
    ];
    var maxSt = Math.max.apply(null, statusGroupsData.map(function(s) { return s.count; }).concat([1]));
    var stBarW = CONT_W - 140;
    statusGroupsData.forEach(function(sd) {
      var sy = doc.y;
      doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica').text(sd.label, MARGIN, sy + 1, { width: 86 });
      doc.roundedRect(MARGIN + 92, sy, stBarW, 14, 4).fill('#F0F4F8');
      if (sd.count > 0) doc.roundedRect(MARGIN + 92, sy, (sd.count / maxSt) * stBarW, 14, 4).fill(sd.color);
      doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica')
         .text(sd.count + ' (' + (totalPages > 0 ? ((sd.count / totalPages) * 100).toFixed(1) : 0) + '%)',
           MARGIN + 92 + stBarW + 6, sy, { width: 66 });
      doc.y = sy + 21;
    });
    doc.moveDown(0.4);

    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('robots.txt', MARGIN, doc.y);
    doc.moveDown(0.3);
    if (robots) {
      var rc = robots.found ? C.green : C.critRed;
      var ry = doc.y;
      doc.roundedRect(MARGIN, ry, CONT_W, 38, 6).fill(C.white);
      doc.rect(MARGIN, ry, 3, 38).fill(rc);
      doc.fillColor(rc).fontSize(9.5).font('Helvetica-Bold').text(robots.found ? 'Found' : 'Not Found', MARGIN + 10, ry + 5);
      if (robots.found) {
        doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica')
           .text('Sitemap directive: ' + safeStr(robots.sitemap_directive) + '  |  Disallow rules: ' + safeStr(robots.disallow_count, '0'),
             MARGIN + 10, ry + 22, { width: CONT_W - 20 });
      }
      doc.y = ry + 46;
    } else {
      doc.fillColor(C.gray).fontSize(8.5).font('Helvetica').text('robots.txt data not available.', MARGIN, doc.y);
      doc.moveDown(0.6);
    }

    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('XML Sitemap', MARGIN, doc.y);
    doc.moveDown(0.3);
    if (sitemap) {
      var smc = sitemap.found ? C.green : C.amber;
      var smy = doc.y;
      doc.roundedRect(MARGIN, smy, CONT_W, 38, 6).fill(C.white);
      doc.rect(MARGIN, smy, 3, 38).fill(smc);
      doc.fillColor(smc).fontSize(9.5).font('Helvetica-Bold').text(sitemap.found ? 'Found' : 'Not Found', MARGIN + 10, smy + 5);
      if (sitemap.found) {
        doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica')
           .text('URL: ' + trunc(safeStr(sitemap.url), 60) + '  |  URLs: ' + safeStr(sitemap.url_count, 'N/A'),
             MARGIN + 10, smy + 22, { width: CONT_W - 20 });
      }
      doc.y = smy + 46;
    } else {
      doc.fillColor(C.gray).fontSize(8.5).font('Helvetica').text('Sitemap data not available.', MARGIN, doc.y);
      doc.moveDown(0.6);
    }

    var techIssues = issues.filter(function(i) {
      return ['technical', 'indexability', 'redirect', 'security'].indexOf(i.category) >= 0;
    });
    if (techIssues.length > 0) {
      doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold')
         .text('Technical Issues (' + techIssues.length + ')', MARGIN, doc.y);
      doc.moveDown(0.3);
      techIssues.slice(0, 6).forEach(function(iss) {
        if (doc.y > PAGE_H - 90) { doc.addPage({ margin: 0, size: 'A4' }); pageNum++; pageHeader(doc, domain, 'Technical SEO (cont.)'); doc.y = 42; }
        var sc4 = severityColor(iss.severity);
        var iy = doc.y;
        doc.roundedRect(MARGIN, iy, CONT_W, 48, 4).fill(C.white);
        doc.rect(MARGIN, iy, 3, 48).fill(sc4);
        doc.roundedRect(MARGIN + 8, iy + 5, 48, 13, 4).fill(sc4);
        doc.fillColor(C.white).fontSize(7).font('Helvetica-Bold')
           .text((iss.severity || '').toUpperCase(), MARGIN + 8, iy + 8, { width: 48, align: 'center' });
        doc.fillColor(C.navy).fontSize(9.5).font('Helvetica-Bold')
           .text(trunc(iss.title, 72), MARGIN + 62, iy + 5, { width: CONT_W - 74 });
        doc.fillColor(C.gray).fontSize(8.5).font('Helvetica')
           .text(trunc(iss.recommendation || iss.description || '', 110), MARGIN + 62, iy + 21, { width: CONT_W - 74 });
        doc.y = iy + 56;
      });
    }
    // page footer handled in finalize loop

    // =====================================================================
    // PAGE 5 — ON-PAGE SEO
    // =====================================================================
    doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
    pageHeader(doc, domain, 'On-Page SEO');
    doc.y = 42;
    sectionBanner(doc, 'On-Page SEO Analysis', 'Title tags, meta descriptions, H1, canonical, and coverage statistics', '#');

    var covItems = [
      { label: 'Title Tags',        present: withTitle.length, total: totalPages },
      { label: 'Meta Descriptions', present: withMeta.length,  total: totalPages },
      { label: 'H1 Headings',       present: withH1.length,    total: totalPages },
      { label: 'Indexable Pages',   present: indexable.length, total: totalPages },
    ];
    var cvW = (CONT_W - 21) / 4, cvH = 68, cvY = doc.y;
    covItems.forEach(function(ci, i) {
      var pct = totalPages > 0 ? (ci.present / ci.total) * 100 : 0;
      var sc5 = pct >= 90 ? C.green : pct >= 70 ? C.blue : pct >= 50 ? C.amber : C.critRed;
      var cvx = MARGIN + i * (cvW + 7);
      doc.roundedRect(cvx, cvY, cvW, cvH, 6).fill(C.white);
      doc.rect(cvx, cvY, cvW, 3).fill(sc5);
      doc.fillColor(sc5).fontSize(19).font('Helvetica-Bold').text(pct.toFixed(0) + '%', cvx + 8, cvY + 8, { width: cvW - 16 });
      doc.fillColor(C.textMid).fontSize(8).font('Helvetica').text(ci.label, cvx + 8, cvY + 34, { width: cvW - 16 });
      doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text(ci.present + ' / ' + ci.total, cvx + 8, cvY + 48, { width: cvW - 16 });
      progressBar(doc, cvx + 8, cvY + cvH - 10, cvW - 16, 5, pct, sc5);
    });
    doc.y = cvY + cvH + 12;

    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('Metadata Coverage Bars', MARGIN, doc.y);
    doc.moveDown(0.35);
    covItems.forEach(function(ci) {
      var pct = totalPages > 0 ? (ci.present / ci.total) * 100 : 0;
      var sc6 = pct >= 90 ? C.green : pct >= 70 ? C.blue : pct >= 50 ? C.amber : C.critRed;
      var sy = doc.y;
      var barW3 = CONT_W - 200;
      doc.fillColor(C.textMid).fontSize(9).font('Helvetica').text(ci.label, MARGIN, sy + 2, { width: 130 });
      doc.roundedRect(MARGIN + 136, sy, barW3, 16, 4).fill('#F0F4F8');
      if (pct > 0) doc.roundedRect(MARGIN + 136, sy, barW3 * pct / 100, 16, 4).fill(sc6);
      doc.fillColor(sc6).fontSize(9).font('Helvetica-Bold')
         .text(pct.toFixed(0) + '% (' + ci.present + '/' + ci.total + ')', MARGIN + 136 + barW3 + 6, sy + 2, { width: 70 });
      doc.y = sy + 23;
    });
    doc.moveDown(0.5);

    var imgY = doc.y;
    doc.roundedRect(MARGIN, imgY, CONT_W, 36, 6).fill(C.white);
    doc.rect(MARGIN, imgY, 3, 36).fill(totalImgNoAlt > 0 ? C.amber : C.green);
    doc.fillColor(totalImgNoAlt > 0 ? C.amber : C.green).fontSize(18).font('Helvetica-Bold')
       .text(String(totalImgNoAlt), MARGIN + 10, imgY + 6, { width: 60 });
    doc.fillColor(C.textMid).fontSize(9).font('Helvetica')
       .text('Images without ALT text. Add descriptive alt attributes for better image SEO.',
         MARGIN + 70, imgY + 12, { width: CONT_W - 80 });
    doc.y = imgY + 44;

    var onpageIssues = issues.filter(function(i) {
      return ['onpage', 'metadata', 'content', 'headings'].indexOf(i.category) >= 0;
    });
    if (onpageIssues.length > 0) {
      doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold')
         .text('On-Page Issues (' + onpageIssues.length + ')', MARGIN, doc.y);
      doc.moveDown(0.3);
      onpageIssues.slice(0, 7).forEach(function(iss) {
        if (doc.y > PAGE_H - 85) { doc.addPage({ margin: 0, size: 'A4' }); pageNum++; pageHeader(doc, domain, 'On-Page SEO (cont.)'); doc.y = 42; }
        var sc7 = severityColor(iss.severity);
        var iy = doc.y;
        doc.roundedRect(MARGIN, iy, CONT_W, 44, 4).fill(C.white);
        doc.rect(MARGIN, iy, 3, 44).fill(sc7);
        doc.roundedRect(MARGIN + 8, iy + 5, 48, 13, 4).fill(sc7);
        doc.fillColor(C.white).fontSize(7).font('Helvetica-Bold')
           .text((iss.severity || '').toUpperCase(), MARGIN + 8, iy + 8, { width: 48, align: 'center' });
        doc.fillColor(C.navy).fontSize(9.5).font('Helvetica-Bold')
           .text(trunc(iss.title, 72), MARGIN + 62, iy + 5, { width: CONT_W - 74 });
        doc.fillColor(C.gray).fontSize(8.5).font('Helvetica')
           .text(trunc(iss.recommendation || iss.description || '', 110), MARGIN + 62, iy + 20, { width: CONT_W - 74 });
        doc.y = iy + 52;
      });
    }
    // page footer handled in finalize loop

    // =====================================================================
    // PAGE 6 — PERFORMANCE, CONTENT & SECURITY
    // =====================================================================
    doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
    pageHeader(doc, domain, 'Performance & Security');
    doc.y = 42;

    sectionBanner(doc, 'Performance Analysis', 'Response times, page speeds, and file size distribution', '!');
    var perfTiles = [
      { label: 'Avg Response Time', value: avgResp.toFixed(2) + 's', color: avgResp < 1 ? C.green : avgResp < 3 ? C.amber : C.critRed },
      { label: 'Avg Word Count',    value: avgWords.toFixed(0),       color: avgWords >= 300 ? C.green : C.amber },
      { label: 'Images w/o ALT',    value: String(totalImgNoAlt),     color: totalImgNoAlt === 0 ? C.green : C.amber },
      { label: 'HTTPS Secure',      value: isHttps ? 'Yes' : 'No',   color: isHttps ? C.green : C.critRed },
    ];
    var ptW = (CONT_W - 21) / 4, ptH = 50, ptY = doc.y;
    perfTiles.forEach(function(pt, i) {
      var ptx = MARGIN + i * (ptW + 7);
      doc.roundedRect(ptx, ptY, ptW, ptH, 6).fill(C.white);
      doc.rect(ptx, ptY, ptW, 3).fill(pt.color);
      doc.fillColor(pt.color).fontSize(18).font('Helvetica-Bold').text(pt.value, ptx + 8, ptY + 8, { width: ptW - 16 });
      doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text(pt.label, ptx + 8, ptY + 34, { width: ptW - 16 });
    });
    doc.y = ptY + ptH + 10;

    if (totalPages > 0) {
      doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('Page Speed Distribution', MARGIN, doc.y);
      doc.moveDown(0.3);
      var fastP  = pages.filter(function(p) { return safeNum(p.response_time) < 1; }).length;
      var avgP2  = pages.filter(function(p) { var r = safeNum(p.response_time); return r >= 1 && r < 3; }).length;
      var slowP  = pages.filter(function(p) { return safeNum(p.response_time) >= 3; }).length;
      var unkP   = Math.max(0, totalPages - fastP - avgP2 - slowP);
      var maxSpd = Math.max(fastP, avgP2, slowP, unkP, 1);
      var spdBW  = CONT_W - 140;
      [
        { label: 'Fast  (< 1s)',  count: fastP,  color: C.green },
        { label: 'Avg   (1-3s)', count: avgP2,  color: C.amber },
        { label: 'Slow  (> 3s)', count: slowP,  color: C.critRed },
        { label: 'Unknown',       count: unkP,   color: C.gray },
      ].forEach(function(sd) {
        var sy = doc.y;
        doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica').text(sd.label, MARGIN, sy + 2, { width: 80 });
        doc.roundedRect(MARGIN + 86, sy, spdBW, 16, 4).fill('#F0F4F8');
        if (sd.count > 0) doc.roundedRect(MARGIN + 86, sy, (sd.count / maxSpd) * spdBW, 16, 4).fill(sd.color);
        doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica').text(sd.count + ' pages', MARGIN + 86 + spdBW + 8, sy + 2, { width: 55 });
        doc.y = sy + 24;
      });
    }

    sectionBanner(doc, 'Content Quality', 'Word count distribution, thin content, and missing content', '~');
    var ctTiles = [
      { label: 'Thin Content', value: String(thinPages.length), color: thinPages.length > 0 ? C.amber : C.green },
      { label: 'No Content',   value: String(noContent.length), color: noContent.length > 0 ? C.critRed : C.green },
      { label: 'Avg Words',    value: avgWords.toFixed(0),      color: avgWords >= 500 ? C.green : avgWords >= 300 ? C.amber : C.critRed },
      { label: 'Total Issues', value: String(issues.length),    color: issues.length > 0 ? C.amber : C.green },
    ];
    var ctW = (CONT_W - 21) / 4, ctH = 50, ctY = doc.y;
    ctTiles.forEach(function(ct, i) {
      var ctx = MARGIN + i * (ctW + 7);
      doc.roundedRect(ctx, ctY, ctW, ctH, 6).fill(C.white);
      doc.rect(ctx, ctY, ctW, 3).fill(ct.color);
      doc.fillColor(ct.color).fontSize(18).font('Helvetica-Bold').text(ct.value, ctx + 8, ctY + 8, { width: ctW - 16 });
      doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text(ct.label, ctx + 8, ctY + 33, { width: ctW - 16 });
    });
    doc.y = ctY + ctH + 10;

    sectionBanner(doc, 'Security Overview', 'HTTPS, SSL certificate, and security-related signals', '@');
    var mixedContent = issues.some(function(i) { return (i.title || '').toLowerCase().indexOf('mixed content') >= 0; });
    var secItems = [
      { label: 'HTTPS Protocol',       status: isHttps ? 'Enabled' : 'Not Enabled', ok: isHttps },
      { label: 'SSL Certificate',      status: isHttps ? 'Present' : 'Missing',      ok: isHttps },
      { label: 'Mixed Content',        status: mixedContent ? 'Detected' : 'None',   ok: !mixedContent },
      { label: 'HTTP-to-HTTPS Redirect',status: redir3xx.length > 0 ? 'Active' : 'N/A', ok: isHttps },
    ];
    var siW = (CONT_W - 21) / 4, siH = 46, siY = doc.y;
    secItems.forEach(function(si, i) {
      var sc8 = si.ok ? C.green : C.critRed;
      var six = MARGIN + i * (siW + 7);
      doc.roundedRect(six, siY, siW, siH, 6).fill(C.white);
      doc.rect(six, siY, siW, 3).fill(sc8);
      doc.fillColor(sc8).fontSize(11).font('Helvetica-Bold').text(si.ok ? 'OK' : 'FAIL', six + 8, siY + 8, { width: 30 });
      doc.fillColor(C.navy).fontSize(8.5).font('Helvetica-Bold').text(si.status, six + 8, siY + 22, { width: siW - 16 });
      doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text(si.label, six + 8, siY + 34, { width: siW - 16 });
    });
    doc.y = siY + siH + 8;
    // page footer handled in finalize loop

    // =====================================================================
    // PAGE 7+ — COMPLETE ISSUES LIST
    // =====================================================================
    if (issues.length > 0) {
      doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
      pageHeader(doc, domain, 'Issues Report');
      doc.y = 42;
      sectionBanner(doc, 'Complete Issues Report (' + issues.length + ' total)', 'All SEO issues sorted by severity and category', '!');

      var sevGroups = [
        { label: 'Critical Issues', list: critI, color: C.critRed },
        { label: 'High Issues',     list: highI, color: C.orange },
        { label: 'Medium Issues',   list: medI,  color: C.amber },
        { label: 'Low Issues',      list: lowI,  color: C.blue },
      ];

      sevGroups.forEach(function(grp) {
        if (grp.list.length === 0) return;
        if (doc.y > PAGE_H - 110) { doc.addPage({ margin: 0, size: 'A4' }); pageNum++; pageHeader(doc, domain, 'Issues (cont.)'); doc.y = 42; }
        var ghY = doc.y;
        doc.roundedRect(MARGIN, ghY, CONT_W, 24, 4).fill(grp.color);
        doc.fillColor(C.white).fontSize(10.5).font('Helvetica-Bold')
           .text(grp.label + ' (' + grp.list.length + ')', MARGIN + 10, ghY + 7, { width: CONT_W - 20 });
        doc.y = ghY + 30;

        grp.list.forEach(function(iss) {
          if (doc.y > PAGE_H - 95) { doc.addPage({ margin: 0, size: 'A4' }); pageNum++; pageHeader(doc, domain, 'Issues (cont.)'); doc.y = 42; }
          var iy = doc.y;
          doc.roundedRect(MARGIN, iy, CONT_W, 52, 4).fill(C.white);
          doc.rect(MARGIN, iy, 3, 52).fill(grp.color);
          doc.roundedRect(MARGIN + 8, iy + 5, 48, 12, 4).fill(grp.color);
          doc.fillColor(C.white).fontSize(6.5).font('Helvetica-Bold')
             .text((iss.severity || '').toUpperCase(), MARGIN + 8, iy + 8, { width: 48, align: 'center' });
          doc.roundedRect(MARGIN + 62, iy + 5, 58, 12, 4).fill(C.lightBlue);
          doc.fillColor(C.blue).fontSize(6.5).font('Helvetica-Bold')
             .text((iss.category || 'general').toUpperCase(), MARGIN + 62, iy + 8, { width: 58, align: 'center' });
          doc.fillColor(C.navy).fontSize(9.5).font('Helvetica-Bold')
             .text(trunc(iss.title || 'Untitled', 72), MARGIN + 8, iy + 22, { width: CONT_W - 20 });
          doc.fillColor(C.green).fontSize(7.5).font('Helvetica-Bold').text('FIX: ', MARGIN + 8, iy + 37, { continued: true });
          doc.fillColor(C.gray).fontSize(7.5).font('Helvetica')
             .text(trunc(iss.recommendation || iss.description || 'Review and resolve this issue.', 120), { width: CONT_W - 24 });
          doc.y = iy + 60;
        });
        doc.moveDown(0.2);
      });
      // page footer handled in finalize loop
    }

    // =====================================================================
    // PAGE N+ — PAGE-BY-PAGE AUDIT TABLE
    // =====================================================================
    if (totalPages > 0) {
      doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
      pageHeader(doc, domain, 'Page Audit');
      doc.y = 42;
      sectionBanner(doc, 'Page-by-Page Audit (' + totalPages + ' pages)', 'Complete crawled page inventory with per-page SEO signals', '=');

      var tableCols = [
        { h: 'URL',       w: 162, align: 'left' },
        { h: 'HTTP',      w: 32,  align: 'center' },
        { h: 'Score',     w: 32,  align: 'center' },
        { h: 'Index',     w: 36,  align: 'center' },
        { h: 'Title Tag', w: 118, align: 'left' },
        { h: 'Words',     w: 34,  align: 'center' },
        { h: 'Issues',    w: 30,  align: 'center' },
      ];
      var colXs = [], cxAcc = MARGIN;
      tableCols.forEach(function(c) { colXs.push(cxAcc); cxAcc += c.w + 3; });

      function drawTblHeader() {
        var hY = doc.y;
        doc.rect(MARGIN, hY, CONT_W, 17).fill(C.navyMid);
        tableCols.forEach(function(c, i) {
          doc.fillColor(C.white).fontSize(7).font('Helvetica-Bold')
             .text(c.h, colXs[i], hY + 5, { width: c.w, align: c.align });
        });
        doc.y = hY + 19;
      }
      drawTblHeader();

      pages.forEach(function(pg, idx) {
        if (doc.y > PAGE_H - 55) {
          // page footer handled in finalize loop
          doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
          pageHeader(doc, domain, 'Page Audit (cont.)');
          doc.y = 42;
          drawTblHeader();
        }
        var ry = doc.y;
        doc.rect(MARGIN, ry, CONT_W, 17).fill(idx % 2 === 0 ? C.white : '#F8FAFF');
        var sc_http  = (pg.http_status >= 200 && pg.http_status < 300) ? C.green : pg.http_status >= 400 ? C.critRed : C.amber;
        var sc_score = scoreColor(safeNum(pg.page_score));
        var isConfirmedIdx = (pg.is_indexable === 1 || pg.is_indexable === true);
        var isConfirmedNonIdx = (pg.is_indexable === 0 || pg.is_indexable === false);
        var sc_idx   = isConfirmedIdx ? C.green : (isConfirmedNonIdx ? C.critRed : C.amber);
        var idxText  = isConfirmedIdx ? 'Yes' : (isConfirmedNonIdx ? 'No' : 'Unknown');
        var issCount = issues.filter(function(i) { return i.page_id === pg.id; }).length;
        var sc_iss   = issCount > 5 ? C.critRed : issCount > 0 ? C.amber : C.green;
        var urlDisp  = (pg.url || '').replace(/^https?:\/\//, '').replace(/^www\./, '');
        doc.fillColor(C.navy).fontSize(6.5).font('Helvetica').text(trunc(urlDisp, 28), colXs[0], ry + 5, { width: tableCols[0].w });
        doc.fillColor(sc_http).fontSize(6.5).font('Helvetica-Bold').text(safeStr(pg.http_status, '-'), colXs[1], ry + 5, { width: tableCols[1].w, align: 'center' });
        doc.fillColor(sc_score).fontSize(6.5).font('Helvetica-Bold').text(pg.page_score != null ? String(pg.page_score) : '-', colXs[2], ry + 5, { width: tableCols[2].w, align: 'center' });
        doc.fillColor(sc_idx).fontSize(6.5).font('Helvetica-Bold').text(idxText, colXs[3], ry + 5, { width: tableCols[3].w, align: 'center' });
        doc.fillColor(C.textMid).fontSize(6.5).font('Helvetica').text(trunc(pg.page_title || '-', 22), colXs[4], ry + 5, { width: tableCols[4].w });
        doc.fillColor(C.textMid).fontSize(6.5).font('Helvetica').text(pg.word_count != null ? String(pg.word_count) : '-', colXs[5], ry + 5, { width: tableCols[5].w, align: 'center' });
        doc.fillColor(sc_iss).fontSize(6.5).font('Helvetica-Bold').text(String(issCount), colXs[6], ry + 5, { width: tableCols[6].w, align: 'center' });
        doc.rect(MARGIN, ry + 17, CONT_W, 0.4).fill(C.border);
        doc.y = ry + 18;
      });
      // page footer handled in finalize loop
    }

    // =====================================================================
    // PAGE N — AI RECOMMENDATIONS
    // =====================================================================
    if (insights.length > 0) {
      doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
      pageHeader(doc, domain, 'AI Recommendations');
      doc.y = 42;
      sectionBanner(doc, 'AI SEO Recommendations', 'Intelligent recommendations generated from actual audit findings', 'AI');

      var typeLabels = {
        executive_summary: 'Executive Summary',
        quick_wins:        'Quick Win Opportunities',
        priority_matrix:   'Priority Action Matrix',
        issue_explanation: 'Issue Analysis',
        developer_tasks:   'Developer Action Items',
        roadmap:           'Strategic SEO Roadmap (30/60/90 Day)',
        local_seo:         'Local SEO Analysis',
      };
      var shown = 0;
      insights.forEach(function(ins) {
        if (shown >= 7) return;
        var text = ins.summary || ins.content || '';
        if (!text || text.length < 15) return;
        if (doc.y > PAGE_H - 100) {
          // page footer handled in finalize loop
          doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
          pageHeader(doc, domain, 'AI Recommendations (cont.)');
          doc.y = 42;
        }
        var iy = doc.y;
        doc.roundedRect(MARGIN, iy, CONT_W, 15, 0).fill(C.veryLight);
        doc.rect(MARGIN, iy, 4, 15).fill(C.blue);
        doc.fillColor(C.navy).fontSize(9.5).font('Helvetica-Bold')
           .text(typeLabels[ins.insight_type] || ins.insight_type, MARGIN + 8, iy + 4, { width: CONT_W - 14 });
        doc.y = iy + 18;
        doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica')
           .text(trunc(text, 600), MARGIN + 4, doc.y, { width: CONT_W - 8, lineGap: 2 });
        doc.moveDown(0.7);
        shown++;
      });
      if (shown === 0) {
        doc.fillColor(C.gray).fontSize(9).font('Helvetica')
           .text('Run AI Analysis from the dashboard to generate intelligent, data-driven recommendations.', MARGIN, doc.y, { width: CONT_W });
      }
      // page footer handled in finalize loop
    }

    // =====================================================================
    // PAGE N — TOP 10 PRIORITY ACTIONS
    // =====================================================================
    doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
    pageHeader(doc, domain, 'Priority Actions');
    doc.y = 42;
    sectionBanner(doc, 'Top Priority SEO Actions', 'Highest-impact actions sorted by severity - fix these first', '>');

    var topActions = issues.slice(0, 10);
    if (topActions.length === 0) {
      doc.fillColor(C.green).fontSize(14).font('Helvetica-Bold').text('No Critical Issues Found!', MARGIN, doc.y);
      doc.moveDown(0.5);
      doc.fillColor(C.gray).fontSize(10).font('Helvetica')
         .text('No significant SEO issues were detected. Focus on content growth and link building.', MARGIN, doc.y, { width: CONT_W });
    } else {
      topActions.forEach(function(a, i) {
        if (doc.y > PAGE_H - 90) {
          // page footer handled in finalize loop
          doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
          pageHeader(doc, domain, 'Priority Actions (cont.)');
          doc.y = 42;
        }
        var sc9 = severityColor(a.severity);
        var ay = doc.y;
        doc.roundedRect(MARGIN, ay, CONT_W, 56, 6).fill(C.white);
        doc.rect(MARGIN, ay, 4, 56).fill(sc9);
        doc.roundedRect(MARGIN + 10, ay + 9, 26, 26, 4).fill(sc9);
        var numStr = String(i + 1);
        if (numStr.length < 2) numStr = '0' + numStr;
        doc.fillColor(C.white).fontSize(13).font('Helvetica-Bold').text(numStr, MARGIN + 10, ay + 15, { width: 26, align: 'center' });
        doc.roundedRect(MARGIN + 42, ay + 10, 50, 12, 4).fill(sc9);
        doc.fillColor(C.white).fontSize(7).font('Helvetica-Bold')
           .text((a.severity || '').toUpperCase(), MARGIN + 42, ay + 13, { width: 50, align: 'center' });
        doc.roundedRect(MARGIN + 98, ay + 10, 58, 12, 4).fill(C.lightBlue);
        doc.fillColor(C.blue).fontSize(6.5).font('Helvetica-Bold')
           .text((a.category || 'General').toUpperCase(), MARGIN + 98, ay + 13, { width: 58, align: 'center' });
        doc.fillColor(C.navy).fontSize(9.5).font('Helvetica-Bold')
           .text(trunc(a.title || '', 68), MARGIN + 42, ay + 27, { width: CONT_W - 56 });
        doc.fillColor(C.gray).fontSize(8).font('Helvetica')
           .text(trunc(a.recommendation || a.description || 'Review and resolve this issue.', 105), MARGIN + 42, ay + 42, { width: CONT_W - 56 });
        doc.y = ay + 64;
      });
    }
    // page footer handled in finalize loop

    // =====================================================================
    // ADVANCED SEO INTELLIGENCE & PERFORMANCE (CWV)
    // =====================================================================
    doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
    pageHeader(doc, domain, 'Advanced Intelligence');
    doc.y = 42;
    doc.fillColor(C.navy).fontSize(18).font('Helvetica-Bold').text('Advanced SEO Intelligence & Core Web Vitals', MARGIN, doc.y);
    doc.moveDown(0.2);
    doc.rect(MARGIN, doc.y, CONT_W, 2).fill(C.sky);
    doc.moveDown(0.5);

    // Retrieve supplementary data
    var perfData = null;
    try { perfData = db.prepare('SELECT * FROM performance_results WHERE audit_id = ? LIMIT 1').get(auditId); } catch (e) {}
    var kwData = [];
    try { kwData = db.prepare('SELECT * FROM audit_keywords WHERE audit_id = ? LIMIT 6').all(auditId); } catch (e) {}
    var serpData = [];
    try { serpData = db.prepare('SELECT * FROM serp_results WHERE audit_id = ? LIMIT 3').all(auditId); } catch (e) {}
    var blData = null;
    try { blData = db.prepare('SELECT * FROM backlinks WHERE audit_id = ? LIMIT 1').get(auditId); } catch (e) {}
    var extLinks = [];
    try { extLinks = db.prepare("SELECT * FROM page_links WHERE audit_id = ? AND link_type = 'external' LIMIT 200").all(auditId); } catch (e) {}
    var nearDupIssues = issues.filter(function(i) { return (i.issue_code || '').includes('NEAR_DUPLICATE'); });
    var exactDupIssues = issues.filter(function(i) { return (i.issue_code || '').includes('DUPLICATE_CONTENT_EXACT'); });

    // Intent counts
    var intentCounts = { informational: 0, commercial: 0, transactional: 0, navigational: 0, unclassified: 0 };
    pages.forEach(function(p) {
      var it = (p.intent || p.page_type || '').toLowerCase();
      if (it.includes('info') || it.includes('blog') || it.includes('article')) intentCounts.informational++;
      else if (it.includes('trans') || it.includes('product') || it.includes('cart')) intentCounts.transactional++;
      else if (it.includes('comm') || it.includes('pricing') || it.includes('service')) intentCounts.commercial++;
      else if (it.includes('nav') || it.includes('home') || it.includes('contact')) intentCounts.navigational++;
      else intentCounts.unclassified++;
    });

    var cardY = doc.y;
    var colW = (CONT_W - 12) / 2;

    // Card 1: Core Web Vitals & Performance
    doc.roundedRect(MARGIN, cardY, colW, 140, 6).fill(C.veryLight);
    doc.rect(MARGIN, cardY, colW, 3).fill(C.blue);
    doc.fillColor(C.navy).fontSize(11).font('Helvetica-Bold').text('Core Web Vitals & Speed', MARGIN + 10, cardY + 10);
    doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text(perfData ? 'Source: Google PageSpeed API' : 'Source: Crawl TTFB measurement', MARGIN + 10, cardY + 24);

    var lcpText = perfData && perfData.lcp ? perfData.lcp + ' ms' : 'Estimated via TTFB';
    var clsText = perfData && perfData.cls ? String(perfData.cls) : 'Estimated';
    var fcpText = perfData && perfData.fcp ? perfData.fcp + ' ms' : 'Estimated';
    var ttfbText = perfData && perfData.ttfb ? perfData.ttfb + ' ms' : (Math.round(avgResp) + ' ms (crawl)');

    var metricsList = [
      { label: 'TTFB (Time to First Byte)', val: ttfbText },
      { label: 'LCP (Largest Contentful Paint)', val: lcpText },
      { label: 'CLS (Cumulative Layout Shift)', val: clsText },
      { label: 'FCP (First Contentful Paint)', val: fcpText },
      { label: 'PageSpeed Provider Status', val: perfData ? 'Active / Analyzed' : 'Provider not configured' }
    ];
    metricsList.forEach(function(m, idx) {
      doc.fillColor(C.textMid).fontSize(8).font('Helvetica').text(m.label + ':', MARGIN + 10, cardY + 40 + idx * 18);
      doc.fillColor(C.navy).fontSize(8).font('Helvetica-Bold').text(m.val, MARGIN + colW - 120, cardY + 40 + idx * 18, { width: 110, align: 'right' });
    });

    // Card 2: Search Intent Distribution
    doc.roundedRect(MARGIN + colW + 12, cardY, colW, 140, 6).fill(C.veryLight);
    doc.rect(MARGIN + colW + 12, cardY, colW, 3).fill(C.sky);
    doc.fillColor(C.navy).fontSize(11).font('Helvetica-Bold').text('Search Intent Breakdown', MARGIN + colW + 22, cardY + 10);
    doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text('Automated heuristic & page-type classification', MARGIN + colW + 22, cardY + 24);

    var intentsList = [
      { label: 'Informational (Blogs, Guides)', val: intentCounts.informational + ' pages' },
      { label: 'Transactional (Store, Products)', val: intentCounts.transactional + ' pages' },
      { label: 'Commercial (Services, Pricing)', val: intentCounts.commercial + ' pages' },
      { label: 'Navigational (Home, About)', val: intentCounts.navigational + ' pages' },
      { label: 'Intent Mismatches Detected', val: (issues.filter(function(i){ return (i.issue_code||'').includes('INTENT'); }).length) + ' issues' }
    ];
    intentsList.forEach(function(it, idx) {
      doc.fillColor(C.textMid).fontSize(8).font('Helvetica').text(it.label + ':', MARGIN + colW + 22, cardY + 40 + idx * 18);
      doc.fillColor(C.navy).fontSize(8).font('Helvetica-Bold').text(it.val, MARGIN + CONT_W - 90, cardY + 40 + idx * 18, { width: 80, align: 'right' });
    });

    // Card 3 & 4 row
    var cardY2 = cardY + 150;

    // Card 3: Keywords & SERP
    doc.roundedRect(MARGIN, cardY2, colW, 140, 6).fill(C.veryLight);
    doc.rect(MARGIN, cardY2, colW, 3).fill(C.amber);
    doc.fillColor(C.navy).fontSize(11).font('Helvetica-Bold').text('Keyword Targets & SERP', MARGIN + 10, cardY2 + 10);
    doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text('Tracked keywords & SERP feature coverage', MARGIN + 10, cardY2 + 24);

    if (kwData.length > 0) {
      kwData.slice(0, 4).forEach(function(k, idx) {
        doc.fillColor(C.navy).fontSize(8).font('Helvetica-Bold').text(trunc(k.keyword, 26), MARGIN + 10, cardY2 + 42 + idx * 22);
        doc.fillColor(C.textMid).fontSize(7.5).font('Helvetica').text('Intent: ' + (k.search_intent || 'mixed') + ' | ' + (k.volume ? 'Vol: ' + k.volume : 'Vol: Estimate'), MARGIN + 10, cardY2 + 53 + idx * 22);
      });
    } else {
      var rawKws = audit.target_keywords ? audit.target_keywords.split(/[,;\n]+/).map(function(s){return s.trim();}).filter(Boolean) : [];
      if (rawKws.length > 0) {
        rawKws.slice(0, 4).forEach(function(rk, idx) {
          doc.fillColor(C.navy).fontSize(8).font('Helvetica-Bold').text(trunc(rk, 35), MARGIN + 10, cardY2 + 42 + idx * 22);
          doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text('Target keyword from audit configuration', MARGIN + 10, cardY2 + 53 + idx * 22);
        });
      } else {
        doc.fillColor(C.gray).fontSize(8.5).font('Helvetica').text('No keywords researched yet.\nRun Keyword Research via Content menu.', MARGIN + 10, cardY2 + 50);
      }
    }

    // Card 4: Backlinks & External Links
    doc.roundedRect(MARGIN + colW + 12, cardY2, colW, 140, 6).fill(C.veryLight);
    doc.rect(MARGIN + colW + 12, cardY2, colW, 3).fill(C.green);
    doc.fillColor(C.navy).fontSize(11).font('Helvetica-Bold').text('Backlinks & External Links', MARGIN + colW + 22, cardY2 + 10);
    doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text('Authority and external citation signals', MARGIN + colW + 22, cardY2 + 24);

    var blStatusText = blData ? (blData.total_backlinks || 0) + ' total (' + (blData.referring_domains || 0) + ' domains)' : 'Provider not configured';
    var extBroken = issues.filter(function(i){ return (i.issue_code||'').includes('BROKEN_EXTERNAL'); }).length;

    var linkSummary = [
      { label: 'Backlink Authority Data', val: blStatusText },
      { label: 'External Outbound Links', val: extLinks.length + ' discovered' },
      { label: 'Broken External Links', val: extBroken + ' detected' },
      { label: 'Near-Duplicate Content Pairs', val: nearDupIssues.length + ' flagged' },
      { label: 'Exact Duplicate Pages', val: exactDupIssues.length + ' detected' }
    ];
    linkSummary.forEach(function(ls, idx) {
      doc.fillColor(C.textMid).fontSize(8).font('Helvetica').text(ls.label + ':', MARGIN + colW + 22, cardY2 + 40 + idx * 18);
      doc.fillColor(C.navy).fontSize(8).font('Helvetica-Bold').text(ls.val, MARGIN + CONT_W - 100, cardY2 + 40 + idx * 18, { width: 90, align: 'right' });
    });

    // Content Refresh / Human Review Note Box
    var noteY = cardY2 + 150;
    doc.roundedRect(MARGIN, noteY, CONT_W, 50, 6).fill(C.white);
    doc.rect(MARGIN, noteY, 4, 50).fill(C.blue);
    doc.fillColor(C.navy).fontSize(9.5).font('Helvetica-Bold').text('Continuous Optimization & Quality Assurance', MARGIN + 12, noteY + 8);
    doc.fillColor(C.textMid).fontSize(8).font('Helvetica').text(
      'All AI-generated content recommendations, title updates, and content briefs are produced as drafts and flagged for human editorial verification before publishing. No external metrics are fabricated without active provider credentials.',
      MARGIN + 12, noteY + 22, { width: CONT_W - 24 }
    );

    // =====================================================================
    // FINAL PAGE — SEO HEALTH SUMMARY
    // =====================================================================
    doc.addPage({ margin: 0, size: 'A4' }); pageNum++;
    pageHeader(doc, domain, 'Final Summary');
    doc.y = 42;
    doc.fillColor(C.navy).fontSize(18).font('Helvetica-Bold').text('Final SEO Health Summary', MARGIN, doc.y);
    doc.moveDown(0.2);
    doc.rect(MARGIN, doc.y, CONT_W, 2).fill(C.sky);
    doc.moveDown(0.5);

    var fby = doc.y;
    doc.roundedRect(MARGIN, fby, CONT_W, 74, 10).fill(C.veryLight);
    doc.rect(MARGIN, fby, CONT_W, 3).fill(scoreColor(overallScore));
    doc.fillColor(scoreColor(overallScore)).fontSize(48).font('Helvetica-Bold').text(String(overallScore), MARGIN + 16, fby + 6, { width: 80 });
    doc.fillColor(C.gray).fontSize(14).font('Helvetica').text('/100', MARGIN + 16, fby + 54);
    var fHealthLabel = overallScore >= 90 ? 'EXCELLENT - Top-tier SEO performance'
      : overallScore >= 70 ? 'GOOD - Above average with targeted improvements available'
      : overallScore >= 50 ? 'NEEDS IMPROVEMENT - Key issues require immediate attention'
      : 'POOR - Critical issues are significantly impacting rankings';
    doc.fillColor(C.navy).fontSize(12).font('Helvetica-Bold').text(fHealthLabel, MARGIN + 104, fby + 10, { width: CONT_W - 120 });
    doc.fillColor(C.gray).fontSize(8.5).font('Helvetica')
       .text(totalPages + ' pages analyzed  |  ' + issues.length + ' issues  |  ' + critI.length + ' critical',
         MARGIN + 104, fby + 32, { width: CONT_W - 120 });
    doc.fillColor(C.gray).fontSize(8.5).font('Helvetica')
       .text('Domain: ' + domain + '  |  ' + auditDate, MARGIN + 104, fby + 50, { width: CONT_W - 120 });
    doc.y = fby + 82;

    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('Score Breakdown', MARGIN, doc.y);
    doc.moveDown(0.35);
    [
      { label: 'Technical SEO', score: safeNum(audit.technical_score) },
      { label: 'On-Page SEO',   score: safeNum(audit.onpage_score) },
      { label: 'Content',       score: safeNum(audit.content_score) },
      { label: 'Indexability',  score: safeNum(audit.indexability_score) },
      { label: 'Links',         score: safeNum(audit.links_score) },
      { label: 'Images',        score: safeNum(audit.images_score) },
      { label: 'Schema',        score: safeNum(audit.schema_score) },
    ].forEach(function(fs) {
      var sc10 = scoreColor(fs.score);
      var grade = gradeFor(fs.score);
      var sy = doc.y;
      var barW4 = CONT_W - 192;
      doc.fillColor(C.textMid).fontSize(9.5).font('Helvetica').text(fs.label, MARGIN, sy + 2, { width: 120 });
      progressBar(doc, MARGIN + 126, sy, barW4, 16, fs.score, sc10);
      doc.fillColor(sc10).fontSize(9.5).font('Helvetica-Bold').text(String(fs.score), MARGIN + 126 + barW4 + 5, sy + 2, { width: 26 });
      doc.roundedRect(MARGIN + CONT_W - 22, sy, 22, 16, 4).fill(sc10);
      doc.fillColor(C.white).fontSize(8).font('Helvetica-Bold').text(grade, MARGIN + CONT_W - 22, sy + 4, { width: 22, align: 'center' });
      doc.y = sy + 23;
    });
    doc.moveDown(0.5);

    var halfw = (CONT_W - 8) / 2;
    var twoColY = doc.y;
    doc.roundedRect(MARGIN, twoColY, halfw, 88, 6).fill(C.white);
    doc.rect(MARGIN, twoColY, halfw, 4).fill(C.green);
    doc.fillColor(C.green).fontSize(10).font('Helvetica-Bold').text('What Is Working', MARGIN + 10, twoColY + 10, { width: halfw - 20 });
    var wins = [
      isHttps && 'HTTPS security active',
      safeNum(audit.onpage_score) >= 70 && 'On-page SEO above average',
      (withTitle.length / Math.max(totalPages, 1) > 0.9) && 'Strong title tag coverage',
      indexable.length > 0 && (indexable.length + ' pages properly indexable'),
      safeNum(audit.technical_score) >= 70 && 'Solid technical foundation',
      critI.length === 0 && 'No critical issues detected',
    ].filter(Boolean);
    if (wins.length === 0) wins.push('Continue building on current foundation');
    wins.slice(0, 4).forEach(function(w, i) {
      doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica').text('- ' + w, MARGIN + 10, twoColY + 26 + i * 14, { width: halfw - 20 });
    });

    doc.roundedRect(MARGIN + halfw + 8, twoColY, halfw, 88, 6).fill(C.white);
    doc.rect(MARGIN + halfw + 8, twoColY, halfw, 4).fill(C.critRed);
    doc.fillColor(C.critRed).fontSize(10).font('Helvetica-Bold').text('Needs Attention', MARGIN + halfw + 18, twoColY + 10, { width: halfw - 20 });
    var attn = [
      critI.length > 0 && (critI.length + ' critical issues to fix first'),
      highI.length > 0 && (highI.length + ' high-priority improvements'),
      thinPages.length > 0 && (thinPages.length + ' thin content pages'),
      totalImgNoAlt > 0 && (totalImgNoAlt + ' images missing ALT text'),
      !isHttps && 'HTTPS not enabled',
      err404.length > 0 && (err404.length + ' pages with 404 errors'),
    ].filter(Boolean);
    if (attn.length === 0) attn.push('Good overall - maintain current practices');
    attn.slice(0, 4).forEach(function(a, i) {
      doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica').text('- ' + a, MARGIN + halfw + 18, twoColY + 26 + i * 14, { width: halfw - 20 });
    });
    doc.y = twoColY + 96;

    var ffY = doc.y;
    doc.roundedRect(MARGIN, ffY, CONT_W, 46, 6).fill(C.veryLight);
    doc.rect(MARGIN, ffY, 4, 46).fill(C.blue);
    doc.fillColor(C.blue).fontSize(10).font('Helvetica-Bold').text('Fix First - Highest Priority Action', MARGIN + 12, ffY + 7, { width: CONT_W - 20 });
    var ff = critI[0] || highI[0] || medI[0];
    if (ff) {
      doc.fillColor(C.navy).fontSize(9).font('Helvetica-Bold').text(trunc(ff.title, 80), MARGIN + 12, ffY + 22, { width: CONT_W - 24 });
      doc.fillColor(C.textMid).fontSize(8.5).font('Helvetica').text(trunc(ff.recommendation || ff.description || '', 130), MARGIN + 12, ffY + 34, { width: CONT_W - 24 });
    } else {
      doc.fillColor(C.green).fontSize(9).font('Helvetica')
         .text('No critical issues - focus on content growth and building authoritative backlinks.', MARGIN + 12, ffY + 22, { width: CONT_W - 24 });
    }
    doc.y = ffY + 54;

    doc.rect(0, PAGE_H - 44, PAGE_W, 44).fill(C.navy);
    doc.rect(0, PAGE_H - 44, PAGE_W, 3).fill(C.sky);
    doc.fillColor(C.white).fontSize(9.5).font('Helvetica-Bold')
       .text('SEO Audit AI  |  AI-Powered SEO Intelligence Platform', MARGIN, PAGE_H - 32, { align: 'center', width: CONT_W });
    doc.fillColor(C.grayLight).fontSize(8).font('Helvetica')
       .text('Report generated on ' + auditDate + '  |  Confidential', MARGIN, PAGE_H - 16, { align: 'center', width: CONT_W });

    // =====================================================================
    // FINALIZE — stamp correct page numbers
    // =====================================================================
    var range = doc.bufferedPageRange();
    var totalPageCount = range.count;
    for (var pi = range.start + 1; pi < range.start + range.count; pi++) {
      doc.switchToPage(pi);
      pageFooter(doc, pi - range.start + 1, totalPageCount, auditDate);
    }

    doc.end();

    ws.on('finish', function() {
      try {
        var stats = fs.statSync(filePath);
        var db2   = getDB();
        db2.prepare("INSERT INTO audit_reports (audit_id, report_format, file_path, file_size) VALUES (?, 'pdf', ?, ?)")
           .run(auditId, filePath, stats.size);
        resolve({ filename: filename, filePath: filePath, url: '/api/reports/download/' + filename, size: stats.size });
      } catch (e) {
        resolve({ filename: filename, filePath: filePath, url: '/api/reports/download/' + filename, size: 0 });
      }
    });
    ws.on('error', reject);
  });
}

// ─── 2. Excel Workbook (unchanged) ───────────────────────────────────────────

async function generateExcelReport(auditId) {
  ensureDir();
  const db = getDB();
  const audit = db.prepare('SELECT * FROM audits WHERE id = ?').get(auditId);
  if (!audit) throw new Error('Audit ' + auditId + ' not found');

  const pages  = db.prepare('SELECT * FROM audit_pages WHERE audit_id = ?').all(auditId);
  const issues = db.prepare('SELECT * FROM seo_issues WHERE audit_id = ?').all(auditId);
  const links  = db.prepare('SELECT * FROM page_links WHERE audit_id = ? LIMIT 500').all(auditId);
  const images = db.prepare('SELECT * FROM page_images WHERE audit_id = ? LIMIT 500').all(auditId);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SEO Audit Platform';
  workbook.created = new Date();

  const isScoreUnavailable = (audit.overall_score === null || audit.score_status === 'unavailable');
  const wsOverview = workbook.addWorksheet('Audit Overview');
  wsOverview.columns = [
    { header: 'Metric', key: 'metric', width: 30 },
    { header: 'Value',  key: 'value',  width: 40 },
  ];
  wsOverview.addRows([
    { metric: 'Website URL',        value: audit.url },
    { metric: 'Audit Date',         value: audit.created_at },
    { metric: 'Audit Status',       value: (audit.status || 'N/A').toUpperCase() },
    { metric: 'Pages Discovered',   value: audit.pages_discovered || pages.length },
    { metric: 'Pages Analyzed',     value: audit.pages_analyzed != null ? audit.pages_analyzed : pages.length },
    { metric: 'Overall Score',      value: isScoreUnavailable ? 'SEO score unavailable — insufficient crawl data' : (audit.overall_score + '/100') },
    { metric: 'Technical Score',    value: audit.technical_score != null ? (audit.technical_score + '/100') : 'N/A' },
    { metric: 'On-Page Score',      value: audit.onpage_score != null ? (audit.onpage_score + '/100') : 'N/A' },
    { metric: 'Content Score',      value: audit.content_score != null ? (audit.content_score + '/100') : 'N/A' },
    { metric: 'Indexability Score', value: audit.indexability_score != null ? (audit.indexability_score + '/100') : 'N/A' },
    { metric: 'Total Pages Crawled',value: pages.length },
    { metric: 'Total Issues',       value: issues.length },
  ]);

  const wsPages = workbook.addWorksheet('Crawled Pages');
  wsPages.columns = [
    { header: 'URL',             key: 'url',       width: 40 },
    { header: 'HTTP Status',     key: 'status',    width: 12 },
    { header: 'Title',           key: 'title',     width: 35 },
    { header: 'Title Length',    key: 't_len',     width: 12 },
    { header: 'Meta Description',key: 'meta',      width: 40 },
    { header: 'H1 Tag',          key: 'h1',        width: 30 },
    { header: 'Canonical',       key: 'canonical', width: 35 },
    { header: 'Word Count',      key: 'words',     width: 12 },
    { header: 'Indexable',       key: 'indexable', width: 12 },
    { header: 'Page Type',       key: 'type',      width: 15 },
  ];
  pages.forEach(function(p) {
    wsPages.addRow({ url: p.url, status: p.http_status, title: p.page_title, t_len: p.title_length,
      meta: p.meta_description, h1: p.h1, canonical: p.canonical,
      words: p.word_count, indexable: (p.is_indexable === 1 || p.is_indexable === true) ? 'Yes' : ((p.is_indexable === 0 || p.is_indexable === false) ? 'No' : 'Unknown'), type: p.page_type });
  });

  const wsIssues = workbook.addWorksheet('Detected Issues');
  wsIssues.columns = [
    { header: 'Severity',       key: 'severity', width: 15 },
    { header: 'Category',       key: 'category', width: 15 },
    { header: 'Title',          key: 'title',    width: 35 },
    { header: 'Description',    key: 'desc',     width: 45 },
    { header: 'Recommendation', key: 'rec',      width: 45 },
  ];
  issues.forEach(function(i) {
    wsIssues.addRow({ severity: (i.severity || '').toUpperCase(), category: i.category,
      title: i.title, desc: i.description, rec: i.recommendation });
  });

  const wsLinks = workbook.addWorksheet('Links');
  wsLinks.columns = [
    { header: 'Target URL',  key: 'target', width: 40 },
    { header: 'Anchor Text', key: 'anchor', width: 30 },
    { header: 'Type',        key: 'type',   width: 15 },
  ];
  links.forEach(function(l) { wsLinks.addRow({ target: l.target_url, anchor: l.anchor_text, type: l.link_type }); });

  const wsImages = workbook.addWorksheet('Images');
  wsImages.columns = [
    { header: 'Image Source',     key: 'src',    width: 40 },
    { header: 'Alt Text',         key: 'alt',    width: 30 },
    { header: 'Format',           key: 'format', width: 12 },
    { header: 'Has Lazy Loading', key: 'lazy',   width: 15 },
  ];
  images.forEach(function(img) {
    wsImages.addRow({ src: img.src, alt: img.alt || 'MISSING ALT', format: img.format, lazy: img.has_lazy ? 'Yes' : 'No' });
  });

  // ── Search Intent Worksheet ───────────────────────────────────────────────
  const wsIntent = workbook.addWorksheet('Search Intent');
  wsIntent.columns = [
    { header: 'Page URL',       key: 'url',        width: 45 },
    { header: 'Primary Intent', key: 'intent',     width: 18 },
    { header: 'Confidence',     key: 'confidence', width: 14 },
    { header: 'Page Type',      key: 'type',       width: 16 },
    { header: 'Status Code',    key: 'status',     width: 12 },
  ];
  pages.forEach(function(p) {
    wsIntent.addRow({
      url: p.url,
      intent: (p.intent || p.page_type || 'unclassified').toUpperCase(),
      confidence: p.intent ? 'Evaluated' : 'Heuristic',
      type: p.page_type || 'general',
      status: p.http_status
    });
  });

  // ── Keyword Research Worksheet ────────────────────────────────────────────
  const wsKeywords = workbook.addWorksheet('Keywords');
  wsKeywords.columns = [
    { header: 'Keyword',        key: 'kw',     width: 30 },
    { header: 'Type',           key: 'type',   width: 15 },
    { header: 'Search Intent',  key: 'intent', width: 18 },
    { header: 'Est. Volume',    key: 'vol',    width: 14 },
    { header: 'Difficulty(KD)', key: 'kd',     width: 14 },
    { header: 'CPC (USD)',      key: 'cpc',    width: 12 },
    { header: 'Target Page',    key: 'target', width: 45 },
    { header: 'Data Source',    key: 'source', width: 20 },
  ];
  let dbKeywords = [];
  try { dbKeywords = db.prepare('SELECT * FROM audit_keywords WHERE audit_id = ?').all(auditId); } catch (e) {}
  if (dbKeywords.length > 0) {
    dbKeywords.forEach(function(k) {
      wsKeywords.addRow({
        kw: k.keyword, type: k.keyword_type || 'primary', intent: k.search_intent || 'mixed',
        vol: k.volume || 'Estimate', kd: k.keyword_difficulty || 'Estimate', cpc: k.cpc || 'Estimate',
        target: k.target_url || audit.url, source: k.provider || 'Heuristic / Config'
      });
    });
  } else if (audit.target_keywords) {
    const rawKws = audit.target_keywords.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
    rawKws.forEach(function(rk) {
      wsKeywords.addRow({
        kw: rk, type: 'audit_target', intent: 'Target', vol: 'Estimate', kd: 'Estimate', cpc: 'Estimate',
        target: audit.url, source: 'Audit Target Keyword'
      });
    });
  } else {
    wsKeywords.addRow({
      kw: 'No keyword research performed yet', type: 'N/A', intent: 'N/A', vol: 'N/A', kd: 'N/A', cpc: 'N/A',
      target: 'N/A', source: 'Provider not configured / not run'
    });
  }

  // ── SERP Analysis Worksheet ───────────────────────────────────────────────
  const wsSerp = workbook.addWorksheet('SERP Analysis');
  wsSerp.columns = [
    { header: 'Query',             key: 'query',    width: 30 },
    { header: 'Provider',          key: 'provider', width: 18 },
    { header: 'Detected Features', key: 'features', width: 40 },
    { header: 'Status',            key: 'status',   width: 25 },
  ];
  let dbSerp = [];
  try { dbSerp = db.prepare('SELECT * FROM serp_results WHERE audit_id = ?').all(auditId); } catch (e) {}
  if (dbSerp.length > 0) {
    dbSerp.forEach(function(s) {
      wsSerp.addRow({
        query: s.query, provider: s.provider,
        features: s.features_detected || 'Standard Organic',
        status: 'Analyzed'
      });
    });
  } else {
    wsSerp.addRow({
      query: audit.target_keywords || audit.domain,
      provider: 'none',
      features: 'None analyzed',
      status: 'SERP provider not configured / not run'
    });
  }

  // ── Backlinks Worksheet ───────────────────────────────────────────────────
  const wsBacklinks = workbook.addWorksheet('Backlinks');
  wsBacklinks.columns = [
    { header: 'Metric', key: 'metric', width: 30 },
    { header: 'Value',  key: 'value',  width: 35 },
    { header: 'Status', key: 'status', width: 35 },
  ];
  let dbBacklinks = null;
  try { dbBacklinks = db.prepare('SELECT * FROM backlinks WHERE audit_id = ? LIMIT 1').get(auditId); } catch (e) {}
  if (dbBacklinks) {
    wsBacklinks.addRows([
      { metric: 'Total Backlinks', value: dbBacklinks.total_backlinks || 0, status: 'Active' },
      { metric: 'Referring Domains', value: dbBacklinks.referring_domains || 0, status: 'Active' },
      { metric: 'Domain Authority', value: dbBacklinks.domain_authority || 'N/A', status: 'Active' },
      { metric: 'Data Provider', value: dbBacklinks.provider || 'Ahrefs/Moz/Semrush', status: 'Connected' }
    ]);
  } else {
    wsBacklinks.addRows([
      { metric: 'Total Backlinks', value: 'Not Available', status: 'Live backlink provider not configured' },
      { metric: 'Referring Domains', value: 'Not Available', status: 'Live backlink provider not configured' },
      { metric: 'Domain Authority', value: 'Not Available', status: 'Configure Ahrefs/Moz/Semrush in Admin' }
    ]);
  }

  // ── Core Web Vitals Worksheet ─────────────────────────────────────────────
  const wsCWV = workbook.addWorksheet('Core Web Vitals');
  wsCWV.columns = [
    { header: 'Metric',      key: 'metric', width: 35 },
    { header: 'Value',       key: 'val',    width: 25 },
    { header: 'Rating',      key: 'rating', width: 18 },
    { header: 'Data Source', key: 'source', width: 30 },
  ];
  let dbPerf = null;
  try { dbPerf = db.prepare('SELECT * FROM performance_results WHERE audit_id = ? LIMIT 1').get(auditId); } catch (e) {}
  if (dbPerf) {
    wsCWV.addRows([
      { metric: 'LCP (Largest Contentful Paint)', val: (dbPerf.lcp || 'N/A') + ' ms', rating: dbPerf.lcp < 2500 ? 'Good' : 'Needs Work', source: 'Google PageSpeed API' },
      { metric: 'CLS (Cumulative Layout Shift)', val: String(dbPerf.cls ?? 'N/A'), rating: dbPerf.cls < 0.1 ? 'Good' : 'Needs Work', source: 'Google PageSpeed API' },
      { metric: 'INP (Interaction to Next Paint)', val: (dbPerf.inp || 'N/A') + ' ms', rating: dbPerf.inp < 200 ? 'Good' : 'Needs Work', source: 'Google PageSpeed API' },
      { metric: 'FCP (First Contentful Paint)', val: (dbPerf.fcp || 'N/A') + ' ms', rating: dbPerf.fcp < 1800 ? 'Good' : 'Needs Work', source: 'Google PageSpeed API' },
      { metric: 'TTFB (Time to First Byte)', val: (dbPerf.ttfb || 'N/A') + ' ms', rating: dbPerf.ttfb < 800 ? 'Good' : 'Needs Work', source: 'Google PageSpeed API' }
    ]);
  } else {
    const avgTtfb = pages.length > 0 ? Math.round(pages.reduce((s, p) => s + (p.response_time || 0), 0) / pages.length) : 0;
    wsCWV.addRows([
      { metric: 'TTFB (Time to First Byte)', val: avgTtfb + ' ms', rating: avgTtfb < 800 ? 'Good' : 'Needs Work', source: 'Direct Crawl Measurement' },
      { metric: 'LCP / CLS / INP / FCP', val: 'Not Available', rating: 'Provider not configured', source: 'Configure PageSpeed Insights API Key in Settings' }
    ]);
  }

  // ── External Links Worksheet ──────────────────────────────────────────────
  const wsExtLinks = workbook.addWorksheet('External Outbound Links');
  wsExtLinks.columns = [
    { header: 'Target URL',   key: 'url',      width: 45 },
    { header: 'Anchor Text',  key: 'anchor',   width: 30 },
    { header: 'Rel',          key: 'rel',      width: 20 },
    { header: 'Status Code',  key: 'status',   width: 15 },
  ];
  let extLinksList = [];
  try { extLinksList = db.prepare("SELECT * FROM page_links WHERE audit_id = ? AND link_type = 'external' LIMIT 200").all(auditId); } catch (e) {}
  if (extLinksList.length > 0) {
    extLinksList.forEach(function(el) {
      wsExtLinks.addRow({ url: el.target_url, anchor: el.anchor_text, rel: el.rel || 'dofollow', status: el.status_code || 'OK' });
    });
  } else {
    wsExtLinks.addRow({ url: 'No external links discovered', anchor: 'N/A', rel: 'N/A', status: 'N/A' });
  }

  // ── Near-Duplicate & Exact Duplicate Content Worksheet ────────────────────
  const wsDuplicates = workbook.addWorksheet('Content Duplication');
  wsDuplicates.columns = [
    { header: 'Severity',       key: 'severity', width: 14 },
    { header: 'Type',           key: 'type',     width: 25 },
    { header: 'Title',          key: 'title',    width: 35 },
    { header: 'Description',    key: 'desc',     width: 45 },
    { header: 'Recommendation', key: 'rec',      width: 45 },
  ];
  const dupIssues = issues.filter(function(i) {
    return (i.issue_code || '').includes('DUPLICATE') || (i.issue_code || '').includes('CANNIBALIZATION');
  });
  if (dupIssues.length > 0) {
    dupIssues.forEach(function(di) {
      wsDuplicates.addRow({
        severity: (di.severity || '').toUpperCase(),
        type: di.issue_code,
        title: di.title,
        desc: di.description,
        rec: di.recommendation
      });
    });
  } else {
    wsDuplicates.addRow({
      severity: 'LOW',
      type: 'CLEAN',
      title: 'No severe duplicate or near-duplicate content issues detected',
      desc: 'All analyzed pages have distinct content structures above threshold.',
      rec: 'Maintain unique content for every published URL.'
    });
  }

  // ── Traffic Analytics Worksheet ──────────────────────────────────────────
  const wsTraffic = workbook.addWorksheet('Traffic Analytics');
  wsTraffic.columns = [
    { header: 'Date / Page / Metric', key: 'item', width: 35 },
    { header: 'Sessions',             key: 'sessions', width: 15 },
    { header: 'Users',                key: 'users', width: 15 },
    { header: 'Page Views',           key: 'pageViews', width: 15 },
    { header: 'Engagement Rate',      key: 'engagement', width: 18 },
    { header: 'Conversions',          key: 'conversions', width: 15 },
    { header: 'Source / Provider',    key: 'source', width: 25 },
  ];
  let dbTraffic = [];
  try { dbTraffic = db.prepare('SELECT * FROM analytics_daily_metrics WHERE audit_id = ? ORDER BY date DESC LIMIT 30').all(auditId); } catch (e) {}
  if (dbTraffic.length > 0) {
    dbTraffic.forEach(function(t) {
      wsTraffic.addRow({
        item: t.date,
        sessions: t.sessions || 0,
        users: t.users || 0,
        pageViews: t.page_views || 0,
        engagement: (t.engagement_rate || 0) + '%',
        conversions: t.conversions || 0,
        source: 'Google Analytics 4'
      });
    });
  } else {
    wsTraffic.addRow({
      item: 'Google Analytics 4 not connected',
      sessions: 'N/A', users: 'N/A', pageViews: 'N/A', engagement: 'N/A', conversions: 'N/A',
      source: 'Connect GA4 in Settings / Website Intelligence'
    });
  }

  // ── Search Performance Worksheet ──────────────────────────────────────────
  const wsSearchPerf = workbook.addWorksheet('Search Performance');
  wsSearchPerf.columns = [
    { header: 'Search Query', key: 'query', width: 35 },
    { header: 'Page URL',     key: 'page', width: 45 },
    { header: 'Clicks',       key: 'clicks', width: 12 },
    { header: 'Impressions',  key: 'impressions', width: 15 },
    { header: 'CTR (%)',      key: 'ctr', width: 12 },
    { header: 'Avg Position', key: 'position', width: 14 },
    { header: 'Date',         key: 'date', width: 15 },
  ];
  let dbGsc = [];
  try { dbGsc = db.prepare('SELECT * FROM search_console_metrics WHERE audit_id = ? ORDER BY clicks DESC LIMIT 50').all(auditId); } catch (e) {}
  if (dbGsc.length > 0) {
    dbGsc.forEach(function(g) {
      wsSearchPerf.addRow({
        query: g.query, page: g.page_url, clicks: g.clicks || 0,
        impressions: g.impressions || 0, ctr: (g.ctr || 0) + '%', position: g.position || 'N/A',
        date: g.date || 'Recent'
      });
    });
  } else {
    wsSearchPerf.addRow({
      query: 'Google Search Console not connected', page: 'N/A', clicks: 'N/A', impressions: 'N/A',
      ctr: 'N/A', position: 'N/A', date: 'Connect GSC in Settings / Website Intelligence'
    });
  }

  const filename = 'seo_audit_' + audit.domain + '_' + Date.now() + '.xlsx';
  const filePath = path.join(STORAGE_REPORTS, filename);
  await workbook.xlsx.writeFile(filePath);
  const stats = fs.statSync(filePath);

  db.prepare("INSERT INTO audit_reports (audit_id, report_format, file_path, file_size) VALUES (?, 'excel', ?, ?)")
    .run(auditId, filePath, stats.size);

  return { filename: filename, filePath: filePath, url: '/api/reports/download/' + filename, size: stats.size };
}

module.exports = { generatePDFReport, generateExcelReport };
