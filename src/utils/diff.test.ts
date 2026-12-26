import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFileDiffSummaries, collapseDiffContext, computeLineDiff } from './diff.ts';

test('computeLineDiff marks identical content unchanged', () => {
  const res = computeLineDiff('a\nb\nc', 'a\nb\nc');
  assert.equal(res.changed, false);
  assert.equal(res.added, 0);
  assert.equal(res.removed, 0);
  assert.equal(res.lines.length, 3);
});

test('computeLineDiff accurately tracks added, removed, and context lines', () => {
  const res = computeLineDiff('line1\nold\nline3', 'line1\nnewA\nnewB\nline3');
  assert.equal(res.changed, true);
  assert.equal(res.removed, 1);
  assert.equal(res.added, 2);
  assert.deepEqual(
    res.lines.map((l) => `${l.kind}:${l.text}`),
    ['context:line1', 'remove:old', 'add:newA', 'add:newB', 'context:line3']
  );
});

test('buildFileDiffSummaries identifies new and modified files', () => {
  const summaries = buildFileDiffSummaries(
    [{ path: 'index.html', content: '<h1>Old</h1>' }],
    [
      { path: 'index.html', content: '<h1>New</h1>' },
      { path: 'app.js', content: 'console.log(1);' },
    ]
  );
  assert.equal(summaries.length, 2);
  assert.equal(summaries[0].isNew, false);
  assert.equal(summaries[0].changed, true);
  assert.equal(summaries[1].isNew, true);
  assert.equal(summaries[1].added, 1);
});

test('collapseDiffContext collapses long unchanged stretches', () => {
  const lines = Array.from({ length: 20 }, (_, i) => ({
    kind: (i === 10 ? 'add' : 'context') as 'context' | 'add',
    text: `L${i + 1}`,
    oldLine: i === 10 ? null : i + 1,
    newLine: i + 1,
  }));
  const collapsed = collapseDiffContext(lines, 1);
  const gaps = collapsed.filter((x) => x.kind === 'gap');
  assert.equal(gaps.length, 2);
});
