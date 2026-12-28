import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZipArchive } from './zipExporter';
import { buildProjectFilesFromRawHtml, importFilesFromZipBytes, shouldImportPath } from './projectImporter';

test('shouldImportPath skips node_modules, .git, binary files, and traversal paths', () => {
  assert.equal(shouldImportPath('src/app.js'), 'src/app.js');
  assert.equal(shouldImportPath('node_modules/pkg/index.js'), null);
  assert.equal(shouldImportPath('.git/config'), null);
  assert.equal(shouldImportPath('../../etc/passwd'), null);
  assert.equal(shouldImportPath('photo.png'), null);
});

test('importFilesFromZipBytes reads STORE ZIP archives and strips single root folder', async () => {
  const zip = buildZipArchive([
    { path: 'repo-main/index.html', content: '<!doctype html><html><body><h1>Imported</h1></body></html>' },
    { path: 'repo-main/styles.css', content: 'body { color: #fafafa; }' },
    { path: 'repo-main/node_modules/bad/index.js', content: 'ignored' },
  ]);

  const result = await importFilesFromZipBytes(zip);
  assert.equal(result.files.length, 2);
  assert.deepEqual(
    result.files.map((f) => f.path),
    ['index.html', 'styles.css']
  );
  assert.equal(result.skipped.length, 1);
  assert.match(result.files[0].content, /Imported/);
});

test('buildProjectFilesFromRawHtml wraps HTML fragments cleanly', () => {
  const wrapped = buildProjectFilesFromRawHtml('<h1>Hello</h1>');
  assert.equal(wrapped[0].path, 'index.html');
  assert.match(wrapped[0].content, /<!doctype html>/i);
  assert.match(wrapped[0].content, /<h1>Hello<\/h1>/);
});
