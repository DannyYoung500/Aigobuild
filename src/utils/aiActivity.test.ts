import assert from 'node:assert/strict';
import test from 'node:test';
import { getGeminiStepActivity, sanitizeAiActivitySummary } from '../../server/aiActivity.ts';
import { appendAiActivity } from './aiActivity';

test('maps only recognised Gemini step types to honest activity labels', () => {
  assert.equal(getGeminiStepActivity('thought')?.message, 'AI is analysing the request.');
  assert.equal(getGeminiStepActivity('model_output')?.message, 'AI is preparing its response.');
  assert.equal(getGeminiStepActivity('google_search_call')?.message, 'AI is searching the web.');
  assert.equal(getGeminiStepActivity('code_execution_call')?.message, 'AI is running code.');
  assert.equal(getGeminiStepActivity('unknown_internal_step'), null);
});

test('sanitises and bounds provider reasoning summaries before displaying them', () => {
  const result = sanitizeAiActivitySummary('Checking the implementation. Bearer abcdef1234567890 and gsk_abcdefgh12345678');
  assert.match(result, /Checking the implementation/);
  assert.doesNotMatch(result, /abcdef1234567890|gsk_abcdefgh12345678/);
  assert.ok(result.length <= 420);
});

test('returns no activity for empty or whitespace-only summaries', () => {
  assert.equal(sanitizeAiActivitySummary('   '), '');
  assert.equal(sanitizeAiActivitySummary(''), '');
});

test('appendAiActivity normalises, bounds, and deduplicates consecutive updates', () => {
  const first = appendAiActivity([], { category: 'thinking', message: '  Reviewing   the request  ' });
  assert.deepEqual(first, [{ category: 'thinking', message: 'Reviewing the request' }]);
  assert.equal(appendAiActivity(first, { category: 'thinking', message: 'Reviewing the request' }), first);
  assert.equal(appendAiActivity(first, { category: 'tool', message: '   ' }), first);
});

test('appendAiActivity keeps only the newest entries within the configured limit', () => {
  const result = appendAiActivity(
    [{ category: 'thinking', message: 'One' }, { category: 'thinking', message: 'Two' }],
    { category: 'tool', message: 'Three' },
    2
  );
  assert.deepEqual(result, [
    { category: 'thinking', message: 'Two' },
    { category: 'tool', message: 'Three' },
  ]);
});
