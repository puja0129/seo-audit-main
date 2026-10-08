'use strict';
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const n8nService = require('../services/n8nService');
const automationEngine = require('../services/automationEngine');
const { getDB, initDatabase } = require('../database/init');

async function testAll8Workflows() {
  console.log('\n======================================================');
  console.log('🧪 VERIFYING ALL 8 N8N ATOM WORKFLOWS');
  console.log('======================================================\n');

  initDatabase();
  const db = getDB();

  const requiredWorkflows = [
    { file: 'vortex-audit-completed.n8n', event: 'audit_completed', name: 'Audit Completed' },
    { file: 'vortex-critical-issue-alert.n8n', event: 'critical_issue_detected', name: 'Critical Issue Alert' },
    { file: 'vortex-traffic-drop-notifier.n8n', event: 'traffic_drop', name: 'Traffic Drop Notifier' },
    { file: 'vortex-lead-to-crm.n8n', event: 'lead_created', name: 'CRM Lead Sync' },
    { file: 'vortex-report-dispatch.n8n', event: 'report_generated', name: 'Report Dispatch' },
    { file: 'vortex-google-business-profile.n8n', event: 'gbp_sync', name: 'Google Business Profile' },
    { file: 'vortex-whatsapp-notifier.n8n', event: 'whatsapp_alert', name: 'WhatsApp Notifier' },
    { file: 'vortex-linkedin-lead-sync.n8n', event: 'linkedin_lead_sync', name: 'LinkedIn Lead Sync' }
  ];

  let passed = 0;
  let total = requiredWorkflows.length;

  for (const wf of requiredWorkflows) {
    const filePath = path.join(__dirname, '..', 'n8n', wf.file);
    if (!fs.existsSync(filePath)) {
      console.error(`❌ [FAIL] Missing file: ${wf.file}`);
      continue;
    }

    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const nodeCount = Array.isArray(parsed.nodes) ? parsed.nodes.length : 0;
      if (nodeCount === 0) {
        console.error(`❌ [FAIL] ${wf.file} has no nodes.`);
        continue;
      }

      // Dispatch event through n8nService
      const dispatchResult = await n8nService.dispatchToN8n(wf.event, {
        source: 'test_all_8_workflows',
        workflowName: wf.name,
        testMode: true,
        auditId: 'test_audit_8_wf',
        leadId: 'test_lead_8_wf'
      });

      // External provider missing: must return NOT_CONFIGURED or NOT_CONNECTED (never fake success)
      const validStatus = dispatchResult.status === 'NOT_CONFIGURED' ||
                          dispatchResult.status === 'NOT_CONNECTED' ||
                          dispatchResult.status === 'DISPATCHED';

      if (validStatus && !dispatchResult.error) {
        console.log(`✅ [PASS] ${wf.name} (${wf.file}): Node count = ${nodeCount}, Dispatch status = ${dispatchResult.status}`);
        passed++;
      } else {
        console.error(`❌ [FAIL] ${wf.name} invalid dispatch status:`, dispatchResult);
      }
    } catch (e) {
      console.error(`❌ [FAIL] ${wf.name} threw error: ${e.message}`);
    }
  }

  console.log(`\nWorkflows Verified: ${passed}/${total} PASS`);
  if (passed !== total) {
    process.exit(1);
  }
}

testAll8Workflows();
