import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProjectFile } from '../types';
import { analyzeProjectPerformance } from './performanceMonitor';

test('analyzeProjectPerformance scores clean projects high and detects blocking scripts', () => {
  const clean: ProjectFile[] = [
    {
      id: 'index_html',
      path: 'index.html',
      language: 'html',
      content: '<!doctype html><html><head><title>Fast</title></head><body><h1>Fast</h1></body></html>',
      updatedAt: 1,
    },
  ];
  assert.equal(analyzeProjectPerformance(clean).score, 100);

  const slow: ProjectFile[] = [
    {
      id: 'index_html',
      path: 'index.html',
      language: 'html',
      content:
        '<html><head><script src="https://cdn.example.com/lib.js"></script></head><body><img src="a.jpg"><img src="b.jpg"><img src="c.jpg"></body></html>',
      updatedAt: 1,
    },
  ];
  const report = analyzeProjectPerformance(slow);
  assert.ok(report.score < 85);
  assert.ok(report.findings.some((f) => f.title.includes('Render-blocking')));
  assert.ok(report.findings.some((f) => f.title.includes('lazy loading')));
});
