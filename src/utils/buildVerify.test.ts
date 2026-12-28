import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProjectFile } from '../types';
import { createBuildVerificationReport, mergeRuntimeIssuesIntoReport } from './buildVerify';

function makeFile(path: string, content: string): ProjectFile {
  return {
    id: path,
    path,
    language: path.endsWith('.html') ? 'html' : 'js',
    content,
    updatedAt: 1,
  };
}

test('createBuildVerificationReport passes a clean responsive HTML app', () => {
  const clean = [
    makeFile(
      'index.html',
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Clean App</title><style>main{display:flex;gap:12px}@media(max-width:640px){main{flex-direction:column}}</style></head><body><main><h1>Ready</h1><p>Welcome</p></main></body></html>'
    ),
  ];
  const report = createBuildVerificationReport(clean);
  assert.equal(report.status, 'passed');
  assert.equal(report.failedCount, 0);
  assert.equal(report.warningCount, 0);
  assert.equal(report.fixPrompt, '');
});

test('mergeRuntimeIssuesIntoReport turns runtime errors into failed report with fix prompt', () => {
  const clean = [
    makeFile(
      'index.html',
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>App</title></head><body><main><h1>Hi</h1></main></body></html>'
    ),
  ];
  const initial = createBuildVerificationReport(clean);
  const updated = mergeRuntimeIssuesIntoReport(initial, clean, [
    { kind: 'runtime', message: 'ReferenceError: foo is not defined', line: 12 },
  ]);
  assert.equal(updated.status, 'failed');
  assert.equal(updated.failedCount, 1);
  assert.match(updated.fixPrompt, /ReferenceError: foo is not defined/);
  assert.match(updated.fixPrompt, /runtime:12/);
});
