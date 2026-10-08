const http = require('http');

const ports = [5678, 5888, 5679, 5999];

ports.forEach(port => {
  const req = http.get(`http://127.0.0.1:${port}/`, res => {
    console.log(`Port ${port}: HTTP ${res.statusCode}`);
  });
  req.on('error', err => {
    console.log(`Port ${port}: ${err.code}`);
  });
  req.setTimeout(1500, () => req.destroy());
});
