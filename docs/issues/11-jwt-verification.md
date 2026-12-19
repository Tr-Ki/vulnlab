# 11. JWT Decoded Without Signature Verification

- **Category:** A07:2021 Identification & Auth Failures
- **Endpoint:** `GET /api/auth/whoami`
- **Severity:** Critical
- **Vietnamese summary:** JWT dùng jwt.decode() thay vì jwt.verify()

## Root Cause (Baseline Mode)

Calls `jwt.decode()` without verifying the cryptographic signature, trusting forged claims and `alg: none` tokens.

## Secure Remediation (Hardened Mode)

Calls `jwt.verify(token, secret, { algorithms: ["HS256"] })`, rejecting forged, tampered, or unsigned tokens with HTTP 401.

### OWASP Guidance

Always call `jwt.verify()` with explicit algorithm pinning (`algorithms: ["HS256"]` or RS256), expiration checks, and strong server-side secrets.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> A forged JWT signed with a wrong secret or `alg: none` must return HTTP 401 Unauthorized.

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
