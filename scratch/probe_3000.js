const http = require('http');

const req = http.get('http://127.0.0.1:3000/api/settings', (res) => {
  console.log('Response status:', res.statusCode);
});
req.on('error', (err) => {
  console.log('Error connecting to 127.0.0.1:3000:', err.code, err.message);
});
req.setTimeout(1000, () => {
  console.log('Timed out');
  req.destroy();
});

