# 08. Excessive Sensitive Field Exposure

- **Category:** A01:2021 / API3:2023 Data Exposure
- **Endpoint:** `GET /api/users/profile`
- **Severity:** High
- **Vietnamese summary:** API trả thừa field nhạy cảm

## Root Cause (Baseline Mode)

Serializes the full database row including `password_hash`, `reset_token`, and `internal_notes`.

## Secure Remediation (Hardened Mode)

Projects an explicit allowlist (`id`, `username`, `email`, `role`, `created_at`) via `pickUserPublicFields()`.

### OWASP Guidance

Never serialize raw database entities directly. Always map responses through explicit allowlist DTOs or SQL column projections.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> Response JSON must omit `password_hash`, `reset_token`, and `internal_notes`.

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
