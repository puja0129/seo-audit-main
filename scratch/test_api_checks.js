const http = require('http');

http.get('http://localhost:3000/api/audits/bafdec0e-e244-4bb8-bf79-5397c3a306ce/checks', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    console.log('Checks Endpoint Status:', res.statusCode);
    try {
      const json = JSON.parse(data);
      console.log('Success:', json.success);
      console.log('Audit ID:', json.auditId);
      console.log('Total checks:', json.checks ? json.checks.length : 0);
      console.log('Summary:', json.summary);
      console.log('Categories:', Object.keys(json.categories || {}));
      if (json.checks && json.checks.length > 0) {
        console.log('Sample check [0]:', {
          code: json.checks[0].check_code,
          name: json.checks[0].name,
          category: json.checks[0].category,
          status: json.checks[0].status,
          severity: json.checks[0].severity,
          actual: json.checks[0].actual_value,
          expected: json.checks[0].expected_value
        });
      }
    } catch (e) {
      console.log('Parse error:', e.message, data.slice(0, 300));
    }
  });
}).on('error', err => console.error('Request error:', err.message));
