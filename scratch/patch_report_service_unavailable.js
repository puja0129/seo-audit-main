const fs = require('fs');

const file = 'services/reportService.js';
let content = fs.readFileSync(file, 'utf8');

// 1. Cover page score circle
const targetCover = `    var scx = 455, scy = 205, scr = 60;
    doc.circle(scx, scy, scr).lineWidth(10).strokeColor('#1E3A5F').stroke();
    doc.fillColor(scoreColor(overallScore)).fontSize(36).font('Helvetica-Bold')
       .text(String(overallScore), scx - 32, scy - 24, { width: 64, align: 'center' });
    doc.fillColor(C.grayLight).fontSize(10).font('Helvetica').text('/100', scx - 20, scy + 14, { width: 40, align: 'center' });
    doc.fillColor(C.sky).fontSize(7.5).font('Helvetica-Bold').text('SEO SCORE', scx - 32, scy + 30, { width: 64, align: 'center' });`;

const repCover = `    var isScoreUnavailable = (audit.overall_score === null || audit.score_status === 'unavailable');
    var coverScoreText = isScoreUnavailable ? '--' : String(overallScore);
    var coverScoreSubText = isScoreUnavailable ? 'N/A' : '/100';
    var coverScoreColor = isScoreUnavailable ? C.gray : scoreColor(overallScore);

    var scx = 455, scy = 205, scr = 60;
    doc.circle(scx, scy, scr).lineWidth(10).strokeColor('#1E3A5F').stroke();
    doc.fillColor(coverScoreColor).fontSize(36).font('Helvetica-Bold')
       .text(coverScoreText, scx - 32, scy - 24, { width: 64, align: 'center' });
    doc.fillColor(C.grayLight).fontSize(10).font('Helvetica').text(coverScoreSubText, scx - 20, scy + 14, { width: 40, align: 'center' });
    doc.fillColor(C.sky).fontSize(7.5).font('Helvetica-Bold').text(isScoreUnavailable ? 'SCORE N/A' : 'SEO SCORE', scx - 32, scy + 30, { width: 64, align: 'center' });`;

// normalize line endings for target match
content = content.replace(/\r\n/g, '\n');
const normTargetCover = targetCover.replace(/\r\n/g, '\n');

if (!content.includes(normTargetCover)) {
  console.error('normTargetCover not found!');
  process.exit(1);
}
content = content.replace(normTargetCover, repCover);

// 2. Cover scores breakdown
const targetScores = `    var coverScores = [
      { label: 'Technical SEO', score: safeNum(audit.technical_score) },
      { label: 'On-Page SEO',   score: safeNum(audit.onpage_score) },
      { label: 'Content',       score: safeNum(audit.content_score) },
      { label: 'Indexability',  score: safeNum(audit.indexability_score) },
      { label: 'Links',         score: safeNum(audit.links_score) },
      { label: 'Images',        score: safeNum(audit.images_score) },
    ];
    var bStart = 400;
    doc.fillColor(C.grayLight).fontSize(8).font('Helvetica-Bold').text('SCORE BREAKDOWN', MARGIN, bStart - 14);
    doc.rect(MARGIN, bStart - 6, CONT_W, 0.5).fill('#1E3A5F');
    coverScores.forEach(function(cs, i) {
      var by = bStart + i * 26;
      doc.fillColor(C.grayLight).fontSize(8.5).font('Helvetica').text(cs.label, MARGIN, by + 1, { width: 100 });
      progressBar(doc, MARGIN + 108, by, CONT_W - 160, 12, cs.score, scoreColor(cs.score), '#0D2035');
      doc.fillColor(scoreColor(cs.score)).fontSize(8.5).font('Helvetica-Bold')
         .text(String(cs.score), MARGIN + 108 + CONT_W - 160 + 6, by);
    });`;

const repScores = `    var coverScores = [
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
    });`;

const normTargetScores = targetScores.replace(/\r\n/g, '\n');
if (!content.includes(normTargetScores)) {
  console.error('normTargetScores not found!');
  process.exit(1);
}
content = content.replace(normTargetScores, repScores);

