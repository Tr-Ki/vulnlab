import crypto from 'node:crypto';
import path from 'node:path';

/**
 * Escape HTML special characters to neutralize reflected/stored XSS output.
 * @param {unknown} input
 * @returns {string}
 */
export function escapeHtml(input) {
  return String(input ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Constant-time string comparison to mitigate timing side-channel leaks.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Strict RFC-1035 hostname regex — rejects shell metacharacters, spaces, quotes, and empty strings.
 */
const HOSTNAME_REGEX =
  /^(?=.{1,253}$)(?!-)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;

export function isValidHostname(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 253) return false;
  return HOSTNAME_REGEX.test(trimmed);
}

/**
 * Allowed file upload whitelist: extension -> permitted MIME types.
 */
export const ALLOWED_UPLOAD_TYPES = {
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.pdf': ['application/pdf'],
  '.txt': ['text/plain'],
};

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

/**
 * Verify basic file signature (magic bytes) for binary allowed types.
 * @param {string} ext
 * @param {Buffer} buffer
 * @returns {boolean}
 */
export function matchesFileMagicBytes(ext, buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return false;
  if (ext === '.png') {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(pngSig);
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (ext === '.pdf') {
    return buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (ext === '.txt') {
    // Reject null bytes indicating binary content disguised as .txt
    return !buffer.includes(0x00);
  }
  return false;
}

/**
 * Strip directory segments and unsafe characters from uploaded filenames.
 * @param {string} originalName
 * @returns {string}
 */
export function sanitizeFilename(originalName) {
  const base = path.basename(String(originalName || 'file'));
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

/**
 * Validate an uploaded file against extension whitelist, MIME type, size limit, and magic bytes.
 */
export function validateUploadedFile(file) {
  if (!file || !file.originalname) {
    return { ok: false, reason: 'No file provided.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, reason: 'File exceeds the 2 MB maximum limit.' };
  }
  const safeName = sanitizeFilename(file.originalname);
  const ext = path.extname(safeName).toLowerCase();
  const allowedMimes = ALLOWED_UPLOAD_TYPES[ext];
  if (!allowedMimes) {
    return {
      ok: false,
      reason: `File extension "${ext || '(none)'}" is not in the allowlist (.png, .jpg, .jpeg, .pdf, .txt).`,
    };
  }
  if (!allowedMimes.includes(String(file.mimetype || '').toLowerCase())) {
    return {
      ok: false,
      reason: `MIME type "${file.mimetype}" does not match extension "${ext}".`,
    };
  }
  if (!matchesFileMagicBytes(ext, file.buffer)) {
    return {
      ok: false,
      reason: `File content signature does not match declared type "${ext}".`,
    };
  }
  return { ok: true, safeName, ext };
}

/**
 * Explicit allowlist projection for user profile responses (prevents excessive data exposure).
 */
export function pickUserPublicFields(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    created_at: row.created_at,
  };
}
