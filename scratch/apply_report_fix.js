const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'services', 'reportService.js');
let content = fs.readFileSync(filePath, 'utf8');

// Target 1: execText and kpiList
const target1 = `    var execText = (execInsight && (execInsight.summary || execInsight.content)) ||
      ('The SEO audit analyzed ' + totalPages + ' pages and identified ' + issues.length + ' total issues (' +
       critI.length + ' critical, ' + highI.length + ' high, ' + medI.length + ' medium, ' + lowI.length + ' low). ' +
       'Overall SEO health score is ' + overallScore + '/100. ' +
       (overallScore >= 70 ? 'The website shows solid SEO fundamentals with targeted improvements available.'
         : 'Significant improvements are needed to increase search engine visibility.'));

    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('AI Analysis', MARGIN, doc.y);
    doc.moveDown(0.3);
    doc.fillColor(C.textMid).fontSize(9.5).font('Helvetica').text(trunc(execText, 700), MARGIN, doc.y, { width: CONT_W, lineGap: 3 });
    doc.moveDown(0.8);

    var kpiList = [
      { label: 'Overall Score', score: safeNum(audit.overall_score) },
      { label: 'Technical SEO', score: safeNum(audit.technical_score) },
      { label: 'On-Page SEO',   score: safeNum(audit.onpage_score) },
      { label: 'Content',       score: safeNum(audit.content_score) },
      { label: 'Indexability',  score: safeNum(audit.indexability_score) },
      { label: 'Links',         score: safeNum(audit.links_score) },
      { label: 'Images',        score: safeNum(audit.images_score) },
      { label: 'Schema',        score: safeNum(audit.schema_score) },
    ];
    doc.fillColor(C.navy).fontSize(10).font('Helvetica-Bold').text('Score Cards', MARGIN, doc.y);
    doc.moveDown(0.35);
    var kW = (CONT_W - 21) / 4, kH = 58, kY0 = doc.y;
    kpiList.forEach(function(k, i) {
      var kx = MARGIN + (i % 4) * (kW + 7);
      var ky = kY0 + Math.floor(i / 4) * (kH + 6);
      var sc = scoreColor(k.score);
      doc.roundedRect(kx, ky, kW, kH, 6).fill(C.white);
      doc.rect(kx, ky, kW, 3).fill(sc);
      doc.fillColor(sc).fontSize(19).font('Helvetica-Bold').text(String(k.score), kx + 7, ky + 8, { width: kW - 30 });
      doc.fillColor(C.gray).fontSize(7.5).font('Helvetica').text('/100', kx + kW - 28, ky + 13, { width: 24 });
      doc.fillColor(C.textMid).fontSize(8).font('Helvetica').text(k.label, kx + 7, ky + 36, { width: kW - 14 });
      progressBar(doc, kx + 7, ky + kH - 10, kW - 14, 5, k.score, sc);
    });`;

const replacement1 = `    var isScoreUnavailable = (audit.overall_score === null || audit.score_status === 'unavailable');
    var execText = (execInsight && (execInsight.summary || execInsight.content)) ||
      (isScoreUnavailable
        ? ('The SEO audit was unable to calculate an overall SEO health score because 0 usable HTML pages could be crawled. The target server restricted crawler access (HTTP 403/429/bot protection) or disallowed crawling via robots.txt. Review the diagnostic issues below.')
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
    });`;

// Target 2: table indexable display
const target2 = `        var sc_http  = (pg.http_status >= 200 && pg.http_status < 300) ? C.green : pg.http_status >= 400 ? C.critRed : C.amber;
        var sc_score = scoreColor(safeNum(pg.page_score));
        var sc_idx   = pg.is_indexable ? C.green : C.amber;
        var issCount = issues.filter(function(i) { return i.page_id === pg.id; }).length;
        var sc_iss   = issCount > 5 ? C.critRed : issCount > 0 ? C.amber : C.green;
        var urlDisp  = (pg.url || '').replace(/^https?:\\/\\//, '').replace(/^www\\./, '');
        doc.fillColor(C.navy).fontSize(6.5).font('Helvetica').text(trunc(urlDisp, 28), colXs[0], ry + 5, { width: tableCols[0].w });
        doc.fillColor(sc_http).fontSize(6.5).font('Helvetica-Bold').text(safeStr(pg.http_status, '-'), colXs[1], ry + 5, { width: tableCols[1].w, align: 'center' });
        doc.fillColor(sc_score).fontSize(6.5).font('Helvetica-Bold').text(pg.page_score != null ? String(pg.page_score) : '-', colXs[2], ry + 5, { width: tableCols[2].w, align: 'center' });
        doc.fillColor(sc_idx).fontSize(6.5).font('Helvetica-Bold').text(pg.is_indexable ? 'Yes' : 'No', colXs[3], ry + 5, { width: tableCols[3].w, align: 'center' });`;

