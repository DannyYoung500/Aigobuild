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

test('explicit planning stays concise and does not require file trees or checklists', () => {
  const policy = createAiEngineeringPolicy({
    ...base,
    latestUserMessage: 'Plan a customer support dashboard',
    researchTurn: false,
  });
  assert.match(policy, /concise outline/);
  assert.match(policy, /Do not automatically generate file trees/);
  assert.doesNotMatch(policy, /implementation checklist/);
});

test('ordinary research is not converted into an implementation plan', () => {
  const policy = createAiEngineeringPolicy({
    ...base,
    latestUserMessage: 'Search online for current AI news',
    researchTurn: true,
  });
  assert.match(policy, /CONVERSATIONAL CHAT BOUNDARY/);
  assert.doesNotMatch(policy, /numbered build sequences/);
});


test('build and edit engineering policies require evidence-based implementation and verification', () => {
  const buildPolicy = createAiEngineeringPolicy({
    mode: 'build',
    operationType: 'build',
    suppliedFileCount: 3,
    latestUserMessage: 'Add an export button',
  });
  assert.match(buildPolicy, /inspect the relevant implementation, its callers, types, and nearby tests/);
  assert.match(buildPolicy, /add or update focused regression tests/);
  assert.match(buildPolicy, /verify both sides of the interaction/);
  assert.match(buildPolicy, /EXISTING PROJECT PRESERVATION/);

  const editPolicy = createAiEngineeringPolicy({
    mode: 'build',
    operationType: 'edit',
    suppliedFileCount: 2,
    latestUserMessage: 'Improve the settings form',
  });
  assert.match(editPolicy, /EDIT MODE/);
  assert.match(editPolicy, /smallest complete change/);
  assert.match(editPolicy, /Report exactly what ran/);
});

test('fix policy requires root-cause diagnosis and regression coverage', () => {
  const policy = createAiEngineeringPolicy({
    mode: 'build',
    operationType: 'fix_error',
    suppliedFileCount: 2,
    latestUserMessage: 'Fix the failing save request',
  });
  assert.match(policy, /Diagnose the underlying cause/);
  assert.match(policy, /regression test/);
  assert.match(policy, /Do not suppress errors/);
});


test('AI replies never append unsolicited build-plan approval actions', () => {
  const policy = createAiEngineeringPolicy({
    ...base,
    latestUserMessage: 'Explain how OAuth works',
    researchTurn: false,
  });
  assert.match(policy, /Never append a Build this plan/);
  assert.match(policy, /Only expose explicit build controls/);
});
