# 07. Missing HTTP Security Headers

- **Category:** A05:2021 Security Misconfiguration
- **Endpoint:** `GET /api/health/headers`
- **Severity:** Medium
- **Vietnamese summary:** Thiếu HTTP security headers

## Root Cause (Baseline Mode)

Does not mount `helmet()`, leaving `X-Content-Type-Options`, `Content-Security-Policy`, and `Strict-Transport-Security` unset.

## Secure Remediation (Hardened Mode)

Applies `helmet()` middleware to emit standard browser hardening headers and hide `X-Powered-By`.

### OWASP Guidance

Configure `helmet()` (or equivalent reverse-proxy headers) with explicit CSP, `nosniff`, HSTS, Referrer-Policy, and frame protections.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> Response must include `x-content-type-options: nosniff`, `content-security-policy`, and omit `x-powered-by`.

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
