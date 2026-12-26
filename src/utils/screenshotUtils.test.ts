import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScreenshotFilename,
  computeBoundedDimensions,
  formatBytes,
  parseImageDataUrl,
  sanitizeSnapshotHtml,
} from './screenshotUtils.ts';

test('sanitizeSnapshotHtml strips scripts, event handlers, and javascript urls', () => {
  const dirty =
    '<div onclick="alert(1)" class="hero"><a href="javascript:evil()">Hi</a><script>fetch("/x")</script><iframe src="https://evil.test"></iframe><span>OK</span></div>';
  const clean = sanitizeSnapshotHtml(dirty);
  assert.ok(!clean.includes('<script'));
  assert.ok(!clean.includes('onclick='));
  assert.ok(!clean.includes('javascript:'));
  assert.ok(!clean.includes('<iframe'));
  assert.ok(clean.includes('<span>OK</span>'));
});

test('parseImageDataUrl validates allowed mimes and computes byte sizes', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const parsed = parseImageDataUrl(png);
  assert.ok(parsed);
  assert.equal(parsed.mimeType, 'image/png');
  assert.equal(parsed.base64, 'iVBORw0KGgo=');
  assert.ok(parsed.approxBytes > 0);

  assert.equal(parseImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(parseImageDataUrl('not-a-data-url'), null);
});

test('formatBytes formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');
});

test('buildScreenshotFilename produces clean slugs and handles annotated tag', () => {
  const ts = Date.UTC(2026, 11, 26, 13, 30, 0);
  const name = buildScreenshotFilename('Ledger Ops / Board!', 'mobile', ts, true);
  assert.equal(name, 'ledger-ops-board-mobile-annotated-2026-12-26T13-30-00.png');
});

test('computeBoundedDimensions preserves aspect ratio and never upscales', () => {
  assert.deepEqual(computeBoundedDimensions(800, 600, 1280, 1600), { width: 800, height: 600 });
  assert.deepEqual(computeBoundedDimensions(2560, 1440, 1280, 1600), { width: 1280, height: 720 });
  assert.deepEqual(computeBoundedDimensions(1000, 3200, 1280, 1600), { width: 500, height: 1600 });
});
