# 03. Unescaped HTML Output (XSS)

- **Category:** A03:2021 Injection
- **Endpoint:** `POST /api/comments`
- **Severity:** High
- **Vietnamese summary:** Output chưa escape HTML (XSS)

## Root Cause (Baseline Mode)

Embeds raw comment content directly into `renderedHtml` without HTML entity encoding.

## Secure Remediation (Hardened Mode)

Encodes `&`, `<`, `>`, `"`, `'` via `escapeHtml()` before placing untrusted input in HTML output.

### OWASP Guidance

Apply context-aware output encoding (or framework auto-escaping like React JSX text bindings) and avoid `innerHTML` / `dangerouslySetInnerHTML`.

## Automated Verification

In `tests/security-behavior.test.js`, the security assertion verifies:

> Response `renderedHtml` must escape `<script>` into `&lt;script&gt;` and never contain raw script tags.

Run both modes locally to compare behavior:

```bash
npm run demo:baseline
npm run demo:hardened
```
