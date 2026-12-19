# 04. Missing API Role Authorization

- **Category:** A01:2021 Broken Access Control
- **Endpoint:** `GET /api/admin/users`
- **Severity:** High
- **Vietnamese summary:** Thiếu kiểm tra vai trò ở API (Admin)

## Root Cause (Baseline Mode)

Checks only that a caller is authenticated, allowing regular `user` tokens to read the admin directory.

## Secure Remediation (Hardened Mode)

Explicitly checks `req.user.role === "admin"` on the server and returns HTTP 403 for standard users.

### OWASP Guidance

Enforce deny-by-default role-based access control (RBAC) in server middleware on every privileged API endpoint.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> Regular user A calling `GET /api/admin/users` must receive HTTP 403 Forbidden.

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
