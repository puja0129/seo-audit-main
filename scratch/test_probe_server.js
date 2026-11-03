const http = require('http');
const { app } = require('../server');

const server = app.listen(3005, '127.0.0.1', () => {
  console.log('Server started on 3005');
  http.get('http://127.0.0.1:3005/api/settings', (res) => {
    console.log('Status code:', res.statusCode);
    server.close(() => {
      console.log('Server closed');
    });
  }).on('error', (err) => {
    console.error('Request error:', err);
    server.close();
  });
});

