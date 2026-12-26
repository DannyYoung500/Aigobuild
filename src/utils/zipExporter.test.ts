import assert from 'node:assert/strict';
import test from 'node:test';
import { buildZipArchive, crc32 } from './zipExporter.ts';

test('crc32 matches standard IEEE checksum vector', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(crc32(bytes), 0xcbf43926);
});

test('buildZipArchive produces valid ZIP headers and skips traversal paths', () => {
  const zip = buildZipArchive([
    { path: 'index.html', content: '<h1>Hello</h1>' },
    { path: '../secret.env', content: 'NOPE' },
    { path: 'styles.css', content: 'body{margin:0}' },
  ]);
  const view = new DataView(zip.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50); // Local header signature
  const eocdOffset = zip.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50); // EOCD signature
  assert.equal(view.getUint16(eocdOffset + 10, true), 2); // Only 2 safe files packed
  const text = new TextDecoder().decode(zip);
  assert.ok(text.includes('index.html'));
  assert.ok(text.includes('styles.css'));
  assert.ok(!text.includes('secret.env'));
});
