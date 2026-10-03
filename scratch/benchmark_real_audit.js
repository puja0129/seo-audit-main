const { getDB, initDatabase } = require('../database/init');
const { runCrawl } = require('../services/crawler');
const { runAIAnalysis } = require('../services/aiAnalyzer');
const { generatePDFReport, generateExcelReport } = require('../services/reportService');
const crypto = require('crypto');

async function benchmark() {
  console.log('=== REAL-TIME AUDIT PERFORMANCE BENCHMARK ===\n');

  initDatabase();
  const db = getDB();

  const auditId = crypto.randomUUID();
  const targetUrl = 'https://example.com';
  const now = new Date().toISOString();

  // Create audit in database
  db.prepare(`INSERT INTO audits 
    (id, url, domain, business_name, max_pages, max_depth, audit_mode, status, user_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'live', 'pending', 'test-bench', ?)`).run(
    auditId, targetUrl, 'example.com', 'Benchmark Test Target', 5, 2, now
  );

  console.log(`Starting Audit ${auditId} on ${targetUrl}...`);

  const t0 = Date.now();

  // Measure runCrawl
  console.log('\n--- 1. TECHNICAL CRAWL PIPELINE ---');
  const tCrawlStart = Date.now();
  await runCrawl(auditId);
  const tCrawlEnd = Date.now();
  const crawlDuration = tCrawlEnd - tCrawlStart;
  console.log(`⏱️ Total runCrawl duration: ${crawlDuration} ms (${(crawlDuration / 1000).toFixed(2)}s)`);

  // Measure runAIAnalysis
  console.log('\n--- 2. AI INTELLIGENCE PIPELINE ---');
  const tAiStart = Date.now();
  await runAIAnalysis(auditId);
  const tAiEnd = Date.now();
  const aiDuration = tAiEnd - tAiStart;
  console.log(`⏱️ Total runAIAnalysis duration: ${aiDuration} ms (${(aiDuration / 1000).toFixed(2)}s)`);

  // Measure PDF Report Generation
  console.log('\n--- 3. PDF REPORT GENERATION ---');
  const tPdfStart = Date.now();
  const pdfRes = await generatePDFReport(auditId);
  const tPdfEnd = Date.now();
  const pdfDuration = tPdfEnd - tPdfStart;
  console.log(`⏱️ Total generatePDFReport duration: ${pdfDuration} ms (${(pdfDuration / 1000).toFixed(2)}s) -> File: ${pdfRes?.filename} (${pdfRes?.sizeBytes} bytes)`);

  // Measure Excel Report Generation
  console.log('\n--- 4. EXCEL REPORT GENERATION ---');
  const tXlsStart = Date.now();
  const xlsRes = await generateExcelReport(auditId);
  const tXlsEnd = Date.now();
  const xlsDuration = tXlsEnd - tXlsStart;
  console.log(`⏱️ Total generateExcelReport duration: ${xlsDuration} ms (${(xlsDuration / 1000).toFixed(2)}s) -> File: ${xlsRes?.filename} (${xlsRes?.sizeBytes} bytes)`);

  // Measure JSON Database Serialization
  console.log('\n--- 5. DATABASE DISK PERSISTENCE (PureJsDatabase forceSave) ---');
  const tDbStart = Date.now();
  if (typeof db.forceSave === 'function') db.forceSave();
  const tDbEnd = Date.now();
  const dbDuration = tDbEnd - tDbStart;
  console.log(`⏱️ Database file serialization & save duration: ${dbDuration} ms (${(dbDuration / 1000).toFixed(2)}s)`);

  const totalTime = Date.now() - t0;
  console.log('\n======================================================');
  console.log(`TOTAL END-TO-END PIPELINE: ${totalTime} ms (${(totalTime / 1000).toFixed(2)}s)`);
  console.log('======================================================');
  console.log(`Breakdown:`);
  console.log(`  • Technical Crawl:   ${crawlDuration.toString().padStart(6)} ms (${((crawlDuration/totalTime)*100).toFixed(1)}%)`);
  console.log(`  • AI Analysis:       ${aiDuration.toString().padStart(6)} ms (${((aiDuration/totalTime)*100).toFixed(1)}%)`);
  console.log(`  • PDF Generation:    ${pdfDuration.toString().padStart(6)} ms (${((pdfDuration/totalTime)*100).toFixed(1)}%)`);
  console.log(`  • Excel Generation:  ${xlsDuration.toString().padStart(6)} ms (${((xlsDuration/totalTime)*100).toFixed(1)}%)`);
  console.log(`  • DB Disk Save:      ${dbDuration.toString().padStart(6)} ms (${((dbDuration/totalTime)*100).toFixed(1)}%)`);
}

benchmark().catch(console.error);
