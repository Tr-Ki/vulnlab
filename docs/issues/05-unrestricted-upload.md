# 05. Unrestricted File Upload

- **Category:** A04:2021 Insecure Design
- **Endpoint:** `POST /api/upload`
- **Severity:** High
- **Vietnamese summary:** Upload file không giới hạn whitelist

## Root Cause (Baseline Mode)

Accepts arbitrary extensions and MIME types without whitelist or content-signature checks.

## Secure Remediation (Hardened Mode)

Validates extension whitelist (`.png`, `.jpg`, `.jpeg`, `.pdf`, `.txt`), MIME match, 2 MB limit, and file magic bytes in memory.

### OWASP Guidance

Use a strict allowlist of extensions and MIME types, verify magic bytes, enforce size limits, strip path segments, and store outside the web root.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> Uploading `shell.php` must be rejected with HTTP 400.

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
