import test from 'node:test';
import assert from 'node:assert/strict';
import { createAutomationWorkflow, recordDryRun, validateAutomationDraft } from './automations';

test('validateAutomationDraft enforces name and HTTPS webhook URLs', () => {
  assert.ok(validateAutomationDraft({ name: '', action: 'run_app_doctor' }));
  assert.ok(validateAutomationDraft({ name: 'Hook', action: 'send_webhook', targetUrl: 'http://insecure.test' }));
  assert.equal(
    validateAutomationDraft({ name: 'Hook', action: 'send_webhook', targetUrl: 'https://example.com/hook' }),
    null
  );
});

test('recordDryRun appends validated execution log and skips paused workflows', () => {
  const wf = createAutomationWorkflow({
    name: 'Post-build Doctor',
    description: 'Check build quality',
    trigger: 'on_build',
    action: 'run_app_doctor',
  });
  const ran = recordDryRun(wf);
  assert.equal(ran.runs.length, 1);
  assert.equal(ran.lastRun?.status, 'passed');

  const paused = recordDryRun({ ...ran, enabled: false });
  assert.equal(paused.lastRun?.status, 'skipped');
});
