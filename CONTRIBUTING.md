# Contributing to VulnLab

Thank you for your interest in improving VulnLab! This repository is an **educational and portfolio project** designed to demonstrate input validation, security configuration hardening, and automated regression testing on **localhost only**.

## Scope & Safety Rules

Please keep contributions within the educational boundaries of this repository:

- **No real-world exploit tooling.** All demonstrations must stay self-contained against the in-memory SQLite database and mock request handlers inside `src/app.js`.
- **Never invoke OS shell commands.** Any command-injection illustration must remain strictly simulated (like Route 10) without importing `child_process` in request handlers.
- **Never write untrusted uploads to disk.** Keep file upload demonstrations strictly in memory using `multer.memoryStorage()`.
- **No hardcoded production secrets.** Always use `process.env` with safe random in-memory fallbacks for JWT signing keys and demo passwords.
- **Cross-platform scripts.** Use `cross-env` and Node scripts rather than Unix-only `VAR=value command` syntax so every command works on Windows (`cmd.exe` / PowerShell), macOS, and Linux.

## How to Propose a Change

1. Fork the repository and create a branch from `main`.
2. Add or update the corresponding route inside `src/app.js` with clear `baseline` vs `hardened` behavior.
3. Add matching assertions in `tests/security-behavior.test.js` proving the test fails in `baseline` and passes in `hardened`.
4. Add or update the technical guide under `docs/issues/`.
5. Update `src/data/issuesCatalog.js` so the catalog and interactive workbench remain synchronized.
6. Run both verification suites before opening a pull request:

```bash
npm run demo:baseline
npm run demo:hardened
```

Confirm that:
- `demo:baseline` clearly reproduces the expected security assertion failure(s).
- `demo:hardened` passes 100% of assertions (`0 failed`).
- Generated `report-baseline.html` and `report-hardened.html` render cleanly.

## Reporting Bugs or Documentation Fixes

Open an issue describing the route number, operating system, Node.js version, and command output. Never include real credentials or private target URLs in issues or pull requests.
