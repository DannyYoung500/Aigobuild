import assert from 'node:assert/strict';
import test from 'node:test';
import { createAiEngineeringPolicy } from '../../server/aiPromptPolicy.ts';

test('build mode preserves a supplied existing project instead of rebuilding it', () => {
  const policy = createAiEngineeringPolicy({ mode: 'build', operationType: 'build', suppliedFileCount: 8 });
  assert.match(policy, /interpret the request as work on that existing project/i);
  assert.match(policy, /Do not regenerate the entire application/i);
  assert.match(policy, /Do not output unchanged files/i);
});

test('edit mode restricts changes to the requested existing area', () => {
  const policy = createAiEngineeringPolicy({ mode: 'build', operationType: 'edit', suppliedFileCount: 3 });
  assert.match(policy, /targeted edit/i);
  assert.match(policy, /Change only the files needed/i);
  assert.match(policy, /Preserve existing routes/i);
});

test('fix mode requires root-cause diagnosis and safe regression coverage', () => {
  const policy = createAiEngineeringPolicy({ mode: 'build', operationType: 'fix_error', suppliedFileCount: 2 });
  assert.match(policy, /underlying cause/i);
  assert.match(policy, /regression test/i);
  assert.match(policy, /Do not suppress errors/i);
});

test('chat and plan modes do not permit project file changes', () => {
  const chat = createAiEngineeringPolicy({ mode: 'plan', operationType: 'chat', suppliedFileCount: 4 });
  const plan = createAiEngineeringPolicy({ mode: 'plan', suppliedFileCount: 4 });
  assert.match(chat, /Do not output file blocks/i);
  assert.match(plan, /what will remain untouched/i);
});

test('incomplete and truncated file snapshots are explicitly treated as incomplete', () => {
  const policy = createAiEngineeringPolicy({
    mode: 'build',
    suppliedFileCount: 16,
    truncatedFileCount: 2,
    filesOmittedFromRequest: true,
  });
  assert.match(policy, /snapshot is incomplete/i);
  assert.match(policy, /shortened for context/i);
  assert.match(policy, /Do not invent the unseen contents/i);
});
