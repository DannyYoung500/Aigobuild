import test from 'node:test';
import assert from 'node:assert/strict';
import { canFallbackToNextFreeModel, getAutoModelCandidates, isAutoFreeModel } from './autoAi.ts';

test('Auto selects only configured free candidates for build tasks', () => {
  assert.deepEqual(
    getAutoModelCandidates({ mode: 'build', hasGroqKey: true, hasGeminiKey: true }),
    [
      { provider: 'groq', model: 'openai/gpt-oss-120b' },
      { provider: 'gemini', model: 'gemini-helium' },
    ]
  );
});

test('Auto uses Gemini first for planning and never selects paid providers', () => {
  assert.deepEqual(
    getAutoModelCandidates({ mode: 'plan', hasGroqKey: true, hasGeminiKey: true }).map((item) => item.provider),
    ['gemini', 'groq']
  );
  assert.equal(isAutoFreeModel('gpt-4o-mini'), false);
  assert.equal(isAutoFreeModel('claude-3-5-sonnet-latest'), false);
});

test('Auto skips providers without a configured free-tier key', () => {
  assert.deepEqual(
    getAutoModelCandidates({ mode: 'build', hasGroqKey: false, hasGeminiKey: true }),
    [{ provider: 'gemini', model: 'gemini-helium' }]
  );
});

test('image and PDF requests are restricted to the multimodal free candidate', () => {
  assert.deepEqual(
    getAutoModelCandidates({
      mode: 'build',
      hasGroqKey: true,
      hasGeminiKey: true,
      hasImageOrPdfAttachment: true,
    }),
    [{ provider: 'gemini', model: 'gemini-helium' }]
  );
});

test('Auto respects the owner-approved model allowlist', () => {
  assert.deepEqual(
    getAutoModelCandidates({
      mode: 'build',
      hasGroqKey: true,
      hasGeminiKey: true,
      allowedModels: ['gemini-helium'],
    }),
    [{ provider: 'gemini', model: 'gemini-helium' }]
  );
});

test('free-model fallback is allowed only before any response text is streamed', () => {
  assert.equal(canFallbackToNextFreeModel(false, 1), true);
  assert.equal(canFallbackToNextFreeModel(true, 1), false);
  assert.equal(canFallbackToNextFreeModel(false, 0), false);
});
