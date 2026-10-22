/**
 * Security Test Server Harness
 * Starts the app on a random port for automated security tests.
 */
process.env.NODE_ENV = 'test';
const app = require('../server');
const http = require('http');
const server = http.createServer(app);
server.listen(0, '127.0.0.1', () => {
  const port = server.address().port;
  console.log('TEST_SERVER_PORT:' + port);
  process.on('message', (msg) => {
    if (msg === 'stop') { server.close(); process.exit(0); }
  });
});
