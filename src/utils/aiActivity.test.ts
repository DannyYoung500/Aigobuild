import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAiElapsed, upsertAiActivity, type AiActivityItem } from './aiActivity.ts';

test('upserts an activity item without duplicating its timeline entry', () => {
  const first: AiActivityItem = { id: 'model', title: 'Choosing model', status: 'running', at: 1 };
  const done: AiActivityItem = { ...first, title: 'Model selected', status: 'done', at: 2 };
  assert.deepEqual(upsertAiActivity([first], done), [done]);
});

test('appends distinct activity items in chronological order', () => {
  const first: AiActivityItem = { id: 'request', title: 'Reviewing request', status: 'done', at: 1 };
  const second: AiActivityItem = { id: 'context', title: 'Preparing project context', status: 'running', at: 2 };
  assert.deepEqual(upsertAiActivity([first], second), [first, second]);
});

test('formats elapsed time in seconds and minutes', () => {
  assert.equal(formatAiElapsed(12500), '12s');
  assert.equal(formatAiElapsed(125000), '2m 05s');
});
