import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeProjectHealth,
  detectLanguage,
  encodeFileId,
  extractClarificationQuestions,
  mergeFilesIntoProject,
  parseAiBuildResponse,
  sanitizeFilePath,
} from './fileParser';

test('sanitizeFilePath normalizes valid relative paths and rejects traversal', () => {
  assert.equal(sanitizeFilePath('./src/app.js'), 'src/app.js');
  assert.equal(sanitizeFilePath('/styles.css'), 'styles.css');
  assert.equal(sanitizeFilePath('a\\b\\index.html'), 'a/b/index.html');
  assert.equal(sanitizeFilePath('../secret.txt'), null);
  assert.equal(sanitizeFilePath('src/../../etc/passwd'), null);
  assert.equal(sanitizeFilePath(''), null);
});

test('encodeFileId produces Firestore-safe identifiers', () => {
  const id = encodeFileId('src/components/App.tsx');
  assert.match(id, /^[a-zA-Z0-9_-]+$/);
  assert.ok(id.length <= 128);
  assert.equal(id, encodeFileId('./src/components/App.tsx'));
  assert.notEqual(id, encodeFileId('src/components/Other.tsx'));
});

test('parseAiBuildResponse extracts summary and complete file blocks', () => {
  const sample = `Built a minimalist counter app.
<<<FILE path="index.html">>>
<!doctype html><html><body>Hi</body></html>
<<<END_FILE>>>
<<<FILE path="app.js">>>
console.log('ready');
<<<END_FILE>>>`;
  const parsed = parseAiBuildResponse(sample);
  assert.equal(parsed.summary, 'Built a minimalist counter app.');
  assert.equal(parsed.files.length, 2);
  assert.equal(parsed.files[0].path, 'index.html');
  assert.equal(parsed.files[0].language, 'html');
  assert.equal(parsed.files[1].path, 'app.js');
  assert.equal(parsed.files[1].language, 'javascript');
  assert.equal(parsed.hasIncompleteFileBlock, false);
});

test('parseAiBuildResponse flags incomplete streaming file blocks', () => {
  const sample = `Starting build...\n<<<FILE path="index.html">>>\n<html>`;
  const parsed = parseAiBuildResponse(sample);
  assert.equal(parsed.hasIncompleteFileBlock, true);
  assert.equal(parsed.files.length, 0);
  assert.equal(parsed.summary, 'Starting build...');
});

test('extractClarificationQuestions returns concise questions from plan text', () => {
  const plan = `Before building:\n1. Should the dashboard support dark mode only or both themes?\n2. Do users need CSV export for reports?\n- This is just a note.`;
  const qs = extractClarificationQuestions(plan);
  assert.equal(qs.length, 2);
  assert.ok(qs[0].endsWith('?'));
});

test('mergeFilesIntoProject updates existing files and adds new ones sorted', () => {
  const initial = [
    { id: encodeFileId('index.html'), path: 'index.html', language: 'html', content: '<p>old</p>', updatedAt: 1 },
  ];
  const merged = mergeFilesIntoProject(
    initial,
    [
      { path: 'index.html', language: 'html', content: '<p>new</p>' },
      { path: 'app.js', language: 'javascript', content: 'const x = 1;' },
    ],
    2
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].path, 'app.js');
  assert.equal(merged[1].content, '<p>new</p>');
  assert.equal(merged[1].updatedAt, 2);
});

test('analyzeProjectHealth detects missing references and syntax errors', () => {
  const issues = analyzeProjectHealth([
    {
      id: encodeFileId('index.html'),
      path: 'index.html',
      language: 'html',
      content: '<script src="./missing.js"></script>',
      updatedAt: 1,
    },
    {
      id: encodeFileId('bad.json'),
      path: 'bad.json',
      language: 'json',
      content: '{invalid',
      updatedAt: 1,
    },
  ]);
  assert.equal(issues.length, 2);
  assert.ok(issues.some((i) => i.message.includes('missing.js')));
  assert.ok(issues.some((i) => i.message.includes('Invalid JSON')));
});

test('detectLanguage maps common extensions accurately', () => {
  assert.equal(detectLanguage('index.html'), 'html');
  assert.equal(detectLanguage('styles.css'), 'css');
  assert.equal(detectLanguage('main.tsx'), 'tsx');
  assert.equal(detectLanguage('data.json'), 'json');
});
