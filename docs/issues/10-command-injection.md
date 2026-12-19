# 10. Unvalidated Domain Input (Command Injection Pattern)

- **Category:** A03:2021 Injection
- **Endpoint:** `GET /api/network/domain-check`
- **Severity:** Critical
- **Vietnamese summary:** Input kiểm tra domain chưa validate (Command Injection)

## Root Cause (Baseline Mode)

Accepts arbitrary metacharacters and builds an unsafe shell command preview (never executes any real shell command).

## Secure Remediation (Hardened Mode)

Validates strictly against an RFC-1035 hostname regex, rejects metacharacters with HTTP 400, and never invokes a shell.

### OWASP Guidance

Avoid shell commands altogether (use native APIs like `node:dns`). When validating hostnames, enforce a strict allowlist regex.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> Payload `example.com; whoami` must return HTTP 400 and never construct a shell command string.

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
