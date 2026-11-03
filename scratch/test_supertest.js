const request = require('supertest');
const app = require('../server');

request(app)
  .get('/api/settings')
  .expect(200)
  .end((err, res) => {
    if (err) {
      console.error('Supertest error:', err);
    } else {
      console.log('Supertest success! Status:', res.status, 'AppName:', res.body.app_name);
    }
  });

