import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { createDatabase, seedDatabase } from '../../src/db/database.js';

/**
 * Initialize an isolated in-memory SQLite database seeded with:
 * - User A (alice, role: user)
 * - User B (bob, role: user)
 * - Admin user (admin, role: admin)
 * - Order #101 belonging to User B
 * - Valid HS256 JWT tokens signed with a per-test random secret
 * - Forged JWT token signed with an untrusted secret for signature tests
 */
export async function createSeededContext() {
  const jwtSecret = crypto.randomBytes(32).toString('hex');
  const attackerSecret = crypto.randomBytes(32).toString('hex');

  const db = await createDatabase();
  const seeded = seedDatabase(db, {
    passwordA: 'AlicePass!2026',
    passwordB: 'BobPass!2026',
    passwordAdmin: 'AdminPass!2026',
  });

  const signUser = (user) =>
    jwt.sign(
      { sub: user.id, id: user.id, username: user.username, role: user.role },
      jwtSecret,
      { algorithm: 'HS256', expiresIn: '1h' }
    );

  const tokenA = signUser(seeded.userA);
  const tokenB = signUser(seeded.userB);
  const tokenAdmin = signUser(seeded.adminUser);

  const forgedAdminToken = jwt.sign(
    { sub: 999, id: 999, username: 'spoofed-admin', role: 'admin' },
    attackerSecret,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  // Build an unsigned alg:none token for signature verification testing
  const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const nonePayload = Buffer.from(
    JSON.stringify({ sub: 999, id: 999, username: 'unsigned-admin', role: 'admin' })
  ).toString('base64url');
  const unsignedToken = `${noneHeader}.${nonePayload}.`;

  return {
    db,
    jwtSecret,
    ...seeded,
    tokenA,
    tokenB,
    tokenAdmin,
    forgedAdminToken,
    unsignedToken,
    allowedOrigins: ['http://localhost:3000', 'http://127.0.0.1:3000'],
  };
}
