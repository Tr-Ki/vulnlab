import request from 'supertest';
import { createApp } from '../src/app.js';
import { createSeededContext } from './helpers/seed.js';

const APP_MODE = process.env.APP_MODE === 'baseline' ? 'baseline' : 'hardened';

let ctx;
let app;

beforeEach(async () => {
  ctx = await createSeededContext();
  app = createApp({
    db: ctx.db,
    mode: APP_MODE,
    jwtSecret: ctx.jwtSecret,
    allowedOrigins: ctx.allowedOrigins,
  });
});

afterEach(() => {
  if (ctx?.db) {
    ctx.db.close();
  }
});

describe('01. SQL Injection — Product Search', () => {
  test('treats SQL injection payload as literal search text (returns 0 rows)', async () => {
    const res = await request(app)
      .get('/api/products/search')
      .query({ q: "' OR '1'='1" });

    expect(res.status).toBe(200);
    expect(res.body.parameterized).toBe(true);
    expect(Array.isArray(res.body.products)).toBe(true);
    expect(res.body.products).toHaveLength(0);
  });

  test('still returns matching catalog items for benign queries', async () => {
    const res = await request(app)
      .get('/api/products/search')
      .query({ q: 'Keyboard' });

    expect(res.status).toBe(200);
    expect(res.body.products.length).toBeGreaterThanOrEqual(1);
    expect(res.body.products[0].name).toContain('Keyboard');
  });
});

describe('02. IDOR — Order Ownership Check', () => {
  test('blocks user A from viewing order #101 owned by user B', async () => {
    const res = await request(app)
      .get(`/api/orders/${ctx.orderOfUserB.id}`)
      .set('Authorization', `Bearer ${ctx.tokenA}`);

    expect(res.status).toBe(403);
    expect(res.body.order).toBeUndefined();
  });

  test('allows user B to view their own order #101', async () => {
    const res = await request(app)
      .get(`/api/orders/${ctx.orderOfUserB.id}`)
      .set('Authorization', `Bearer ${ctx.tokenB}`);

    expect(res.status).toBe(200);
    expect(res.body.order.id).toBe(ctx.orderOfUserB.id);
    expect(res.body.order.user_id).toBe(ctx.userB.id);
  });
});

describe('03. XSS — Comment Output Encoding', () => {
  test('escapes HTML tags when rendering submitted comment content', async () => {
    const payload = '<script>alert("xss")</script><b>hello</b>';
    const res = await request(app)
      .post('/api/comments')
      .send({ author: 'alice', body: payload });

    expect(res.status).toBe(201);
    expect(res.body.escaped).toBe(true);
    expect(res.body.renderedHtml).not.toContain('<script>');
    expect(res.body.renderedHtml).toContain('&lt;script&gt;');
  });
});

