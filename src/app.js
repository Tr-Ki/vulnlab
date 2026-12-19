// src/app.js
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const multer = require('multer');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-test-secret-key';
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.png', '.pdf']);
const DOMAIN_REGEX = /^[a-zA-Z0-9.-]+$/;

// Helper escape HTML cơ bản cho output encoding
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Helper chạy truy vấn sqlite3 dạng Promise
function dbAll(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });
}

function dbGet(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  });
}

function dbRun(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function createApp({ db, mode = process.env.APP_MODE || 'hardened' }) {
  const app = express();
  const isHardened = mode === 'hardened';

  app.use(express.json());

  // 1. Security Headers: chỉ bật helmet ở chế độ hardened
  if (isHardened) {
    app.use(helmet());
  }

  // 2. CORS: không dùng wildcard '*' kết hợp với credentials: true
  app.use(
    cors({
      origin: ['https://example.com', 'http://localhost:3000'],
      credentials: true,
    })
  );

  // Middleware xác thực JWT: luôn dùng jwt.verify() để kiểm tra chữ ký
  function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const token = authHeader.slice(7);
    try {
      req.user = jwt.verify(token, JWT_SECRET);
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid token signature' });
    }
  }

  // Middleware phân quyền admin
  function requireAdmin(req, res, next) {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    return next();
  }

  // Middleware kiểm tra CSRF token đơn giản (double-submit / header check) cho chế độ hardened
  function requireCsrf(req, res, next) {
    if (!isHardened) return next();
    const csrfHeader = req.headers['x-csrf-token'];
    const cookieHeader = req.headers.cookie || '';
    const match = cookieHeader.match(/(?:^|;\s*)csrf_token=([^;]+)/);
    const csrfCookie = match ? match[1] : null;

    if (!csrfHeader || !csrfCookie || csrfHeader !== csrfCookie) {
      return res.status(403).json({ error: 'Invalid or missing CSRF token' });
    }
    return next();
  }

  // Cấu hình multer lưu trong bộ nhớ và lọc theo allowlist phần mở rộng
  const upload = multer({
    storage: multer.memoryStorage(),
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return cb(new Error('INVALID_FILE_TYPE'));
      }
      return cb(null, true);
    },
  });

  // --- ROUTES ---

  // POST /api/auth/login
  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body || {};
    const user = await dbGet(db, 'SELECT * FROM users WHERE email = ?', [email]);
    if (!user || user.passwordHash !== `hash:${password}`) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, {
      expiresIn: '1h',
    });
    return res.status(200).json({ token });
  });

  // GET /api/orders/:id (kiểm tra quyền sở hữu)
  app.get('/api/orders/:id', requireAuth, async (req, res) => {
    const order = await dbGet(db, 'SELECT * FROM orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.userId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    return res.status(200).json({
      id: order.id,
      items: JSON.parse(order.items),
      total: order.total,
    });
  });

  // GET /api/products
  app.get('/api/products', async (req, res) => {
    const products = await dbAll(db, 'SELECT id, name, price FROM products');
    return res.status(200).json({ products });
  });

  // GET /api/products/search?q= (dùng parameterized query, không lộ lỗi DB)
  app.get('/api/products/search', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim();
      const products = await dbAll(
        db,
        'SELECT id, name, price FROM products WHERE name LIKE ?',
        [`%${q}%`]
      );
      return res.status(200).json({ products });
    } catch {
      return res.status(400).json({ error: 'Invalid search query' });
    }
  });

  // POST & GET /api/comments (escape nội dung trước khi trả về)
  app.post('/api/comments', requireAuth, async (req, res) => {
    const content = String(req.body?.content || '');
    if (!content) return res.status(400).json({ error: 'Content is required' });
    const result = await dbRun(
      db,
      'INSERT INTO comments (userId, content) VALUES (?, ?)',
      [req.user.id, content]
    );
    return res.status(201).json({ id: result.lastID });
  });

  app.get('/api/comments', async (req, res) => {
    const rows = await dbAll(db, 'SELECT id, userId, content FROM comments');
    const escaped = rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      content: escapeHtml(r.content),
    }));
    return res.status(200).json({ comments: escaped });
  });

  // GET /api/admin/users (yêu cầu role admin)
  app.get('/api/admin/users', requireAuth, requireAdmin, async (req, res) => {
    const users = await dbAll(db, 'SELECT id, name, email, role FROM users');
    return res.status(200).json({ users });
  });

  // POST /api/upload (chỉ chấp nhận .jpg, .png, .pdf)
  app.post('/api/upload', requireAuth, (req, res) => {
    upload.single('file')(req, res, (err) => {
      if (err || !req.file) {
        return res.status(400).json({ error: 'File type not allowed' });
      }
      return res.status(200).json({ filename: req.file.originalname });
    });
  });

  // POST /api/change-password (yêu cầu CSRF token ở chế độ hardened)
  app.post('/api/change-password', requireAuth, requireCsrf, async (req, res) => {
    const { newPassword } = req.body || {};
    if (!newPassword) return res.status(400).json({ error: 'Missing newPassword' });
    await dbRun(db, 'UPDATE users SET passwordHash = ? WHERE id = ?', [
      `hash:${newPassword}`,
      req.user.id,
    ]);
    return res.status(200).json({ updated: true });
  });

  // GET /api/profile (lọc DTO ở chế độ hardened; trả nguyên row ở chế độ baseline)
  app.get('/api/profile', requireAuth, async (req, res) => {
    const user = await dbGet(db, 'SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (!isHardened) {
      return res.status(200).json(user);
    }

    // Allowlist chỉ trả các field public
    return res.status(200).json({
      id: user.id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
    });
  });

  // GET /api/ping?domain= (validate domain nghiêm ngặt, không gọi shell command)
  app.get('/api/ping', (req, res) => {
    const domain = String(req.query.domain || '');
    if (!domain || !DOMAIN_REGEX.test(domain)) {
      return res.status(400).json({ error: 'Invalid domain format' });
    }
    return res.status(200).json({ domain, status: 'valid' });
  });

  return app;
}

module.exports = { createApp, JWT_SECRET };
