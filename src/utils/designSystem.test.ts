import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyDesignSystemToFiles,
  BUILTIN_DESIGN_SYSTEMS,
  generateDesignTokensCss,
} from './designSystem.ts';

test('generateDesignTokensCss emits light/dark variables and strips comment breaks', () => {
  const ds = { ...BUILTIN_DESIGN_SYSTEMS[0], name: 'Test */ System' };
  const css = generateDesignTokensCss(ds);
  assert.ok(css.includes('--bg: #09090b;'));
  assert.ok(css.includes('--radius-button: 8px;'));
  assert.ok(css.includes(':root[data-theme="light"]'));
  assert.ok(!css.includes('Test */ System'));
});

test('applyDesignSystemToFiles creates design-tokens.css and links it in index.html once', () => {
  const files = [
    {
      id: 'index_html',
      path: 'index.html',
      language: 'html',
      content: '<!doctype html><html><head><title>App</title></head><body></body></html>',
      updatedAt: 1,
    },
  ];
  const applied = applyDesignSystemToFiles(files, BUILTIN_DESIGN_SYSTEMS[1], 10);
  assert.equal(applied.length, 2);
  const html = applied.find((f) => f.path === 'index.html')!;
  const tokens = applied.find((f) => f.path === 'design-tokens.css')!;
  assert.ok(html.content.includes('href="./design-tokens.css"'));
  assert.ok(tokens.content.includes('Editorial Paper'));

  const reapplied = applyDesignSystemToFiles(applied, BUILTIN_DESIGN_SYSTEMS[2], 20);
  assert.equal(reapplied.length, 2);
  const htmlAgain = reapplied.find((f) => f.path === 'index.html')!;
  assert.equal(htmlAgain.content.match(/design-tokens\.css/g)?.length, 1);
});
