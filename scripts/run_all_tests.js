require('dotenv').config();
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const PORT = process.env.PORT || 3000;
const HOST = '127.0.0.1';

// Check if server is already running on port
function isServerRunning(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://${HOST}:${port}/api/settings`, (res) => {
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function waitForServer(port, maxAttempts = 30) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const interval = setInterval(async () => {
      attempts++;
      const running = await isServerRunning(port);
      if (running) {
        clearInterval(interval);
        resolve(true);
      } else if (attempts >= maxAttempts) {
        clearInterval(interval);
        reject(new Error(`Server failed to start on port ${port} within timeout`));
      }
    }, 500);
  });
}

function runScript(scriptPath) {
  return new Promise((resolve, reject) => {
    console.log(`\n========================================================================`);
    console.log(`  RUNNING TEST SUITE: ${path.basename(scriptPath)}`);
    console.log(`========================================================================\n`);

    const child = spawn('node', [scriptPath], {
      cwd: path.join(__dirname, '..'),
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'test' }
    });

    child.on('close', (code) => {
      if (code === 0) {
        console.log(`\n[SUITE PASSED] ${path.basename(scriptPath)} finished successfully.`);
        resolve();
      } else {
        console.error(`\n[SUITE FAILED] ${path.basename(scriptPath)} exited with code ${code}.`);
        reject(new Error(`Test script ${path.basename(scriptPath)} failed with exit code ${code}`));
      }
    });

    child.on('error', (err) => reject(err));
  });
}

async function main() {
  let serverProcess = null;
  const alreadyRunning = await isServerRunning(PORT);

  if (alreadyRunning) {
    console.log(`[INFO] Detected existing SEO Audit Platform running on port ${PORT}. Using running server.`);
  } else {
    console.log(`[INFO] Starting background SEO Audit Platform server on port ${PORT}...`);
    serverProcess = spawn('node', ['server.js'], {
      cwd: path.join(__dirname, '..'),
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_ENV: 'test', PORT: String(PORT) }
    });

    serverProcess.stdout.on('data', (data) => {
      const msg = data.toString();
      if (msg.includes('running at') || msg.includes('Database engine ready')) {
        // Output startup info cleanly
        process.stdout.write(msg);
      }
    });

    serverProcess.stderr.on('data', (data) => {
      process.stderr.write(data.toString());
    });

    try {
      await waitForServer(PORT);
      console.log(`[INFO] Server is healthy and responding on port ${PORT}.`);
    } catch (err) {
      console.error('[ERROR] Could not connect to test server:', err.message);
      if (serverProcess) serverProcess.kill();
      process.exit(1);
    }
  }

  const testFiles = [
    path.join(__dirname, '..', 'master_qa_audit.js'),
    path.join(__dirname, '..', 'test_auth_and_regression.js'),
    path.join(__dirname, '..', 'test_admin_and_user_flows.js'),
    path.join(__dirname, '..', 'test_auth_audit_lock.js'),
    path.join(__dirname, '..', 'test_qa_suite.js'),
    path.join(__dirname, '..', 'test_phase1_5_features.js'),
    path.join(__dirname, '..', 'test_traffic_analytics.js'),
    path.join(__dirname, 'test_global_footer.js'),
    path.join(__dirname, '..', 'test_phase_L_growth.js'),
    path.join(__dirname, '..', 'test_phase_O_automation.js'),
    path.join(__dirname, '..', 'test_n8n_integration.js'),
    path.join(__dirname, '..', 'test_report_access_protection.js')
  ];

  let failedSuites = 0;

  for (const file of testFiles) {
    try {
      await runScript(file);
    } catch (err) {
      failedSuites++;
      console.error(`Error in suite: ${err.message}`);
    }
    await new Promise(r => setTimeout(r, 800));
  }

  // Cleanup server process if we started it
  if (serverProcess) {
    console.log('\n[INFO] Stopping test server process...');
    serverProcess.kill();
  }

  console.log(`\n========================================================================`);
  console.log(`                   ALL TEST SUITES EXECUTION COMPLETED                 `);
  console.log(`========================================================================`);
  console.log(`Total Suites: ${testFiles.length}`);
  console.log(`Passed:       ${testFiles.length - failedSuites}`);
  console.log(`Failed:       ${failedSuites}`);
  console.log(`========================================================================\n`);

  if (failedSuites > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal test runner failure:', err);
  process.exit(1);
});
