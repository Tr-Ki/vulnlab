import assert from 'node:assert/strict';
import test from 'node:test';
import {
  constantTimeEqual,
  escapeHtml,
  isValidHostname,
  pickUserPublicFields,
  sanitizeFilename,
  validateUploadedFile,
} from './security.js';

test('escapeHtml neutralizes HTML special characters', () => {
  const out = escapeHtml(`<script>alert('x')</script> & "ok"`);
  assert.equal(out, '&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt; &amp; &quot;ok&quot;');
});

test('isValidHostname allows RFC-1035 domains and rejects shell metacharacters', () => {
  assert.equal(isValidHostname('example.com'), true);
  assert.equal(isValidHostname('sub.domain-1.org'), true);
  assert.equal(isValidHostname('example.com; whoami'), false);
  assert.equal(isValidHostname('example.com && ls'), false);
  assert.equal(isValidHostname('`id`.example.com'), false);
  assert.equal(isValidHostname(''), false);
});

test('validateUploadedFile enforces whitelist extension, MIME, and magic bytes', () => {
  const phpFile = validateUploadedFile({
    originalname: 'shell.php',
    mimetype: 'application/x-php',
    size: 20,
    buffer: Buffer.from('<?php echo 1; ?>'),
  });
  assert.equal(phpFile.ok, false);

  const validTxt = validateUploadedFile({
    originalname: 'readme.txt',
    mimetype: 'text/plain',
    size: 12,
    buffer: Buffer.from('hello world!'),
  });
  assert.equal(validTxt.ok, true);

  const disguisedPng = validateUploadedFile({
    originalname: 'fake.png',
    mimetype: 'image/png',
    size: 12,
    buffer: Buffer.from('not a png!!!'),
  });
  assert.equal(disguisedPng.ok, false);
});

test('pickUserPublicFields omits sensitive columns', () => {
  const safe = pickUserPublicFields({
    id: 1,
    username: 'alice',
    email: 'alice@vulnlab.local',
    role: 'user',
    created_at: '2026-12-01',
    password_hash: 'secret',
    reset_token: 'tok',
    internal_notes: 'vip',
  });
  assert.deepEqual(Object.keys(safe), ['id', 'username', 'email', 'role', 'created_at']);
});

test('sanitizeFilename strips directory traversal sequences', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
});

test('constantTimeEqual compares strings accurately', () => {
  assert.equal(constantTimeEqual('abc123', 'abc123'), true);
  assert.equal(constantTimeEqual('abc123', 'abc124'), false);
  assert.equal(constantTimeEqual('short', 'longer'), false);
});
