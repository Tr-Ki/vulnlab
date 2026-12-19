// tests/helpers/seed.js
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../src/app');

function run(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

async function createSeededDb() {
  const db = new sqlite3.Database(':memory:');

  await run(
    db,
    `CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      avatar TEXT,
      role TEXT NOT NULL,
      passwordHash TEXT NOT NULL,
      internalNotes TEXT,
      _internalFlag TEXT
    )`
  );

  await run(
    db,
    `CREATE TABLE orders (
      id TEXT PRIMARY KEY,
      userId INTEGER NOT NULL,
      items TEXT NOT NULL,
      total REAL NOT NULL
    )`
  );

  await run(
    db,
    `CREATE TABLE products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      price REAL NOT NULL
    )`
  );

  await run(
    db,
    `CREATE TABLE comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      content TEXT NOT NULL
    )`
  );

  // Tạo User A (user thường) và User B
  const userA = await run(
    db,
    `INSERT INTO users (name, email, avatar, role, passwordHash, internalNotes, _internalFlag)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['User A', 'usera@example.com', '/avatars/a.png', 'user', 'hash:old-password-123', 'vip-note', 'internal-1']
  );

  const userB = await run(
    db,
    `INSERT INTO users (name, email, avatar, role, passwordHash, internalNotes, _internalFlag)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['User B', 'userb@example.com', '/avatars/b.png', 'user', 'hash:secret-b', 'note-b', 'internal-2']
  );

  // Tạo 1 đơn hàng thuộc User B
  const userBOrderId = 'order-b-1001';
  await run(
    db,
    `INSERT INTO orders (id, userId, items, total) VALUES (?, ?, ?, ?)`,
    [userBOrderId, userB.lastID, JSON.stringify([{ sku: 'BOOK-1', qty: 1 }]), 49.99]
  );

  // Tạo sản phẩm mẫu
  await run(db, `INSERT INTO products (name, price) VALUES (?, ?)`, ["O'Brien Handbook", 29.99]);

  // Sinh JWT hợp lệ cho User A
  const userAToken = jwt.sign(
    { id: userA.lastID, email: 'usera@example.com', role: 'user' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  return {
    db,
    userAId: userA.lastID,
    userBId: userB.lastID,
    userBOrderId,
    userAToken,
    close: () => new Promise((resolve) => db.close(() => resolve())),
  };
}

module.exports = { createSeededDb };
