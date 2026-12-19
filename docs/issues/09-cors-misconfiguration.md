# 09. Misconfigured CORS Wildcard + Credentials

- **Category:** A05:2021 Security Misconfiguration
- **Endpoint:** `GET /api/cors-check`
- **Severity:** Medium
- **Vietnamese summary:** Cấu hình CORS sai (wildcard + credentials)

## Root Cause (Baseline Mode)

Returns `Access-Control-Allow-Origin: *` together with `Access-Control-Allow-Credentials: true` for any origin.

## Secure Remediation (Hardened Mode)

Checks `Origin` against an explicit allowlist (`ALLOWED_ORIGINS`) and never combines wildcard `*` with credentials.

### OWASP Guidance

Maintain a strict origin allowlist, set `Vary: Origin`, and reject untrusted cross-origin credentialed requests.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> Response must never pair `access-control-allow-origin: *` with `access-control-allow-credentials: true`.

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