const replacement2 = `        var sc_http  = (pg.http_status >= 200 && pg.http_status < 300) ? C.green : pg.http_status >= 400 ? C.critRed : C.amber;
        var sc_score = scoreColor(safeNum(pg.page_score));
        var isConfirmedIdx = (pg.is_indexable === 1 || pg.is_indexable === true);
        var isConfirmedNonIdx = (pg.is_indexable === 0 || pg.is_indexable === false);
        var sc_idx   = isConfirmedIdx ? C.green : (isConfirmedNonIdx ? C.critRed : C.amber);
        var idxText  = isConfirmedIdx ? 'Yes' : (isConfirmedNonIdx ? 'No' : 'Unknown');
        var issCount = issues.filter(function(i) { return i.page_id === pg.id; }).length;
        var sc_iss   = issCount > 5 ? C.critRed : issCount > 0 ? C.amber : C.green;
        var urlDisp  = (pg.url || '').replace(/^https?:\\/\\//, '').replace(/^www\\./, '');
        doc.fillColor(C.navy).fontSize(6.5).font('Helvetica').text(trunc(urlDisp, 28), colXs[0], ry + 5, { width: tableCols[0].w });
        doc.fillColor(sc_http).fontSize(6.5).font('Helvetica-Bold').text(safeStr(pg.http_status, '-'), colXs[1], ry + 5, { width: tableCols[1].w, align: 'center' });
        doc.fillColor(sc_score).fontSize(6.5).font('Helvetica-Bold').text(pg.page_score != null ? String(pg.page_score) : '-', colXs[2], ry + 5, { width: tableCols[2].w, align: 'center' });
        doc.fillColor(sc_idx).fontSize(6.5).font('Helvetica-Bold').text(idxText, colXs[3], ry + 5, { width: tableCols[3].w, align: 'center' });`;

// Target 3: Excel indexable display
const target3 = `words: p.word_count, indexable: p.is_indexable ? 'Yes' : 'No', type: p.page_type`;
const replacement3 = `words: p.word_count, indexable: (p.is_indexable === 1 || p.is_indexable === true) ? 'Yes' : ((p.is_indexable === 0 || p.is_indexable === false) ? 'No' : 'Unknown'), type: p.page_type`;

// Normalize line endings
const normContent = content.replace(/\r\n/g, '\n');
const normT1 = target1.replace(/\r\n/g, '\n');
const normR1 = replacement1.replace(/\r\n/g, '\n');
const normT2 = target2.replace(/\r\n/g, '\n');
const normR2 = replacement2.replace(/\r\n/g, '\n');
const normT3 = target3.replace(/\r\n/g, '\n');
const normR3 = replacement3.replace(/\r\n/g, '\n');

if (!normContent.includes(normT1)) {
  console.error('Target 1 not found in reportService.js');
  process.exit(1);
}
if (!normContent.includes(normT2)) {
  console.error('Target 2 not found in reportService.js');
  process.exit(1);
}
if (!normContent.includes(normT3)) {
  console.error('Target 3 not found in reportService.js');
  process.exit(1);
}

let updated = normContent.replace(normT1, normR1);
updated = updated.replace(normT2, normR2);
updated = updated.replace(normT3, normR3);

const finalContent = content.includes('\r\n') ? updated.replace(/\n/g, '\r\n') : updated;
fs.writeFileSync(filePath, finalContent, 'utf8');
console.log('Successfully updated services/reportService.js');
