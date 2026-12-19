// src/server.js
// Entry point thực sự khi chạy app (docker, npm start). Supertest KHÔNG dùng file này —
// nó import trực tiếp createApp() từ src/app.js và gọi request(app) trong bộ nhớ,
// không mở cổng mạng thật.
const sqlite3 = require('sqlite3').verbose();
const { createApp } = require('./app');

const PORT = process.env.PORT || 3000;
const MODE = process.env.APP_MODE || 'hardened';

// Dùng DB in-memory cho mục đích demo. Không dùng file DB thật trong dự án này.
const db = new sqlite3.Database(':memory:');

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

async function seedDemoData() {
  await run(`CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    avatar TEXT,
    role TEXT NOT NULL,
    passwordHash TEXT NOT NULL,
    internalNotes TEXT,
    _internalFlag TEXT
  )`);
  await run(`CREATE TABLE orders (
    id TEXT PRIMARY KEY,
    userId INTEGER NOT NULL,
    items TEXT NOT NULL,
    total REAL NOT NULL
  )`);
  await run(`CREATE TABLE products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price REAL NOT NULL
  )`);
  await run(`CREATE TABLE comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL,
    content TEXT NOT NULL
  )`);

  await run(
    `INSERT INTO users (name, email, avatar, role, passwordHash, internalNotes, _internalFlag)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['Demo Admin', 'admin@example.com', '/avatars/admin.png', 'admin', 'hash:admin-pass', 'admin-note', 'internal-admin']
  );
  const demoUser = await run(
    `INSERT INTO users (name, email, avatar, role, passwordHash, internalNotes, _internalFlag)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['Demo User', 'user@example.com', '/avatars/user.png', 'user', 'hash:user-pass', 'user-note', 'internal-user']
  );
  await run(
    `INSERT INTO orders (id, userId, items, total) VALUES (?, ?, ?, ?)`,
    ['order-demo-1', demoUser.lastID, JSON.stringify([{ sku: 'DEMO-1', qty: 1 }]), 19.99]
  );
  await run(`INSERT INTO products (name, price) VALUES (?, ?)`, ["O'Brien Handbook", 29.99]);
}

(async () => {
  await seedDemoData();
  const app = createApp({ db, mode: MODE });
  app.listen(PORT, () => {
    console.log(`vulnlab running in "${MODE}" mode at http://localhost:${PORT}`);
    console.log('Demo accounts: admin@example.com / user@example.com (password: see seed data)');
  });
})();
