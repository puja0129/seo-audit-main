const net = require('net');
const s = net.createServer();
s.once('error', (e) => console.log('Port 3000 status: In use or error: ' + e.message));
s.once('listening', () => { console.log('Port 3000 is free'); s.close(); });
s.listen(3000, '127.0.0.1');
