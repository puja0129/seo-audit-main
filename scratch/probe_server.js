const http = require('http');

const req = http.get('http://127.0.0.1:3000/api/status', (res) => {
  console.log('HTTP Status:', res.statusCode);
  let body = '';
  res.on('data', chunk => body += chunk);
  res.on('end', () => {
    console.log('Response body:', body);
  });
});

req.on('error', (err) => {
  console.log('Error connecting to server:', err.message);
});

