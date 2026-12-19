import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import 'dotenv/config';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createServer as createViteServer } from 'vite';
import { createApp } from './src/app.js';
import { ISSUES_CATALOG } from './src/data/issuesCatalog.js';
import { createDatabase, seedDatabase } from './src/db/database.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

function readJsonIfExists(filePath: string) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {
    return null;
  }
  return null;
}

function summarizeResults(raw: Record<string, unknown> | null) {
  if (!raw) return null;
  const testResults = Array.isArray(raw.testResults) ? raw.testResults : [];
  const groups: Array<{
    name: string;
    tests: Array<{ title: string; status: string; duration: number; failureMessage: string }>;
  }> = [];
  const map = new Map<string, Array<{ title: string; status: string; duration: number; failureMessage: string }>>();

  for (const suite of testResults) {
    const assertions = Array.isArray((suite as { assertionResults?: unknown[] }).assertionResults)
      ? ((suite as { assertionResults: Array<Record<string, unknown>> }).assertionResults)
      : [];
    for (const a of assertions) {
      const ancestors = Array.isArray(a.ancestorTitles) ? (a.ancestorTitles as string[]) : [];
      const groupName = ancestors.join(' › ') || 'General';
      if (!map.has(groupName)) map.set(groupName, []);
      const failures = Array.isArray(a.failureMessages) ? (a.failureMessages as string[]) : [];
      const cleanFailure = failures[0]
        ? failures[0].replace(/\x1b\[[0-9;]*m/g, '').split('\n').slice(0, 6).join('\n')
        : '';
      map.get(groupName)!.push({
        title: String(a.title ?? ''),
        status: String(a.status ?? 'unknown'),
        duration: typeof a.duration === 'number' ? a.duration : 0,
        failureMessage: cleanFailure,
      });
    }
  }

  for (const [name, tests] of map.entries()) {
    groups.push({ name, tests });
  }

  return {
    total: Number(raw.numTotalTests ?? 0),
    passed: Number(raw.numPassedTests ?? 0),
    failed: Number(raw.numFailedTests ?? 0),
    pending: Number(raw.numPendingTests ?? 0),
    startTime: Number(raw.startTime ?? Date.now()),
    groups,
  };
}

async function startServer() {
  const rootApp = express();
  const sharedJwtSecret = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
  const untrustedSecret = crypto.randomBytes(32).toString('hex');

  const allowedOrigins = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
  ];

  // Isolated in-memory SQLite instances for side-by-side live comparison
  const baselineDb = await createDatabase();
  const hardenedDb = await createDatabase();
  const seeded = seedDatabase(baselineDb);
  seedDatabase(hardenedDb);

  const baselineApp = createApp({
    db: baselineDb,
    mode: 'baseline',
    jwtSecret: sharedJwtSecret,
    allowedOrigins,
  });

  const hardenedApp = createApp({
    db: hardenedDb,
    mode: 'hardened',
    jwtSecret: sharedJwtSecret,
    allowedOrigins,
  });

  // Mount real dual-mode Express apps
  rootApp.use('/lab/baseline', baselineApp);
  rootApp.use('/lab/hardened', hardenedApp);

  // Build ephemeral sandbox JWTs strictly for the local interactive lab
  const signDemo = (user: { id: number; username: string; role: string }) =>
    jwt.sign(
      { sub: user.id, id: user.id, username: user.username, role: user.role },
      sharedJwtSecret,
      { algorithm: 'HS256', expiresIn: '6h' }
    );

  const forgedAdminToken = jwt.sign(
    { sub: 999, id: 999, username: 'spoofed-admin', role: 'admin' },
    untrustedSecret,
    { algorithm: 'HS256', expiresIn: '6h' }
  );

  const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const nonePayload = Buffer.from(
    JSON.stringify({ sub: 999, id: 999, username: 'unsigned-admin', role: 'admin' })
  ).toString('base64url');
  const unsignedToken = `${noneHeader}.${nonePayload}.`;

  // Workbench metadata API
  rootApp.get('/api/lab/bootstrap', (_req, res) => {
    const baselineJson = readJsonIfExists(path.resolve('results-baseline.json'));
    const hardenedJson = readJsonIfExists(path.resolve('results-hardened.json'));

    res.json({
      issues: ISSUES_CATALOG,
      tokens: {
        userA: signDemo(seeded.userA),
        userB: signDemo(seeded.userB),
        admin: signDemo(seeded.adminUser),
        forgedAdmin: forgedAdminToken,
        unsignedAdmin: unsignedToken,
      },
      actors: [
        { key: 'userA', label: 'User A (alice · user)' },
        { key: 'userB', label: 'User B (bob · user)' },
        { key: 'admin', label: 'Admin (admin · admin)' },
        { key: 'forgedAdmin', label: 'Forged Admin JWT (wrong secret)' },
        { key: 'unsignedAdmin', label: 'Unsigned JWT (alg: none)' },
      ],
      reports: {
        baseline: summarizeResults(baselineJson),
        hardened: summarizeResults(hardenedJson),
      },
      allowedOrigins,
    });
  });

  // Serve generated standalone HTML report content strictly from allowlisted paths
  rootApp.get('/api/lab/report-html/:mode', (req, res) => {
    const mode = req.params.mode;
    if (mode !== 'baseline' && mode !== 'hardened') {
      return res.status(400).json({ error: 'Mode must be "baseline" or "hardened".' });
    }
    const reportPath = path.resolve('docs', 'reports', `report-${mode}.html`);
    if (!fs.existsSync(reportPath)) {
      return res.status(404).json({ error: `Report file not found for mode "${mode}".` });
    }
    const html = fs.readFileSync(reportPath, 'utf8');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.send(html);
  });

  // Serve per-issue Markdown guide safely via exact catalog lookup
  rootApp.get('/api/lab/doc/:issueId', (req, res) => {
    const entry = ISSUES_CATALOG.find((i) => i.id === req.params.issueId);
    if (!entry) {
      return res.status(404).json({ error: 'Issue guide not found.' });
    }
    const fullPath = path.resolve(entry.docFile);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Documentation file missing.' });
    }
    const markdown = fs.readFileSync(fullPath, 'utf8');
    return res.json({ issue: entry, markdown });
  });

  // Serve a safe simulated proxy endpoint for CORS header testing (browsers block spoofing Origin directly)
  rootApp.get('/api/lab/cors-probe', async (req, res) => {
    const origin = String(req.query.origin || 'https://evil.example').trim();
    const targetMode = req.query.mode === 'baseline' ? 'baseline' : 'hardened';
    const baseUrl = `http://127.0.0.1:${PORT}/lab/${targetMode}/api/cors-check`;
    try {
      const response = await fetch(baseUrl, { headers: { Origin: origin } });
      const data = await response.json();
      const headers: Record<string, string> = {};
      response.headers.forEach((v, k) => {
        headers[k] = v;
      });
      return res.json({ status: response.status, headers, body: data });
    } catch (err) {
      return res.status(500).json({ error: String(err) });
    }
  });

  // Mount Vite middleware in dev, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    rootApp.use(vite.middlewares);
  } else {
    const distDir = path.resolve('dist');
    rootApp.use(express.static(distDir));
    rootApp.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  rootApp.listen(PORT, HOST, () => {
    console.log(`VulnLab Workbench ready at http://localhost:${PORT}`);
    console.log(`  - Hardened API mounted at /lab/hardened/api/*`);
    console.log(`  - Baseline API mounted at /lab/baseline/api/* (sandboxed educational mode)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VulnLab Workbench:', err);
  process.exit(1);
});
