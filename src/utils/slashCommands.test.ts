import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySlashCommand,
  extractSlashQuery,
  filterSlashCommands,
  SLASH_COMMANDS,
} from './slashCommands.ts';
import {
  BUILTIN_PROMPT_BLUEPRINTS,
  filterPromptBlueprints,
} from './promptLibrary.ts';

test('extractSlashQuery detects slash tokens at start or after whitespace', () => {
  assert.equal(extractSlashQuery('/'), '/');
  assert.equal(extractSlashQuery('/pl'), '/pl');
  assert.equal(extractSlashQuery('Start here /da'), '/da');
  assert.equal(extractSlashQuery('https://example.com/path'), null);
  assert.equal(extractSlashQuery('plain text'), null);
});

test('filterSlashCommands narrows by command, label, or description', () => {
  assert.equal(filterSlashCommands('/').length, SLASH_COMMANDS.length);
  const planHits = filterSlashCommands('/plan');
  assert.ok(planHits.some((c) => c.command === '/plan'));
  const authHits = filterSlashCommands('/auth');
  assert.ok(authHits.some((c) => c.command === '/auth'));
  assert.ok(authHits.length >= 1);
});

test('applySlashCommand replaces trailing slash token cleanly', () => {
  const cmd = SLASH_COMMANDS.find((c) => c.command === '/saas')!;
  assert.equal(applySlashCommand('/sa', cmd), cmd.prompt);
  assert.equal(applySlashCommand('Hi /sa', cmd), `Hi ${cmd.prompt}`);
});

test('filterPromptBlueprints filters by category and search query', () => {
  const all = filterPromptBlueprints(BUILTIN_PROMPT_BLUEPRINTS, '', 'All');
  assert.equal(all.length, BUILTIN_PROMPT_BLUEPRINTS.length);
  const backend = filterPromptBlueprints(BUILTIN_PROMPT_BLUEPRINTS, '', 'Backend');
  assert.ok(backend.length >= 2);
  assert.ok(backend.every((b) => b.category === 'Backend'));
  const rls = filterPromptBlueprints(BUILTIN_PROMPT_BLUEPRINTS, 'rls', 'All');
  assert.ok(rls.length >= 1);
});
