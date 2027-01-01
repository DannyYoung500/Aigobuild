import assert from 'node:assert/strict';
import test from 'node:test';
import { getGeminiStepActivity, sanitizeAiActivitySummary } from '../../server/aiActivity.ts';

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