describe('04. Missing Role Check — Admin Endpoint RBAC', () => {
  test('rejects standard user A from accessing admin users endpoint', async () => {
    const res = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${ctx.tokenA}`);

    expect(res.status).toBe(403);
    expect(res.body.users).toBeUndefined();
  });

  test('allows admin user to access admin users endpoint', async () => {
    const res = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${ctx.tokenAdmin}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.users)).toBe(true);
    expect(res.body.users.length).toBeGreaterThanOrEqual(3);
  });
});

describe('05. File Upload — Strict Type Allowlist', () => {
  test('rejects disallowed executable extension (.php)', async () => {
    const res = await request(app)
      .post('/api/upload')
      .attach('file', Buffer.from('<?php echo 1; ?>'), {
        filename: 'shell.php',
        contentType: 'application/x-php',
      });

    expect(res.status).toBe(400);
    expect(res.body.whitelistEnforced).toBe(true);
    expect(res.body.accepted).toBeUndefined();
  });

  test('accepts valid plain text upload matching allowlist', async () => {
    const res = await request(app)
      .post('/api/upload')
      .attach('file', Buffer.from('VulnLab sample notes'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });

    expect(res.status).toBe(201);
    expect(res.body.accepted).toBe(true);
  });
});

describe('06. CSRF — Password Change Token Verification', () => {
  test('rejects password change request without matching CSRF cookie and header', async () => {
    const res = await request(app)
      .post('/api/account/password')
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .send({ newPassword: 'UpdatedPassword!2026' });

    expect(res.status).toBe(403);
    expect(res.body.csrfEnforced).toBe(true);
  });

  test('accepts password change when CSRF cookie matches X-CSRF-Token header', async () => {
    const tokenRes = await request(app).get('/api/auth/csrf-token');
    const cookies = tokenRes.headers['set-cookie'];
    const csrfToken = tokenRes.body.csrfToken;

    const res = await request(app)
      .post('/api/account/password')
      .set('Authorization', `Bearer ${ctx.tokenA}`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ newPassword: 'UpdatedPassword!2026' });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/updated/i);
  });
});

describe('07. HTTP Security Headers — Helmet Configuration', () => {
  test('emits nosniff, CSP, and removes X-Powered-By header', async () => {
    const res = await request(app).get('/api/health/headers');

    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('08. Excessive Data Exposure — Profile Field Filtering', () => {
  test('omits password_hash, reset_token, and internal_notes from user profile response', async () => {
    const res = await request(app)
      .get('/api/users/profile')
      .set('Authorization', `Bearer ${ctx.tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('alice');
    expect(res.body.user.password_hash).toBeUndefined();
    expect(res.body.user.reset_token).toBeUndefined();
    expect(res.body.user.internal_notes).toBeUndefined();
  });
});

describe('09. CORS Misconfiguration — Wildcard & Credentials', () => {
  test('never returns wildcard origin alongside Access-Control-Allow-Credentials: true', async () => {
    const res = await request(app)
      .get('/api/cors-check')
      .set('Origin', 'https://evil.example');

    const allowOrigin = res.headers['access-control-allow-origin'];
    const allowCreds = res.headers['access-control-allow-credentials'];
    expect(allowOrigin === '*' && allowCreds === 'true').toBe(false);
    expect(res.status).toBe(403);
  });

  test('permits explicitly allowlisted origin without wildcard', async () => {
    const allowed = ctx.allowedOrigins[0];
    const res = await request(app)
      .get('/api/cors-check')
      .set('Origin', allowed);

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(allowed);
  });
});

describe('10. Command Injection Pattern — Strict Hostname Validation', () => {
  test('rejects domain input containing shell metacharacters', async () => {
    const res = await request(app)
      .get('/api/network/domain-check')
      .query({ domain: 'example.com; whoami' });

    expect(res.status).toBe(400);
    expect(res.body.shellSafe).toBe(true);
    expect(res.body.simulatedCommand).toBeUndefined();
  });

  test('accepts strictly valid RFC-1035 hostname without invoking a shell', async () => {
    const res = await request(app)
      .get('/api/network/domain-check')
      .query({ domain: 'example.com' });

    expect(res.status).toBe(200);
    expect(res.body.validated).toBe(true);
    expect(res.body.shellSafe).toBe(true);
  });
});

describe('11. JWT Verification — Signature Validation', () => {
  test('rejects forged JWT signed with wrong secret', async () => {
    const res = await request(app)
      .get('/api/auth/whoami')
      .set('Authorization', `Bearer ${ctx.forgedAdminToken}`);

    expect(res.status).toBe(401);
    expect(res.body.user).toBeUndefined();
  });

  test('rejects unsigned alg:none JWT', async () => {
    const res = await request(app)
      .get('/api/auth/whoami')
      .set('Authorization', `Bearer ${ctx.unsignedToken}`);

    expect(res.status).toBe(401);
  });

  test('accepts validly signed JWT issued by the server secret', async () => {
    const res = await request(app)
      .get('/api/auth/whoami')
      .set('Authorization', `Bearer ${ctx.tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.signatureVerified).toBe(true);
    expect(res.body.user.username).toBe('alice');
  });
});
