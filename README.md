# VulnLab — OWASP Input Validation & Security Configuration Lab

> **Educational Disclaimer:** VulnLab is a self-contained educational and portfolio project built strictly for learning secure web development, input validation, and automated security regression testing. Always run `APP_MODE=baseline` **strictly on localhost (`127.0.0.1`)** and never deploy baseline mode publicly or test against third-party systems without explicit written authorization.

VulnLab pairs a dual-mode **Node.js + Express** API (`APP_MODE=baseline` vs `APP_MODE=hardened`) with an automated **Jest + Supertest** in-memory verification suite, a zero-dependency **HTML report generator**, Docker configurations, and an interactive **Web Workbench** for inspecting responses side by side.

## Covered OWASP Top 10 Scenarios (11 Routes)

| # | Category | Route | Baseline (Weak) | Hardened (Fixed) | Guide |
| --- | --- | --- | --- | --- | --- |
| 01 | A03:2021 Injection | `GET /api/products/search` | String concatenation SQL | Parameterized query (`?`) | [Guide](docs/issues/01-sql-injection.md) |
| 02 | A01:2021 Broken Access Control | `GET /api/orders/:id` | No ownership check | Verifies `order.user_id === req.user.id` | [Guide](docs/issues/02-idor-ownership.md) |
| 03 | A03:2021 Injection (XSS) | `POST /api/comments` | Unescaped HTML output | HTML entity escaping | [Guide](docs/issues/03-xss-output-encoding.md) |
| 04 | A01:2021 Broken Access Control | `GET /api/admin/users` | Missing role check | Enforces `req.user.role === 'admin'` | [Guide](docs/issues/04-missing-role-check.md) |
| 05 | A04:2021 Insecure Design | `POST /api/upload` | Accepts any file type | Extension/MIME/magic-byte allowlist | [Guide](docs/issues/05-unrestricted-upload.md) |
| 06 | A01:2021 CSRF | `POST /api/account/password` | No CSRF check | Double-submit cookie + `X-CSRF-Token` | [Guide](docs/issues/06-csrf-protection.md) |
| 07 | A05:2021 Misconfiguration | `GET /api/health/headers` | No `helmet()` headers | `helmet()` + CSP + hide `X-Powered-By` | [Guide](docs/issues/07-security-headers.md) |
| 08 | API3:2023 Data Exposure | `GET /api/users/profile` | Returns raw DB row | Explicit public-field allowlist | [Guide](docs/issues/08-sensitive-field-exposure.md) |
| 09 | A05:2021 Misconfiguration | `GET /api/cors-check` | `*` + `credentials: true` | Strict `ALLOWED_ORIGINS` allowlist | [Guide](docs/issues/09-cors-misconfiguration.md) |
| 10 | A03:2021 Injection | `GET /api/network/domain-check` | Unvalidated input preview | Strict RFC-1035 regex (zero shell calls) | [Guide](docs/issues/10-command-injection.md) |
| 11 | A07:2021 Auth Failures | `GET /api/auth/whoami` | `jwt.decode()` only | `jwt.verify()` with `HS256` pinning | [Guide](docs/issues/11-jwt-verification.md) |

## Sample Generated Reports

- [Baseline Report (`APP_MODE=baseline`)](docs/reports/report-baseline.html) — **5 passed / 15 failed / 20 total** (expected security failures including CSRF, security headers, and field filtering)
- [Hardened Report (`APP_MODE=hardened`)](docs/reports/report-hardened.html) — **20 passed / 0 failed / 20 total**

## Quick Start (Windows, macOS, Linux)

All scripts use `cross-env` and cross-platform Node runners, so they work identically in Windows `cmd.exe`, PowerShell, macOS, and Linux.

```bash
# 1. Install dependencies
npm install

# 2. Run automated suite + generate HTML reports
npm run demo:baseline
npm run demo:hardened

# 3. Start standalone Express servers
npm run start:hardened   # http://127.0.0.1:3000
npm run start:baseline   # http://127.0.0.1:3001 (localhost only)

# 4. Run individual scripts
npm run test:baseline
npm run test:hardened
npm run report:baseline
npm run report:hardened
```

### Interactive Workbench UI

Run `npm run dev` to launch the interactive web interface on port `3000`, allowing you to inspect live responses from both `baseline` and `hardened` Express instances side by side, browse all 11 remediation guides, and preview the generated HTML reports.

## Docker Usage

Both services bind strictly to `127.0.0.1` so the lab is never exposed externally by accident.

```bash
# Default: starts hardened mode only on http://127.0.0.1:3000
docker compose up --build

# Optional: also start intentionally weak baseline mode on http://127.0.0.1:3001
docker compose --profile baseline up --build
```

## Project Structure

```text
vulnlab/
├── src/
│   ├── app.js                     # createApp({ db, mode }) — no app.listen()
│   ├── server.js                  # Standalone entry point (SQLite in-memory)
│   ├── db/database.js             # sql.js wrapper + deterministic demo seed
│   ├── utils/security.js          # Pure validators, escaping, upload checks
│   ├── utils/security.test.js     # Fast node:test unit tests
│   └── data/issuesCatalog.js      # Shared catalog for all 11 OWASP scenarios
├── tests/
│   ├── helpers/seed.js            # User A, User B, Order #101, JWT helpers
│   └── security-behavior.test.js  # Jest + Supertest in-memory suite
├── scripts/
│   ├── generate-report.js         # Zero-dependency JSON → HTML report builder
│   └── run-demo.js                # Cross-platform test + report runner
├── docs/
│   ├── issues/                    # 11 per-issue root cause & OWASP fix guides
│   └── reports/                   # Committed sample baseline & hardened reports
├── Dockerfile                     # node:20-slim non-root container
├── docker-compose.yml             # hardened (default) + baseline (profile)
├── LICENSE                        # MIT
└── CONTRIBUTING.md                # Scope & safety contribution rules
```

## License

Released under the [MIT License](LICENSE).
