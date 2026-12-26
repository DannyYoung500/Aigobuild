import assert from 'node:assert/strict';
import test from 'node:test';
import { runStaticProjectTests } from './projectTester.ts';

test('runStaticProjectTests flags empty project and clean valid project accurately', () => {
  const emptyReport = runStaticProjectTests([]);
  assert.equal(emptyReport.failed, 1);

  const validFiles = [
    {
      id: 'index_html',
      path: 'index.html',
      language: 'html',
      content: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ok</title><link rel="stylesheet" href="./styles.css"></head><body><h1>Hello</h1><img src="x.png" alt="Demo"><form><input aria-label="Email"><button type="submit">Send</button></form></body></html>`,
      updatedAt: 1,
    },
    {
      id: 'styles_css',
      path: 'styles.css',
      language: 'css',
      content: '@media(max-width:768px){body{padding:12px}}',
      updatedAt: 1,
    },
  ];
  const okReport = runStaticProjectTests(validFiles);
  assert.equal(okReport.failed, 0);
  assert.equal(okReport.warnings, 0);
  assert.ok(okReport.passed >= 7);
});

test('runStaticProjectTests catches missing viewport, missing assets, dead links, and unhandled fetch', () => {
  const badFiles = [
    {
      id: 'index_html',
      path: 'index.html',
      language: 'html',
      content: `<html><head><link rel="stylesheet" href="./missing.css"></head><body><a href="#">Dead</a><img src="a.png"><script src="./app.js"></script></body></html>`,
      updatedAt: 1,
    },
    {
      id: 'app_js',
      path: 'app.js',
      language: 'javascript',
      content: `fetch('/api/items').then(r => r.json())`,
      updatedAt: 1,
    },
  ];
  const report = runStaticProjectTests(badFiles);
  assert.ok(report.failed >= 2);
  assert.ok(report.warnings >= 3);
});
