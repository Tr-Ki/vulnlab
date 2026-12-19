# 01. SQL Injection in Product Search

- **Category:** A03:2021 Injection
- **Endpoint:** `GET /api/products/search`
- **Severity:** Critical
- **Vietnamese summary:** SQL Injection (tìm kiếm sản phẩm)

## Root Cause (Baseline Mode)

Concatenates user input directly into the SQL WHERE clause on the isolated in-memory SQLite products table.

## Secure Remediation (Hardened Mode)

Uses parameterized queries (`WHERE name LIKE ? OR category LIKE ?`) so input is always bound as literal data.

### OWASP Guidance

Always use prepared statements / parameterized queries or safe ORM query builders. Never concatenate untrusted input into SQL strings.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> Injecting `' OR '1'='1` must return 0 products (hardened) instead of dumping all 5 catalog rows (baseline).

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
