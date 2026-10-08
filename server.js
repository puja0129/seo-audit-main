// Try loading optional dotenv
try { require('dotenv').config(); } catch {}
// Vortex Aziel Engine v2.0 - Phase B Benchmark checks active

const express = require('express');
const path = require('path');
const { initDatabase, getDbEngineLabel } = require('./database/init');
const { authMiddleware } = require('./services/authService');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize database
initDatabase();

// Optional Security & Performance middleware with graceful fallbacks
try {
  const helmet = require('helmet');
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-hashes'", "cdn.jsdelivr.net", "cdnjs.cloudflare.com"],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", "fonts.googleapis.com", "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "https:"],
        fontSrc: ["'self'", "fonts.gstatic.com", "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "data:", "https:"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "cdn.jsdelivr.net", "cdnjs.cloudflare.com", "https:"]
      }
    }
  }));
} catch {}

try { 
  const cors = require('cors'); 
  const isProd = process.env.NODE_ENV === 'production';
  let allowedOrigins = true;
  if (process.env.ALLOWED_ORIGINS) {
    allowedOrigins = process.env.ALLOWED_ORIGINS.split(',').map(s => s.trim());
  } else if (isProd && process.env.APP_URL && process.env.APP_URL !== 'http://localhost:3000') {
    allowedOrigins = [process.env.APP_URL];
  }
  const corsOptions = {
    origin: allowedOrigins,
    credentials: true
  };
  app.use(cors(corsOptions)); 
} catch {}
try { const compression = require('compression'); app.use(compression()); } catch {}
try { 
  const morgan = require('morgan'); 
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev')); 
} catch {}

// Cookie parser (required for HttpOnly device token cookies)
try {
  const cookieParser = require('cookie-parser');
  app.use(cookieParser());
} catch (e) {
  console.warn('cookie-parser not available — device cookie binding disabled:', e.message);
}

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Attach user session token if present
app.use(authMiddleware);

// Rate limiting (express-rate-limit)
try {
  const rateLimit = require('express-rate-limit');

  const isLocalOrTest = (req) => process.env.NODE_ENV === 'test' || req.ip === '127.0.0.1' || req.ip === '::1' || req.ip === '::ffff:127.0.0.1';

  // General API rate limit
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
    skip: isLocalOrTest,
    message: { error: 'Too many requests, please try again later.' }
  });
  app.use('/api/', apiLimiter);

  // Strict rate limit on audit creation (exempting admins & local/test)
  const crawlLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: process.env.NODE_ENV === 'test' ? 1000 : 25,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => isLocalOrTest(req) || (req.user && req.user.role === 'admin') || req.method !== 'POST',
    message: { error: 'Audit request limit reached. Please wait before launching another audit.' }
  });
  app.post('/api/audits', crawlLimiter);

  // Strict rate limit on auth endpoints (brute force prevention)
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => process.env.NODE_ENV === 'test' || isLocalOrTest(req),
    message: { error: 'Too many login attempts. Please wait 15 minutes before trying again.' }
  });
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);
} catch {}

app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html') || filePath.endsWith('.js') || filePath.endsWith('.css')) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
  }
}));

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/audits', require('./routes/audit'));
app.use('/api/pages', require('./routes/pages'));
app.use('/api/reports', require('./routes/report'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/content', require('./routes/content'));
app.use('/api/automation', require('./routes/automation'));
app.use('/api/growth', require('./routes/growth'));
app.use('/api/analytics', require('./routes/analytics'));

// Block direct public static report access
app.all('/reports/*', (req, res) => {
  res.status(404).json({ error: 'Report directory is not publicly accessible. Use /api/reports/download/:filename with authentication.' });
});

// Public status / health endpoint — safe, no sensitive data
app.get('/api/status', (req, res) => {
  res.json({
    status: 'ok',
    db_engine: getDbEngineLabel(),
    uptime_seconds: Math.floor(process.uptime())
  });
});

// 404 for unhandled API endpoints
app.all('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Catch-all: serve SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    console.error('Unhandled error:', err.message || 'Internal server error');
  } else {
    console.error('Unhandled error:', err);
  }
  res.status(500).json({ 
    error: 'Internal server error', 
    message: isProd ? 'An unexpected error occurred. Please contact support.' : (err.message || 'Internal server error') 
  });
});

if (require.main === module) {
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 SEO Audit Platform running at http://localhost:${PORT}`);
    console.log(`📊 Dashboard: http://localhost:${PORT}`);
    console.log(`🔧 API: http://localhost:${PORT}/api/audits`);
    console.log(`🗄️  Database engine: ${getDbEngineLabel()}`);
    console.log(`🔐 Admin: http://localhost:${PORT}/api/admin/users\n`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n❌ Error: Port ${PORT} is already in use by another process.`);
      console.error(`💡 Suggestion: Either stop the other process running on port ${PORT}, or start with another port:\n   PORT=${Number(PORT) + 1} npm run dev\n`);
    } else {
      console.error('Server startup error:', err.message);
    }
    process.exit(1);
  });

  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
}

module.exports = app;
