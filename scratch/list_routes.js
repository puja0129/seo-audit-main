const router = require('../routes/audit');
const routes = [];
router.stack.forEach(middleware => {
  if (middleware.route) {
    routes.push({
      path: middleware.route.path,
      methods: Object.keys(middleware.route.methods)
    });
  }
});
console.log('Routes in audit.js:', routes);
