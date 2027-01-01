import assert from 'node:assert/strict';
import test from 'node:test';
import { createAiEngineeringPolicy } from './aiPromptPolicy.ts';

const base = {
  mode: 'plan' as const,
  operationType: 'chat' as const,
  suppliedFileCount: 0,
  latestUserMessage: 'Search online for current AI news',
};

test('web research in Plan mode receives a conversational research boundary', () => {
  const policy = createAiEngineeringPolicy({ ...base, researchTurn: true });
  assert.match(policy, /CONVERSATIONAL CHAT BOUNDARY/);
  assert.match(policy, /web-research request/);
  assert.match(policy, /Do not design or scaffold a search application/);
});

test('ordinary plan requests retain the planning policy', () => {
  const policy = createAiEngineeringPolicy({
    ...base,
    latestUserMessage: 'Plan a customer support dashboard',
    researchTurn: false,
  });
  assert.match(policy, /PLAN MODE/);
  assert.doesNotMatch(policy, /Do not design or scaffold a search application/);
});
