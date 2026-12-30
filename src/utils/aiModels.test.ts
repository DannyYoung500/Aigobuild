import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTO_MODEL_SPEC,
  PAID_MODEL_SPECS,
  formatFreePoolDescription,
  getModelPricingLabel,
  getModelShortLabel,
  hashPreviewHtml,
} from './aiModels.ts';

test('model catalog keeps Auto strictly separate from paid individual models and bills credits', () => {
  assert.equal(AUTO_MODEL_SPEC.id, 'auto');
  assert.ok(AUTO_MODEL_SPEC.defaultChatCredits >= 1);
  assert.ok(AUTO_MODEL_SPEC.defaultBuildCredits >= AUTO_MODEL_SPEC.defaultChatCredits);
  assert.ok(PAID_MODEL_SPECS.length >= 3);
  for (const model of PAID_MODEL_SPECS) {
    assert.notEqual(model.id, 'auto');
    assert.ok(model.defaultBuildCredits >= model.defaultChatCredits);
  }
});

test('getModelShortLabel and getModelPricingLabel return consistent copy', () => {
  assert.equal(getModelShortLabel('auto'), 'Auto');
  assert.equal(getModelShortLabel('gemini'), 'Gemini');
  assert.equal(getModelShortLabel('openai'), 'GPT-4o mini');
  assert.equal(getModelShortLabel('anthropic'), 'Claude');
  assert.equal(getModelPricingLabel('build'), 'Per build');
  assert.equal(getModelPricingLabel('plan'), 'Per reply');
  assert.equal(getModelPricingLabel('chat'), 'Per reply');
});

test('formatFreePoolDescription accurately reflects server pool counts and missing key state', () => {
  assert.equal(
    formatFreePoolDescription({ configured: true, availablePoolCount: 3 }),
    'Routes across 3 ready Groq models using standard credits.'
  );
  assert.equal(
    formatFreePoolDescription({ configured: true, availablePoolCount: 1 }),
    'Routes through 1 ready Groq model using standard credits.'
  );
  assert.equal(
    formatFreePoolDescription({ configured: false, availablePoolCount: 0 }),
    'Groq key required on server. Never routes to paid models.'
  );
});

test('hashPreviewHtml detects same-length content mutations deterministically', () => {
  const a = '<!doctype html><html><body><h1>Alpha</h1></body></html>';
  const b = '<!doctype html><html><body><h1>Bravo</h1></body></html>';
  assert.equal(a.length, b.length);
  assert.notEqual(hashPreviewHtml(a), hashPreviewHtml(b));
  assert.equal(hashPreviewHtml(a), hashPreviewHtml(a));
});
