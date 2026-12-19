import crypto from 'node:crypto';
import initSqlJs from 'sql.js';

let sqlJsPromise;

async function getSqlJs() {
  if (!sqlJsPromise) {
    sqlJsPromise = initSqlJs();
  }
  return sqlJsPromise;
}

/**
 * Hash a password with Node's built-in scrypt and a per-password random salt.
 * @param {string} password
 * @returns {string}
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify a plaintext password against a stored scrypt hash using constant-time equality.
 * @param {string} password
 * @param {string} storedHash
 * @returns {boolean}
 */
export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

/**
 * Create a lightweight wrapper around an in-memory SQLite (sql.js) database.
 * Uses pure WebAssembly SQLite so it runs identically on Windows, macOS, Linux, and Docker node:20-slim.
 */
export async function createDatabase() {
  const SQL = await getSqlJs();
  const rawDb = new SQL.Database();

  const db = {
    exec(sql) {
      rawDb.exec(sql);
    },
    run(sql, params = []) {
      const stmt = rawDb.prepare(sql);
      try {
        stmt.bind(params);
        stmt.step();
      } finally {
        stmt.free();
      }
    },
    get(sql, params = []) {
      const stmt = rawDb.prepare(sql);
      try {
        stmt.bind(params);
        if (stmt.step()) {
          return stmt.getAsObject();
        }
        return null;
      } finally {
        stmt.free();
      }
    },
    all(sql, params = []) {
      const stmt = rawDb.prepare(sql);
      const rows = [];
      try {
        stmt.bind(params);
        while (stmt.step()) {
          rows.push(stmt.getAsObject());
        }
        return rows;
      } finally {
        stmt.free();
      }
    },
    /**
     * Intentionally unparameterized query helper used ONLY in APP_MODE=baseline
     * for the educational SQL injection demonstration on the isolated in-memory products table.
     */
    rawQuery(sql) {
      const resultSets = rawDb.exec(sql);
      if (!resultSets.length) return [];
      const { columns, values } = resultSets[0];
      return values.map((row) => {
        const obj = {};
        columns.forEach((col, i) => {
          obj[col] = row[i];
        });
        return obj;
      });
    },
    close() {
      rawDb.close();
    },
  };

  return db;
}

/**
 * Create schema and seed deterministic demo records for VulnLab.
 * Passwords can be overridden (used by test seed helpers).
 */
export function seedDatabase(db, options = {}) {
  const demoPassword =
    options.demoPassword ||
    process.env.DEMO_SEED_PASSWORD ||
    crypto.randomBytes(12).toString('hex');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      password_hash TEXT NOT NULL,
      internal_notes TEXT DEFAULT '',
      reset_token TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      stock INTEGER NOT NULL,
      sku TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_summary TEXT NOT NULL,
      total_amount REAL NOT NULL,
      shipping_address TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS uploads_meta (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      accepted_mode TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const now = '2026-12-01T09:00:00.000Z';
  const pwHashA = hashPassword(options.passwordA || demoPassword);
  const pwHashB = hashPassword(options.passwordB || demoPassword);
  const pwHashAdmin = hashPassword(options.passwordAdmin || demoPassword);

  db.run(
    `INSERT INTO users (id, username, email, role, password_hash, internal_notes, reset_token, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      1,
      'alice',
      'alice@vulnlab.local',
      'user',
      pwHashA,
      'Demo customer account A (internal billing tier: standard)',
      `rst_${crypto.randomBytes(8).toString('hex')}`,
      now,
    ]
  );

  db.run(
    `INSERT INTO users (id, username, email, role, password_hash, internal_notes, reset_token, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      2,
      'bob',
      'bob@vulnlab.local',
      'user',
      pwHashB,
      'Demo customer account B (VIP shipping note: leave at front desk)',
      `rst_${crypto.randomBytes(8).toString('hex')}`,
      now,
    ]
  );

  db.run(
    `INSERT INTO users (id, username, email, role, password_hash, internal_notes, reset_token, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      3,
      'admin',
      'admin@vulnlab.local',
      'admin',
      pwHashAdmin,
      'System administrator demo record',
      null,
      now,
    ]
  );

  const products = [
    ['Mechanical Keyboard Pro', 'Peripherals', 149.0, 24, 'SKU-KB-001'],
    ['USB-C Hardware Security Key', 'Security', 65.0, 50, 'SKU-SK-002'],
    ['Privacy Screen Filter 27"', 'Accessories', 42.5, 31, 'SKU-PF-003'],
    ['Encrypted NVMe Enclosure', 'Storage', 89.0, 14, 'SKU-EN-004'],
    ['Ergonomic Vertical Mouse', 'Peripherals', 79.0, 19, 'SKU-MS-005'],
  ];

  for (const [name, category, price, stock, sku] of products) {
    db.run(
      'INSERT INTO products (name, category, price, stock, sku) VALUES (?, ?, ?, ?, ?)',
      [name, category, price, stock, sku]
    );
  }

  db.run(
    `INSERT INTO orders (id, user_id, item_summary, total_amount, shipping_address, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [101, 2, 'USB-C Hardware Security Key x2', 130.0, '742 Demo Lane, District 1 (Bob private)', 'Shipped', now]
  );

  db.run(
    `INSERT INTO orders (id, user_id, item_summary, total_amount, shipping_address, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [102, 1, 'Mechanical Keyboard Pro x1', 149.0, '108 Sample Street, District 3 (Alice)', 'Processing', now]
  );

  db.run(
    'INSERT INTO comments (author, body, created_at) VALUES (?, ?, ?)',
    ['alice', 'Great lab guide for testing OWASP Top 10 controls locally.', now]
  );

  return {
    userA: db.get('SELECT * FROM users WHERE id = 1'),
    userB: db.get('SELECT * FROM users WHERE id = 2'),
    adminUser: db.get('SELECT * FROM users WHERE id = 3'),
    orderOfUserB: db.get('SELECT * FROM orders WHERE id = 101'),
    orderOfUserA: db.get('SELECT * FROM orders WHERE id = 102'),
  };
}
