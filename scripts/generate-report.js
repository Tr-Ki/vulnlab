// scripts/generate-report.js
const fs = require('fs');
const path = require('path');

const inputPath = process.argv[2] || path.resolve(process.cwd(), 'results.json');
const outputPath = process.argv[3] || path.resolve(process.cwd(), 'report.html');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDuration(ms) {
  if (typeof ms !== 'number' || Number.isNaN(ms)) return '-';
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
}

function badgeClass(status) {
  if (status === 'passed') return 'badge-pass';
  if (status === 'failed') return 'badge-fail';
  return 'badge-other';
}

function main() {
  if (!fs.existsSync(inputPath)) {
    console.error(`Không tìm thấy file đầu vào: ${inputPath}`);
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const total = data.numTotalTests || 0;
  const passed = data.numPassedTests || 0;
  const failed = data.numFailedTests || 0;
  const pending = data.numPendingTests || 0;
  const startTime = data.startTime ? new Date(data.startTime).toLocaleString() : new Date().toLocaleString();

  // Nhóm toàn bộ test case theo describe block (ancestorTitles)
  const groups = new Map();
  for (const suite of data.testResults || []) {
    const fileName = path.basename(suite.name || 'unknown');
    for (const assertion of suite.assertionResults || []) {
      const groupName =
        assertion.ancestorTitles && assertion.ancestorTitles.length > 0
          ? assertion.ancestorTitles.join(' › ')
          : fileName;

      if (!groups.has(groupName)) {
        groups.set(groupName, []);
      }
      groups.get(groupName).push({
        title: assertion.title,
        status: assertion.status,
        duration: assertion.duration,
        failureMessages: assertion.failureMessages || [],
      });
    }
  }

  const groupSectionsHtml = Array.from(groups.entries())
    .map(([groupName, tests]) => {
      const groupPassed = tests.filter((t) => t.status === 'passed').length;
      const rowsHtml = tests
        .map((t) => {
          const errorBlock =
            t.failureMessages.length > 0
              ? `<pre class="error-msg">${escapeHtml(t.failureMessages.join('\n'))}</pre>`
              : '';
          return `
            <tr>
              <td>
                <div class="test-title">${escapeHtml(t.title)}</div>
                ${errorBlock}
              </td>
              <td class="col-status">
                <span class="badge ${badgeClass(t.status)}">${escapeHtml(t.status.toUpperCase())}</span>
              </td>
              <td class="col-duration">${escapeHtml(formatDuration(t.duration))}</td>
            </tr>`;
        })
        .join('');

      return `
        <section class="group-card">
          <div class="group-header">
            <h2>${escapeHtml(groupName)}</h2>
            <span class="group-meta">${groupPassed}/${tests.length} passed</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Test Case</th>
                  <th class="col-status">Trạng thái</th>
                  <th class="col-duration">Thời gian</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </section>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Jest Test Report</title>
  <style>
    :root {
      --bg: #f8fafc;
      --card: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --pass-bg: #dcfce7;
      --pass-fg: #166534;
      --fail-bg: #fee2e2;
      --fail-fg: #991b1b;
      --other-bg: #f1f5f9;
      --other-fg: #475569;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      padding: 24px 16px;
    }
    .container { max-width: 1000px; margin: 0 auto; }
    header { margin-bottom: 20px; }
    header h1 { margin: 0 0 4px; font-size: 1.5rem; }
    .timestamp { color: var(--muted); font-size: 0.9rem; }
    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px;
      margin-bottom: 24px;
    }
    .stat {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 16px;
    }
    .stat-label { font-size: 0.85rem; color: var(--muted); }
    .stat-value { font-size: 1.6rem; font-weight: 700; margin-top: 4px; }
    .stat-pass .stat-value { color: var(--pass-fg); }
    .stat-fail .stat-value { color: var(--fail-fg); }
    .group-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      margin-bottom: 20px;
      overflow: hidden;
    }
    .group-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      background: #f1f5f9;
      border-bottom: 1px solid var(--border);
    }
    .group-header h2 { margin: 0; font-size: 1rem; }
    .group-meta { font-size: 0.85rem; color: var(--muted); white-space: nowrap; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td {
      text-align: left;
      padding: 10px 16px;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }
    tr:last-child td { border-bottom: none; }
    th { font-size: 0.8rem; text-transform: uppercase; color: var(--muted); }
    .col-status { width: 120px; white-space: nowrap; }
    .col-duration { width: 110px; white-space: nowrap; text-align: right; color: var(--muted); }
    .badge {
      display: inline-block;
      padding: 2px 10px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
    }
    .badge-pass { background: var(--pass-bg); color: var(--pass-fg); }
    .badge-fail { background: var(--fail-bg); color: var(--fail-fg); }
    .badge-other { background: var(--other-bg); color: var(--other-fg); }
    .error-msg {
      margin: 8px 0 0;
      padding: 8px 10px;
      background: #fef2f2;
      color: var(--fail-fg);
      border-radius: 6px;
      font-size: 0.8rem;
      overflow-x: auto;
      white-space: pre-wrap;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>Jest Test Report</h1>
      <div class="timestamp">Thời gian chạy: ${escapeHtml(startTime)}</div>
    </header>

    <section class="summary">
      <div class="stat">
        <div class="stat-label">Tổng số test</div>
        <div class="stat-value">${total}</div>
      </div>
      <div class="stat stat-pass">
        <div class="stat-label">Passed</div>
        <div class="stat-value">${passed}</div>
      </div>
      <div class="stat stat-fail">
        <div class="stat-label">Failed</div>
        <div class="stat-value">${failed}</div>
      </div>
      <div class="stat">
        <div class="stat-label">Pending / Skipped</div>
        <div class="stat-value">${pending}</div>
      </div>
    </section>

    ${groupSectionsHtml || '<p>Không có kết quả test nào trong results.json.</p>'}
  </div>
</body>
</html>`;

  fs.writeFileSync(outputPath, html, 'utf8');
  console.log(`Đã xuất báo cáo thành công: ${outputPath}`);
}

main();
