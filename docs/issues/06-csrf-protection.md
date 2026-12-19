# 06. Missing CSRF Protection

- **Category:** A01:2021 Broken Access Control
- **Endpoint:** `POST /api/account/password`
- **Severity:** High
- **Vietnamese summary:** Đổi mật khẩu thiếu CSRF token

## Root Cause (Baseline Mode)

Processes state-changing password updates without validating any CSRF token header or cookie.

## Secure Remediation (Hardened Mode)

Requires matching double-submit cookie (`csrf_token`) and header (`X-CSRF-Token`) compared with `crypto.timingSafeEqual`.

### OWASP Guidance

Require CSRF tokens on cookie-based state-changing requests alongside `SameSite` cookies and Origin/Referer verification.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> Submitting password change without matching CSRF cookie + header must return HTTP 403.

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