// 3. Executive summary score card box
const targetExecBox = `    var esbY = doc.y;
    doc.roundedRect(MARGIN, esbY, CONT_W, 68, 8).fill(C.veryLight);
    doc.rect(MARGIN, esbY, 4, 68).fill(scoreColor(overallScore));
    doc.fillColor(scoreColor(overallScore)).fontSize(44).font('Helvetica-Bold')
       .text(String(overallScore), MARGIN + 14, esbY + 6, { width: 72 });
    doc.fillColor(C.gray).fontSize(13).font('Helvetica').text('/100', MARGIN + 14, esbY + 50);
    var healthLabel = overallScore >= 90 ? 'EXCELLENT' : overallScore >= 70 ? 'GOOD' : overallScore >= 50 ? 'NEEDS IMPROVEMENT' : 'POOR';
    doc.fillColor(C.navy).fontSize(13).font('Helvetica-Bold')
       .text('Overall Health: ' + healthLabel, MARGIN + 92, esbY + 12, { width: CONT_W - 108 });`;

const repExecBox = `    var esbY = doc.y;
    doc.roundedRect(MARGIN, esbY, CONT_W, 68, 8).fill(C.veryLight);
    doc.rect(MARGIN, esbY, 4, 68).fill(coverScoreColor);
    doc.fillColor(coverScoreColor).fontSize(44).font('Helvetica-Bold')
       .text(coverScoreText, MARGIN + 14, esbY + 6, { width: 72 });
    doc.fillColor(C.gray).fontSize(13).font('Helvetica').text(coverScoreSubText, MARGIN + 14, esbY + 50);
    var healthLabel = isScoreUnavailable
      ? 'SCORE UNAVAILABLE'
      : (overallScore >= 90 ? 'EXCELLENT' : overallScore >= 70 ? 'GOOD' : overallScore >= 50 ? 'NEEDS IMPROVEMENT' : 'POOR');
    doc.fillColor(C.navy).fontSize(13).font('Helvetica-Bold')
       .text('Overall Health: ' + healthLabel, MARGIN + 92, esbY + 12, { width: CONT_W - 108 });`;

const normTargetExecBox = targetExecBox.replace(/\r\n/g, '\n');
if (!content.includes(normTargetExecBox)) {
  console.error('normTargetExecBox not found!');
  process.exit(1);
}
content = content.replace(normTargetExecBox, repExecBox);

// 4. Executive summary text exact string
const targetExecText = `    var isScoreUnavailable = (audit.overall_score === null || audit.score_status === 'unavailable');
    var execText = (execInsight && (execInsight.summary || execInsight.content)) ||
      (isScoreUnavailable
        ? ('The SEO audit was unable to calculate an overall SEO health score because 0 usable HTML pages could be crawled. The target server restricted crawler access (HTTP 403/429/bot protection) or disallowed crawling via robots.txt. Review the diagnostic issues below.')`;

const repExecText = `    var isScoreUnavailable = (audit.overall_score === null || audit.score_status === 'unavailable');
    var execText = (execInsight && (execInsight.summary || execInsight.content)) ||
      (isScoreUnavailable
        ? ('SEO score unavailable — insufficient crawl data. 0 usable HTML pages could be crawled and analyzed because the target server restricted crawler access (HTTP 403/429/bot protection) or disallowed crawling via robots.txt. Review the diagnostic issues below.')`;

const normTargetExecText = targetExecText.replace(/\r\n/g, '\n');
if (!content.includes(normTargetExecText)) {
  console.error('normTargetExecText not found!');
  process.exit(1);
}
content = content.replace(normTargetExecText, repExecText);

// 5. Excel report overview
const targetExcel = `  const wsOverview = workbook.addWorksheet('Audit Overview');
  wsOverview.columns = [
    { header: 'Metric', key: 'metric', width: 30 },
    { header: 'Value',  key: 'value',  width: 40 },
  ];
  wsOverview.addRows([
    { metric: 'Website URL',        value: audit.url },
    { metric: 'Audit Date',         value: audit.created_at },
    { metric: 'Overall Score',      value: audit.overall_score + '/100' },
    { metric: 'Technical Score',    value: audit.technical_score + '/100' },
    { metric: 'On-Page Score',      value: audit.onpage_score + '/100' },
    { metric: 'Content Score',      value: audit.content_score + '/100' },
    { metric: 'Indexability Score', value: audit.indexability_score + '/100' },
    { metric: 'Total Pages',        value: pages.length },
    { metric: 'Total Issues',       value: issues.length },
  ]);`;

const repExcel = `  const isScoreUnavailable = (audit.overall_score === null || audit.score_status === 'unavailable');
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
  ]);`;

const normTargetExcel = targetExcel.replace(/\r\n/g, '\n');
if (!content.includes(normTargetExcel)) {
  console.error('normTargetExcel not found!');
  process.exit(1);
}
content = content.replace(normTargetExcel, repExcel);

fs.writeFileSync(file, content, 'utf8');
console.log('✅ Successfully patched services/reportService.js');

