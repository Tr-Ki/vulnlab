# 02. IDOR / Missing Ownership Check

- **Category:** A01:2021 Broken Access Control
- **Endpoint:** `GET /api/orders/:id`
- **Severity:** High
- **Vietnamese summary:** Thiếu kiểm tra quyền sở hữu (IDOR)

## Root Cause (Baseline Mode)

Returns any order record matching `:id` without verifying that the order belongs to the signed-in user.

## Secure Remediation (Hardened Mode)

Enforces `order.user_id === req.user.id || req.user.role === "admin"`, returning HTTP 403 otherwise.

### OWASP Guidance

Check resource-level ownership server-side on every read/write operation. Never trust URL IDs alone.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> User A requesting User B’s order (#101) must receive HTTP 403 Forbidden.

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
