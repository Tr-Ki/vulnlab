import crypto from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { hashPassword, verifyPassword } from './db/database.js';
import {
  MAX_UPLOAD_BYTES,
  constantTimeEqual,
  escapeHtml,
  isValidHostname,
  pickUserPublicFields,
  sanitizeFilename,
  validateUploadedFile,
} from './utils/security.js';

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
];

function parseBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

/**
 * Create a VulnLab Express application instance.
 * Does NOT call app.listen() so tests and server wrappers can mount it cleanly in memory.
 *
 * @param {object} options
 * @param {object} options.db - Database wrapper created by createDatabase()
 * @param {'baseline'|'hardened'} [options.mode] - Security posture mode
 * @param {string} [options.jwtSecret] - Signing secret (defaults to env or ephemeral random bytes)
 * @param {string[]} [options.allowedOrigins] - Allowed CORS origins for hardened mode
 */
export function createApp({
  db,
  mode = process.env.APP_MODE === 'baseline' ? 'baseline' : 'hardened',
  jwtSecret = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'),
  allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
} = {}) {
  if (!db) {
    throw new Error('createApp requires an initialized db instance.');
  }

  const normalizedMode = mode === 'baseline' ? 'baseline' : 'hardened';
  const isHardened = normalizedMode === 'hardened';
  const corsAllowlist =
    allowedOrigins.length > 0 ? allowedOrigins : DEFAULT_ALLOWED_ORIGINS;

  const app = express();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES },
  });

  app.locals.mode = normalizedMode;
  app.locals.jwtSecret = jwtSecret;

  // Transparent mode header for educational inspection
  app.use((req, res, next) => {
    res.setHeader('X-VulnLab-Mode', normalizedMode);
    next();
  });

  // ---------------------------------------------------------------------------
  // Issue 07: HTTP Security Headers
  // Baseline: no helmet() and keeps Express default X-Powered-By
  // Hardened: enables helmet() and hides Express fingerprint
  // ---------------------------------------------------------------------------
  if (isHardened) {
    app.disable('x-powered-by');
    app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", 'data:'],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            frameAncestors: ["'self'"],
          },
        },
        crossOriginResourcePolicy: { policy: 'same-origin' },
      })
    );
  } else {
    app.enable('x-powered-by');
  }

  // ---------------------------------------------------------------------------
  // Issue 09: CORS Configuration
  // Baseline: wildcard origin + credentials: true (misconfiguration)
  // Hardened: explicit origin allowlist, Vary: Origin, never '*' + credentials
  // ---------------------------------------------------------------------------
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (!isHardened) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
      return next();
    }

    if (origin && corsAllowlist.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      return origin && corsAllowlist.includes(origin)
        ? res.sendStatus(204)
        : res.status(403).json({ error: 'CORS origin not allowed.' });
    }
    return next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());

  // Helper middleware: verifies JWT signature cleanly (isolates routes 02, 04, 06, 08)
  function requireVerifiedAuth(req, res, next) {
    const token = parseBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication token required.' });
    }
    try {
      const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
      req.user = payload;
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
  }

  // Convenience login route using scrypt verification + signed HS256 JWT
  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username and password are required.' });
    }
    const user = db.get('SELECT * FROM users WHERE username = ?', [username.trim()]);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    const token = jwt.sign(
      { sub: user.id, id: user.id, username: user.username, role: user.role },
      jwtSecret,
      { algorithm: 'HS256', expiresIn: '2h' }
    );
    return res.json({
      token,
      user: pickUserPublicFields(user),
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 01: SQL Injection / Parameterized Query (Product Search)
  // ---------------------------------------------------------------------------
  app.get('/api/products/search', (req, res) => {
    const q = String(req.query.q ?? '');
    if (!isHardened) {
      // Intentionally unparameterized query on isolated in-memory products table
      const unsafeSql = `SELECT id, name, category, price, stock, sku FROM products WHERE name LIKE '%${q}%' OR category LIKE '%${q}%'`;
      try {
        const products = db.rawQuery(unsafeSql);
        return res.json({
          mode: normalizedMode,
          query: q,
          parameterized: false,
          products,
        });
      } catch (err) {
        return res.status(500).json({
          mode: normalizedMode,
          error: 'SQL syntax error triggered by unparameterized query.',
          detail: String(err?.message || err),
        });
      }
    }

    const pattern = `%${q.trim()}%`;
    const products = db.all(
      'SELECT id, name, category, price, stock, sku FROM products WHERE name LIKE ? OR category LIKE ?',
      [pattern, pattern]
    );
    return res.json({
      mode: normalizedMode,
      query: q,
      parameterized: true,
      products,
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 02: Broken Object Level Authorization / IDOR (Orders)
  // ---------------------------------------------------------------------------
  app.get('/api/orders/:id', requireVerifiedAuth, (req, res) => {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ error: 'Invalid order ID.' });
    }
    const order = db.get('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    if (isHardened && order.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({
        mode: normalizedMode,
        error: 'Forbidden: you do not own this order.',
      });
    }

    return res.json({
      mode: normalizedMode,
      ownershipEnforced: isHardened,
      order,
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 03: Cross-Site Scripting (XSS) / Output Encoding (Comments)
  // ---------------------------------------------------------------------------
  app.get('/api/comments', (req, res) => {
    const rows = db.all('SELECT id, author, body, created_at FROM comments ORDER BY id DESC');
    const comments = rows.map((c) => {
      const safeAuthor = isHardened ? escapeHtml(c.author) : c.author;
      const safeBody = isHardened ? escapeHtml(c.body) : c.body;
      return {
        ...c,
        escaped: isHardened,
        renderedHtml: `<article><strong>${safeAuthor}</strong>: ${safeBody}</article>`,
      };
    });
    return res.json({ mode: normalizedMode, comments });
  });

  app.post('/api/comments', (req, res) => {
    const author = String(req.body?.author ?? 'anonymous').trim().slice(0, 60) || 'anonymous';
    const body = String(req.body?.body ?? '').trim().slice(0, 500);
    if (!body) {
      return res.status(400).json({ error: 'Comment body is required.' });
    }
    const createdAt = new Date().toISOString();
    db.run('INSERT INTO comments (author, body, created_at) VALUES (?, ?, ?)', [
      author,
      body,
      createdAt,
    ]);
    const saved = db.get(
      'SELECT id, author, body, created_at FROM comments ORDER BY id DESC LIMIT 1'
    );
    const renderedAuthor = isHardened ? escapeHtml(saved.author) : saved.author;
    const renderedBody = isHardened ? escapeHtml(saved.body) : saved.body;

    return res.status(201).json({
      mode: normalizedMode,
      escaped: isHardened,
      comment: saved,
      renderedHtml: `<article><strong>${renderedAuthor}</strong>: ${renderedBody}</article>`,
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 04: Missing API Role Check (Admin Users Endpoint)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/users', requireVerifiedAuth, (req, res) => {
    if (isHardened && req.user.role !== 'admin') {
      return res.status(403).json({
        mode: normalizedMode,
        error: 'Forbidden: admin role required.',
      });
    }
    const users = db
      .all('SELECT id, username, email, role, created_at FROM users ORDER BY id ASC')
      .map(pickUserPublicFields);
    return res.json({
      mode: normalizedMode,
      rbacEnforced: isHardened,
      users,
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 05: Unrestricted File Upload (Whitelist + MIME + Magic Bytes)
  // Stored in memory only (never written to disk).
  // ---------------------------------------------------------------------------
  app.post('/api/upload', upload.single('file'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a file under field name "file".' });
    }

    if (isHardened) {
      const check = validateUploadedFile(req.file);
      if (!check.ok) {
        return res.status(400).json({
          mode: normalizedMode,
          whitelistEnforced: true,
          error: check.reason,
        });
      }
      db.run(
        'INSERT INTO uploads_meta (filename, mime_type, size_bytes, accepted_mode, created_at) VALUES (?, ?, ?, ?, ?)',
        [check.safeName, req.file.mimetype, req.file.size, normalizedMode, new Date().toISOString()]
      );
      return res.status(201).json({
        mode: normalizedMode,
        whitelistEnforced: true,
        accepted: true,
        file: {
          filename: check.safeName,
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
        },
      });
    }

    // Baseline: accepts any extension/content without allowlist checks
    const safeDisplay = sanitizeFilename(req.file.originalname);
    db.run(
      'INSERT INTO uploads_meta (filename, mime_type, size_bytes, accepted_mode, created_at) VALUES (?, ?, ?, ?, ?)',
      [safeDisplay, req.file.mimetype, req.file.size, normalizedMode, new Date().toISOString()]
    );
    return res.status(201).json({
      mode: normalizedMode,
      whitelistEnforced: false,
      accepted: true,
      file: {
        filename: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
      },
      warning: 'Baseline mode accepted file without extension, MIME, or magic-byte validation.',
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 06: CSRF Protection (Double-Submit Cookie + Header on Password Change)
  // ---------------------------------------------------------------------------
  app.get('/api/auth/csrf-token', (req, res) => {
    const token = crypto.randomBytes(24).toString('hex');
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie('csrf_token', token, {
      httpOnly: false,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      path: '/',
    });
    return res.json({ mode: normalizedMode, csrfToken: token });
  });

  app.post('/api/account/password', requireVerifiedAuth, (req, res) => {
    const newPassword = String(req.body?.newPassword ?? '');
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }

    if (isHardened) {
      const cookieToken = req.cookies?.csrf_token;
      const headerToken = req.headers['x-csrf-token'];
      if (
        typeof cookieToken !== 'string' ||
        typeof headerToken !== 'string' ||
        !constantTimeEqual(cookieToken, headerToken)
      ) {
        return res.status(403).json({
          mode: normalizedMode,
          csrfEnforced: true,
          error: 'Forbidden: missing or mismatched CSRF token.',
        });
      }
    }

    const updatedHash = hashPassword(newPassword);
    db.run('UPDATE users SET password_hash = ? WHERE id = ?', [updatedHash, req.user.id]);
    return res.json({
      mode: normalizedMode,
      csrfEnforced: isHardened,
      message: 'Password updated successfully.',
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 07: Security Headers Probe Endpoint
  // ---------------------------------------------------------------------------
  app.get('/api/health/headers', (req, res) => {
    return res.json({
      status: 'ok',
      mode: normalizedMode,
      helmetEnabled: isHardened,
      note: 'Inspect response headers (x-content-type-options, content-security-policy, strict-transport-security, x-powered-by).',
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 08: Excessive Data Exposure (User Profile Field Filtering)
  // ---------------------------------------------------------------------------
  app.get('/api/users/profile', requireVerifiedAuth, (req, res) => {
    const row = db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (!row) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (!isHardened) {
      return res.json({
        mode: normalizedMode,
        fieldAllowlist: false,
        user: row,
      });
    }
    return res.json({
      mode: normalizedMode,
      fieldAllowlist: true,
      user: pickUserPublicFields(row),
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 09: CORS Misconfiguration Probe Endpoint
  // ---------------------------------------------------------------------------
  app.get('/api/cors-check', (req, res) => {
    const origin = req.headers.origin || null;
    if (isHardened && origin && !corsAllowlist.includes(origin)) {
      return res.status(403).json({
        mode: normalizedMode,
        corsAllowlistEnforced: true,
        origin,
        error: 'Origin is not permitted by CORS policy.',
      });
    }
    return res.json({
      mode: normalizedMode,
      corsAllowlistEnforced: isHardened,
      requestOrigin: origin,
      allowOriginHeader: res.getHeader('Access-Control-Allow-Origin') || null,
      allowCredentialsHeader: res.getHeader('Access-Control-Allow-Credentials') || null,
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 10: Command Injection Pattern (Domain Check)
  // NEVER invokes any shell command in either mode.
  // ---------------------------------------------------------------------------
  app.get('/api/network/domain-check', (req, res) => {
    const domain = String(req.query.domain ?? '').trim();
    if (!domain) {
      return res.status(400).json({ error: 'Query parameter "domain" is required.' });
    }

    if (!isHardened) {
      // Safe educational simulation: demonstrates missing validation WITHOUT invoking child_process
      const hasMetachar = /[;&|`$<>()\n\r]/.test(domain);
      return res.json({
        mode: normalizedMode,
        validated: false,
        shellSafe: false,
        domain,
        simulatedCommand: `nslookup ${domain}`,
        warning: hasMetachar
          ? 'Unvalidated shell metacharacters accepted into command template (simulation only; no OS command executed).'
          : 'Input was not validated against a strict hostname allowlist.',
      });
    }

    if (!isValidHostname(domain)) {
      return res.status(400).json({
        mode: normalizedMode,
        validated: true,
        shellSafe: true,
        error: 'Invalid hostname. Only strict RFC-1035 domain names are permitted.',
      });
    }

    return res.json({
      mode: normalizedMode,
      validated: true,
      shellSafe: true,
      domain,
      status: 'valid_hostname',
      method: 'RFC-1035 regex validation (zero shell invocation)',
    });
  });

  // ---------------------------------------------------------------------------
  // Issue 11: Improper JWT Verification (jwt.decode vs jwt.verify)
  // ---------------------------------------------------------------------------
  app.get('/api/auth/whoami', (req, res) => {
    const token = parseBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Bearer token required.' });
    }

    if (!isHardened) {
      const decoded = jwt.decode(token);
      if (!decoded || typeof decoded !== 'object') {
        return res.status(401).json({ error: 'Malformed token.' });
      }
      return res.json({
        mode: normalizedMode,
        signatureVerified: false,
        user: decoded,
        warning: 'Baseline mode used jwt.decode() without verifying the cryptographic signature.',
      });
    }

    try {
      const verified = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
      return res.json({
        mode: normalizedMode,
        signatureVerified: true,
        user: verified,
      });
    } catch {
      return res.status(401).json({
        mode: normalizedMode,
        signatureVerified: true,
        error: 'Unauthorized: invalid or tampered JWT signature.',
      });
    }
  });

  // Multer / unexpected error handler (no stack trace leaks in hardened mode)
  app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: err.message });
    }
    if (res.headersSent) return next(err);
    return res.status(500).json({
      error: isHardened ? 'Internal server error.' : String(err?.message || err),
    });
  });

  return app;
}
