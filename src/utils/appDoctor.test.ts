import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProjectFile } from '../types';
import { applyDoctorAutoFixes, diagnoseProject } from './appDoctor';

function makeFile(path: string, content: string): ProjectFile {
  return { id: path, path, language: 'html', content, updatedAt: 1 };
}

test('diagnoseProject flags missing HTML basics and applyDoctorAutoFixes fixes them cleanly', () => {
  const broken = [
    makeFile(
      'index.html',
      '<html><head></head><body><h1>Hi</h1><img src="./x.png"><a href="https://example.com" target="_blank">Link</a></body></html>'
    ),
  ];

  const before = diagnoseProject(broken);
  assert.ok(before.autoFixCount >= 4);
  assert.ok(before.score < 90);

  const fixed = applyDoctorAutoFixes(broken, 'My App');
  assert.ok(fixed.fixedCount >= 4);
  const html = fixed.files[0].content;
  assert.match(html, /lang="en"/i);
  assert.match(html, /charset="utf-8"/i);
  assert.match(html, /name="viewport"/i);
  assert.match(html, /<title>My App<\/title>/i);
  assert.match(html, /rel="noopener noreferrer"/i);
  assert.match(html, /alt=""/i);

  const after = diagnoseProject(fixed.files);
  assert.equal(after.autoFixCount, 0);
  assert.ok(after.score > before.score);
});

test('applyDoctorAutoFixes scaffolds index.html when project is empty', () => {
  const res = applyDoctorAutoFixes([], 'Starter');
  assert.equal(res.fixedCount, 1);
  assert.equal(res.files[0].path, 'index.html');
  assert.match(res.files[0].content, /Starter/);
});
