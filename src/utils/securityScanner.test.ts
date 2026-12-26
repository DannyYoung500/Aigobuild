import assert from 'node:assert/strict';
import test from 'node:test';
import { scanProjectSecurity } from './securityScanner.ts';

test('scanProjectSecurity redacts exposed secret keys and lowers score sharply', () => {
  const fakeKey = 'sk-' + 'a'.repeat(30);
  const report = scanProjectSecurity([
    {
      id: 'app_js',
      path: 'app.js',
      language: 'javascript',
      content: `const apiKey = "${fakeKey}";\neval("1+1");`,
      updatedAt: 1,
    },
  ]);
  assert.equal(report.counts.critical, 1);
  assert.equal(report.counts.high, 1);
  assert.ok(report.score < 60);
  const secretFinding = report.findings.find((f) => f.category === 'secrets')!;
  assert.equal(secretFinding.snippet, '[redacted potential secret]');
  assert.ok(!secretFinding.snippet.includes(fakeKey));
});

test('scanProjectSecurity detects disabled RLS and permissive USING (true) in SQL files', () => {
  const report = scanProjectSecurity([
    {
      id: 'schema_sql',
      path: 'schema.sql',
      language: 'sql',
      content: `alter table notes disable row level security;\ncreate policy p on notes for select using (true);`,
      updatedAt: 1,
    },
  ]);
  assert.equal(report.counts.high, 1);
  assert.equal(report.counts.medium, 1);
});

test('scanProjectSecurity gives clean code a 100 score', () => {
  const report = scanProjectSecurity([
    {
      id: 'app_js',
      path: 'app.js',
      language: 'javascript',
      content: `const greeting = "Hello"; document.getElementById("app").textContent = greeting;`,
      updatedAt: 1,
    },
  ]);
  assert.equal(report.score, 100);
  assert.equal(report.findings.length, 0);
});
