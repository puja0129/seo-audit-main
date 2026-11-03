const fs = require('fs');

function checkFilePort(fn) {
  if (!fs.existsSync(fn)) return;
  const content = fs.readFileSync(fn, 'utf8');
  const lines = content.split('\n');
  lines.forEach((l, i) => {
    if (l.includes('listen(') || l.includes('PORT =') || l.includes('BASE_URL =') || l.includes('PORT:')) {
      console.log(`${fn}:${i+1}: ${l.trim()}`);
    }
  });
}

checkFilePort('master_qa_audit.js');
checkFilePort('test_auth_and_regression.js');
checkFilePort('test_admin_and_user_flows.js');
checkFilePort('test_auth_audit_lock.js');
checkFilePort('test_qa_suite.js');
checkFilePort('test_traffic_analytics.js');

