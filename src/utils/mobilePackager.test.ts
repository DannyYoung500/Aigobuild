import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProjectFile } from '../types';
import { auditMobileReadiness, buildMobilePackageFiles } from './mobilePackager';

test('buildMobilePackageFiles boosts mobile readiness score to 100%', () => {
  const initial: ProjectFile[] = [
    {
      id: 'index_html',
      path: 'index.html',
      language: 'html',
      content:
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>main{display:flex}</style></head><body><main>Hi</main></body></html>',
      updatedAt: 1,
    },
  ];
  const before = auditMobileReadiness(initial);
  assert.ok(before.score < 100);

  const packaged = buildMobilePackageFiles(initial, {
    name: 'Field Notes',
    shortName: 'Notes',
    description: 'Mobile notes app',
    themeColor: '#09090b',
    backgroundColor: '#09090b',
    display: 'standalone',
  });
  const after = auditMobileReadiness(packaged);
  assert.equal(after.score, 100);
  assert.ok(packaged.some((f) => f.path === 'manifest.json'));
  assert.ok(packaged.some((f) => f.path === 'sw.js'));
  assert.ok(packaged.some((f) => f.path === 'mobile.css'));
});
