import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function stripAnsi(text) {
  return String(text ?? '').replace(/\x1b\[[0-9;]*m/g, '');
}

function formatDate(timestamp) {
  try {
    return new Date(timestamp || Date.now()).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return new Date().toISOString();
  }
}

function groupByDescribe(testResults) {
  const groups = new Map();

  for (const suite of testResults || []) {
    for (const assertion of suite.assertionResults || []) {
      const groupName =
        assertion.ancestorTitles && assertion.ancestorTitles.length > 0
          ? assertion.ancestorTitles.join(' › ')
          : path.basename(suite.name || 'General');

      if (!groups.has(groupName)) {
        groups.set(groupName, []);
      }

      const rawFailure =
        Array.isArray(assertion.failureMessages) && assertion.failureMessages.length > 0
          ? stripAnsi(assertion.failureMessages[0]).split('\n').slice(0, 8).join('\n')
          : '';

      groups.get(groupName).push({
        title: assertion.title,
        status: assertion.status,
        durationMs: typeof assertion.duration === 'number' ? assertion.duration : 0,
        failurePreview: rawFailure,
      });
    }
  }

  return Array.from(groups.entries());
}

export function generateHtmlReport(jestJson, modeLabel = 'unknown') {
  const total = jestJson.numTotalTests ?? 0;
  const passed = jestJson.numPassedTests ?? 0;
  const failed = jestJson.numFailedTests ?? 0;
  const pending = jestJson.numPendingTests ?? 0;
  const passRate = total > 0 ? Math.round((passed / total) * 100) : 0;
  const generatedAt = formatDate(jestJson.startTime);
  const groups = groupByDescribe(jestJson.testResults);
  const normalizedMode = String(modeLabel || 'unknown').toUpperCase();

  const groupRows = groups
    .map(([groupName, tests]) => {
      const groupPassed = tests.filter((t) => t.status === 'passed').length;
      const groupFailed = tests.filter((t) => t.status === 'failed').length;
      const rowsHtml = tests
        .map((t) => {
          const isPass = t.status === 'passed';
          const badgeClass = isPass ? 'badge-pass' : 'badge-fail';
          const badgeText = isPass ? 'PASS' : 'FAIL';
          const detail = t.failurePreview
            ? `<pre class="failure-detail">${escapeHtml(t.failurePreview)}</pre>`
            : '<span class="muted">—</span>';

          return `
            <tr>
              <td class="col-status"><span class="badge ${badgeClass}">${badgeText}</span></td>
              <td class="col-test">
                <div class="test-title">${escapeHtml(t.title)}</div>
                ${t.failurePreview ? detail : ''}
              </td>
              <td class="col-duration">${t.durationMs} ms</td>
            </tr>
          `;
        })
        .join('');

      return `
        <section class="group-card">
          <header class="group-header">
            <h2>${escapeHtml(groupName)}</h2>
            <div class="group-meta">
              <span class="meta-pass">${groupPassed} passed</span>
              <span class="sep">·</span>
              <span class="${groupFailed > 0 ? 'meta-fail' : 'muted'}">${groupFailed} failed</span>
            </div>
          </header>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th class="col-status">Status</th>
                  <th>Assertion</th>
                  <th class="col-duration">Time</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </section>
      `;
    })
    .join('');

  const modeTone = modeLabel === 'baseline' ? 'mode-baseline' : 'mode-hardened';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>VulnLab Report — ${escapeHtml(normalizedMode)}</title>
  <style>
    :root {
      color-scheme: light;
      --bg: #f8fafc;
      --surface: #ffffff;
      --border: #e2e8f0;
      --ink: #0f172a;
      --muted: #64748b;
      --pass-bg: #dcfce7;
      --pass-ink: #166534;
      --fail-bg: #fee2e2;
      --fail-ink: #991b1b;
      --warn-bg: #fef3c7;
      --warn-ink: #92400e;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.5;
    }
    .container {
      max-width: 1080px;
      margin: 0 auto;
      padding: 32px 20px 56px;
    }
    header.page-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 24px;
      border-bottom: 1px solid var(--border);
    }
    h1 {
      margin: 0 0 6px;
      font-size: 1.75rem;
      letter-spacing: -0.02em;
    }
    .subtitle {
      margin: 0;
      color: var(--muted);
      font-size: 0.925rem;
    }
    .mode-label {
      display: inline-block;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .mode-hardened { background: var(--pass-bg); color: var(--pass-ink); }
    .mode-baseline { background: var(--warn-bg); color: var(--warn-ink); }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 14px;
      margin: 24px 0 32px;
    }
    .stat-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px 18px;
    }
    .stat-label {
      color: var(--muted);
      font-size: 0.82rem;
      margin-bottom: 4px;
    }
    .stat-value {
      font-size: 1.65rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .stat-pass { color: var(--pass-ink); }
    .stat-fail { color: var(--fail-ink); }
    .group-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      margin-bottom: 18px;
      overflow: hidden;
    }
    .group-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 14px 18px;
      border-bottom: 1px solid var(--border);
      background: #f8fafc;
    }
    .group-header h2 {
      margin: 0;
      font-size: 0.98rem;
      font-weight: 600;
    }
    .group-meta {
      font-size: 0.82rem;
      font-variant-numeric: tabular-nums;
    }
    .meta-pass { color: var(--pass-ink); font-weight: 600; }
    .meta-fail { color: var(--fail-ink); font-weight: 600; }
    .sep { margin: 0 6px; color: var(--muted); }
    .table-wrap { overflow-x: auto; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
    }
    th, td {
      padding: 11px 18px;
      border-bottom: 1px solid var(--border);
      text-align: left;
      vertical-align: top;
    }
    tbody tr:last-child td { border-bottom: none; }
    th {
      font-size: 0.78rem;
      color: var(--muted);
      font-weight: 600;
      background: #fcfdff;
    }
    .col-status { width: 96px; }
    .col-duration {
      width: 100px;
      text-align: right;
      font-variant-numeric: tabular-nums;
      color: var(--muted);
      white-space: nowrap;
    }
    .badge {
      display: inline-block;
      padding: 3px 9px;
      border-radius: 5px;
      font-size: 0.74rem;
      font-weight: 700;
      letter-spacing: 0.03em;
    }
    .badge-pass { background: var(--pass-bg); color: var(--pass-ink); }
    .badge-fail { background: var(--fail-bg); color: var(--fail-ink); }
    .test-title { font-weight: 500; }
    .failure-detail {
      margin: 8px 0 0;
      padding: 10px 12px;
      background: #fff5f5;
      border: 1px solid #fecaca;
      border-radius: 6px;
      color: #7f1d1d;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.78rem;
      white-space: pre-wrap;
      overflow-x: auto;
    }
    .muted { color: var(--muted); }
    footer {
      margin-top: 28px;
      color: var(--muted);
      font-size: 0.82rem;
      text-align: center;
    }
    @media (max-width: 640px) {
      .container { padding: 20px 14px 40px; }
      th, td { padding: 10px 12px; }
      .col-duration { width: 74px; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="page-header">
      <div>
        <h1>VulnLab Security Verification Report</h1>
        <p class="subtitle">Generated ${escapeHtml(generatedAt)} · Jest + Supertest in-memory verification</p>
      </div>
      <span class="mode-label ${modeTone}">APP_MODE=${escapeHtml(normalizedMode)}</span>
    </header>

    <section class="summary-grid" aria-label="Test Summary">
      <div class="stat-card">
        <div class="stat-label">Total Assertions</div>
        <div class="stat-value">${total}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Passed</div>
        <div class="stat-value stat-pass">${passed}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Failed</div>
        <div class="stat-value ${failed > 0 ? 'stat-fail' : ''}">${failed}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Pass Rate</div>
        <div class="stat-value">${passRate}%</div>
      </div>
    </section>

    <main>
      ${groupRows || '<p class="muted">No test results found in input JSON.</p>'}
    </main>

    <footer>
      Educational OWASP Top 10 demonstration · Generated with zero external dependencies (${pending} skipped).
    </footer>
  </div>
</body>
</html>`;
}

// CLI execution when run directly (cross-platform including Windows paths)
const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const inputPath = process.argv[2] || 'results.json';
  const outputPath = process.argv[3] || 'report.html';
  const modeLabel = process.argv[4] || process.env.APP_MODE || 'hardened';

  const resolvedInput = path.resolve(inputPath);
  const resolvedOutput = path.resolve(outputPath);

  if (!fs.existsSync(resolvedInput)) {
    console.error(`Input file not found: ${resolvedInput}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(resolvedInput, 'utf8');
  const parsed = JSON.parse(raw);
  const html = generateHtmlReport(parsed, modeLabel);

  fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });
  fs.writeFileSync(resolvedOutput, html, 'utf8');
  console.log(`Generated report: ${outputPath} (${parsed.numPassedTests}/${parsed.numTotalTests} passed)`);
}
