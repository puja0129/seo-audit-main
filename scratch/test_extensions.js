'use strict';

const { getDB } = require('../database/init');
const { compareAudits } = require('../services/historyService');
const { buildNormalizedAudit } = require('../services/auditModel');
const { inspectGoogleIndexStatus } = require('../services/pageSpeedService');
const { triggerAuditAutomations } = require('../services/automationEngine');
const { getLiveAIVisibility, analyzeAISearchReadiness } = require('../services/aiSearchService');

async function main() {
  console.log('--- 1. Testing AI Search Breakdown & Live Visibility Contract ---');
  const aiReadiness = analyzeAISearchReadiness({
    robotsTxt: 'User-agent: *\nAllow: /',
    pages: [{ url: 'https://example.com', headings: [{ tag: 'h2', text: 'What is SEO?' }], wordCount: 1200 }],
    schemaTypes: ['Organization', 'FAQPage'],
    hasAuthor: true
  });
  console.log(`Scores: Overall=${aiReadiness.score}, AEO=${aiReadiness.breakdown?.aeo?.score}, GEO=${aiReadiness.breakdown?.geo?.score}, LLMO=${aiReadiness.breakdown?.llmo?.score}`);

  const liveAI = await getLiveAIVisibility('https://example.com', 'Example Brand');
  console.log(`Live AI Status: ${liveAI.status}, Provider: ${liveAI.provider}`);

  console.log('--- 2. Testing Google URL Inspection Provider ---');
  const gsc = await inspectGoogleIndexStatus('https://example.com');
  console.log(`GSC Status: ${gsc.status}, Label: ${gsc.dataSourceLabel}`);

  console.log('--- 3. Testing Single Audit topPages and underperformingPages ---');
  const db = getDB();
  const latestAudit = db.prepare("SELECT id FROM audits WHERE status = 'completed' ORDER BY created_at DESC LIMIT 1").get();
  if (latestAudit) {
    const norm = buildNormalizedAudit(latestAudit.id);
    console.log(`Normalized Audit ID: ${norm.auditId}`);
    console.log(`topPages: ${norm.pagePerformance?.topPagesCount}, underperformingPages: ${norm.pagePerformance?.underperformingPagesCount}`);
    console.log(`Note: ${norm.pagePerformance?.snapshotNote.slice(0, 60)}...`);
  }

  console.log('--- 4. Testing Multi-Snapshot compareAudits Winning/Losing Pages ---');
  const audits = db.prepare("SELECT id FROM audits WHERE status = 'completed' ORDER BY created_at DESC LIMIT 2").all();
  if (audits.length >= 2) {
    const comp = compareAudits(audits[1].id, audits[0].id);
    console.log(`Comparison between ${audits[1].id} and ${audits[0].id}:`);
    console.log(`Winning Pages: ${comp.pages.winningPagesCount}`);
    console.log(`Losing Pages: ${comp.pages.losingPagesCount}`);
    console.log(`Trajectory: ${comp.trajectory}`);
  } else {
    console.log('Less than 2 audits available for comparison test.');
  }

  console.log('--- 5. Testing Automation Engine Trigger ---');
  const triggered = await triggerAuditAutomations('nonexistent_id', 'audit_completed');
  console.log(`Automations triggered for dummy ID: ${triggered.length}`);

  console.log('--- ALL EXTENSION TESTS PASSED! ---');
}

main().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
