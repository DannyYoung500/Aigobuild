import assert from 'node:assert/strict';
import test from 'node:test';
import { searchAcrossFiles } from './codeSearch.ts';

test('searchAcrossFiles finds case-insensitive matches across files', () => {
  const files = [
    { id: '1', path: 'index.html', content: '<title>AigoBuild</title>\n<h1>Hello World</h1>' },
    { id: '2', path: 'app.js', content: 'const greet = "hello";\nconsole.log(greet);' },
  ];
  const res = searchAcrossFiles(files, 'hello');
  assert.equal(res.totalMatches, 2);
  assert.equal(res.results.length, 2);
  assert.equal(res.results[0].matches[0].line, 2);
  assert.equal(res.results[1].matches[0].line, 1);
});

test('searchAcrossFiles supports case sensitivity and empty query', () => {
  const files = [{ id: '1', path: 'a.js', content: 'Hello\nhello' }];
  assert.equal(searchAcrossFiles(files, '').totalMatches, 0);
  const cs = searchAcrossFiles(files, 'Hello', { caseSensitive: true });
  assert.equal(cs.totalMatches, 1);
  assert.equal(cs.results[0].matches[0].line, 1);
});
