import assert from 'node:assert/strict';
import test from 'node:test';
import { createAiTask, reconcileStaleTasks } from './aiTasks.ts';

test('createAiTask populates timestamps and initial status honestly', () => {
  const task = createAiTask({
    projectId: 'p1',
    projectName: 'Ledger',
    title: 'Generate invoice view',
    mode: 'build',
    prompt: 'Add invoices table',
    nowMs: 1000,
  });
  assert.equal(task.status, 'running');
  assert.equal(task.startedAt, 1000);
  assert.equal(task.finishedAt, undefined);
  assert.equal(task.logs.length, 1);
});

test('reconcileStaleTasks marks abandoned running tasks as failed', () => {
  const old = createAiTask({
    projectId: 'p1',
    projectName: 'Ledger',
    title: 'Old run',
    mode: 'build',
    prompt: 'Build',
    nowMs: 0,
  });
  const fresh = createAiTask({
    projectId: 'p1',
    projectName: 'Ledger',
    title: 'Fresh run',
    mode: 'plan',
    prompt: 'Plan',
    nowMs: 12 * 60 * 1000,
  });
  const reconciled = reconcileStaleTasks([old, fresh], 13 * 60 * 1000);
  assert.equal(reconciled[0].status, 'failed');
  assert.ok(reconciled[0].errorMessage?.includes('stopped responding'));
  assert.equal(reconciled[1].status, 'running');
});
