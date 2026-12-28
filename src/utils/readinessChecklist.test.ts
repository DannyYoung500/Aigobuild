import assert from 'node:assert/strict';
import test from 'node:test';
import type { ProjectFile } from '../types';
import {
  buildAutoFixPromptFromReadiness,
  evaluateReadinessChecklist,
} from './readinessChecklist';

function file(path: string, content: string): ProjectFile {
  return {
    id: path,
    path,
    language: path.endsWith('.sql') ? 'sql' : path.endsWith('.js') ? 'javascript' : 'html',
    content,
    updatedAt: Date.now(),
  };
}

test('evaluateReadinessChecklist reports not ready when files or Vercel are missing', () => {
  const report = evaluateReadinessChecklist({
    files: [],
    vercelConnected: false,
    supabaseConnected: false,
  });
  assert.equal(report.readyToShip, false);
  assert.ok(report.failed >= 1);
  assert.ok(report.items.some((i) => i.id === 'supabase-conn' && i.status === 'warn'));
  assert.ok(report.items.some((i) => i.id === 'vercel-conn' && i.status === 'warn'));
});

test('evaluateReadinessChecklist flags exposed secrets and returns AI fix prompt', () => {
  const report = evaluateReadinessChecklist({
    files: [
      file(
        'index.html',
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test</title></head><body><h1>Hi</h1><script>const k="sk-proj-1234567890abcdef1234567890abcdef";</script></body></html>'
      ),
    ],
    vercelConnected: true,
    supabaseConnected: true,
    hasSnapshot: true,
  });
  assert.equal(report.readyToShip, false);
  const secItem = report.items.find((i) => i.id === 'security-secrets');
  assert.equal(secItem?.status, 'fail');
  const prompt = buildAutoFixPromptFromReadiness(report.items);
  assert.ok(prompt && prompt.includes('Secret leak'));
});

test('evaluateReadinessChecklist marks clean project with Vercel as readyToShip', () => {
  const report = evaluateReadinessChecklist({
    files: [
      file(
        'index.html',
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Clean app"><title>Clean App</title><style>main{display:flex;flex-direction:column}@media (min-width:768px){main{max-width:960px}}</style></head><body><main><h1>Ready</h1></main></body></html>'
      ),
    ],
    vercelConnected: true,
    supabaseConnected: true,
    ddlEnabled: true,
    hasSnapshot: true,
  });
  assert.equal(report.failed, 0);
  assert.equal(report.readyToShip, true);
  assert.equal(report.score, 100);
  assert.equal(buildAutoFixPromptFromReadiness(report.items), null);
});
