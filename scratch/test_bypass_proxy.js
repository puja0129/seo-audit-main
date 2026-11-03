process.env.NO_PROXY = '127.0.0.1,localhost';
process.env.no_proxy = '127.0.0.1,localhost';

const http = require('http');
const app = require('../server');

const server = app.listen(3002, '127.0.0.1', () => {
  console.log('Server started on 3002');
  const req = http.get('http://127.0.0.1:3002/api/settings', (res) => {
    console.log('Response status code:', res.statusCode);
    server.close(() => console.log('Server closed successfully'));
  });
  req.on('error', (err) => {
    console.error('Request failed:', err);
    server.close();
  });
});

