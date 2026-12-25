import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPreviewDocument } from './previewBuilder';
import { encodeFileId } from './fileParser';

test('buildPreviewDocument inlines local css and js assets', () => {
  const result = buildPreviewDocument([
    {
      id: encodeFileId('index.html'),
      path: 'index.html',
      language: 'html',
      content: '<html><head><link rel="stylesheet" href="./styles.css"></head><body><script src="./app.js"></script></body></html>',
      updatedAt: 1,
    },
    {
      id: encodeFileId('styles.css'),
      path: 'styles.css',
      language: 'css',
      content: 'body { color: white; }',
      updatedAt: 1,
    },
    {
      id: encodeFileId('app.js'),
      path: 'app.js',
      language: 'javascript',
      content: 'window.ready = true;',
      updatedAt: 1,
    },
  ]);

  assert.equal(result.hasEntry, true);
  assert.equal(result.missingRefs.length, 0);
  assert.ok(result.html.includes('body { color: white; }'));
  assert.ok(result.html.includes('window.ready = true;'));
  assert.ok(result.html.includes('aigobuild-preview'));
});

test('buildPreviewDocument reports missing entry and missing assets', () => {
  const empty = buildPreviewDocument([]);
  assert.equal(empty.hasEntry, false);
  assert.ok(empty.html.includes('No HTML entry file'));

  const missing = buildPreviewDocument([
    {
      id: encodeFileId('index.html'),
      path: 'index.html',
      language: 'html',
      content: '<head><link rel="stylesheet" href="./nope.css"></head>',
      updatedAt: 1,
    },
  ]);
  assert.deepEqual(missing.missingRefs, ['nope.css']);
});
