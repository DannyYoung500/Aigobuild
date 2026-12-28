import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProjectFile } from '../types';
import {
  applyElementEditToFiles,
  extractVisualEditRules,
  isTransparentColor,
  parsePxNumber,
  resetVisualEditRule,
  rgbToHex,
  sanitizeCssValue,
} from './visualEdits';

function makeFile(path: string, content: string): ProjectFile {
  return {
    id: path,
    path,
    language: path.endsWith('.html') ? 'html' : 'css',
    content,
    updatedAt: 1,
  };
}

test('rgbToHex converts rgb, rgba, and shorthand hex accurately', () => {
  assert.equal(rgbToHex('rgb(9, 9, 11)'), '#09090b');
  assert.equal(rgbToHex('rgba(255, 255, 255, 0.5)'), '#ffffff');
  assert.equal(rgbToHex('#abc'), '#aabbcc');
  assert.equal(rgbToHex('#112233'), '#112233');
  assert.equal(isTransparentColor('rgba(0, 0, 0, 0)'), true);
  assert.equal(isTransparentColor('rgb(0, 0, 0)'), false);
  assert.equal(parsePxNumber('24px', 16), 24);
});

test('sanitizeCssValue strips dangerous injection sequences', () => {
  assert.equal(sanitizeCssValue('16px; color: red'), '16px color: red');
  assert.equal(sanitizeCssValue('</style><script>alert(1)</script>'), 'scriptalert(1)/script');
  assert.equal(sanitizeCssValue('javascript:alert(1)'), null);
  assert.equal(sanitizeCssValue('url(https://evil.test/x)'), null);
  assert.equal(sanitizeCssValue('expression(alert(1))'), null);
});

test('applyElementEditToFiles updates leaf text and merges scoped style rules idempotently', () => {
  const initial = [
    makeFile(
      'index.html',
      '<!doctype html><html><head><title>App</title></head><body><h1 id="hero-title">Hello World</h1></body></html>'
    ),
  ];

  const first = applyElementEditToFiles(initial, 'index.html', {
    selector: '#hero-title',
    tag: 'h1',
    id: 'hero-title',
    originalText: 'Hello World',
    newText: 'Ship Faster',
    isLeafText: true,
    styles: {
      color: '#fafafa',
      fontSize: '42px',
    },
  });

  assert.equal(first.textUpdated, true);
  assert.equal(first.stylesUpdated, true);
  assert.equal(first.updatedPath, 'index.html');
  assert.match(first.files[0].content, /<h1 id="hero-title">Ship Faster<\/h1>/);
  assert.match(first.files[0].content, /color: #fafafa !important;/);

  // Second edit to same selector merges cleanly without duplicating style blocks
  const second = applyElementEditToFiles(first.files, 'index.html', {
    selector: '#hero-title',
    tag: 'h1',
    id: 'hero-title',
    styles: {
      fontSize: '48px',
      backgroundColor: '#09090b',
    },
  });

  const blockMatches = second.files[0].content.match(/data-aigobuild-edits="true"/g) ?? [];
  assert.equal(blockMatches.length, 1);
  const rules = extractVisualEditRules(second.files[0].content);
  assert.equal(rules['#hero-title'].color, '#fafafa');
  assert.equal(rules['#hero-title'].fontSize, '48px');
  assert.equal(rules['#hero-title'].backgroundColor, '#09090b');

  // Reset removes only that selector's override
  const reset = resetVisualEditRule(second.files, 'index.html', '#hero-title');
  assert.deepEqual(extractVisualEditRules(reset[0].content), {});
});

test('applyElementEditToFiles skips text overwrite when element has nested children', () => {
  const initial = [
    makeFile(
      'index.html',
      '<html><head></head><body><section id="wrap"><h2>Title</h2><p>Copy</p></section></body></html>'
    ),
  ];

  const result = applyElementEditToFiles(initial, 'index.html', {
    selector: '#wrap',
    tag: 'section',
    id: 'wrap',
    originalText: 'Title Copy',
    newText: 'Overwrite',
    isLeafText: false,
    styles: { padding: '24px' },
  });

  assert.equal(result.textUpdated, false);
  assert.equal(result.stylesUpdated, true);
  assert.ok(result.warning);
  assert.match(result.files[0].content, /<h2>Title<\/h2>/);
});

test('applyElementEditToFiles updates img src/alt safely and rejects unsafe URLs', () => {
  const initial = [
    makeFile(
      'index.html',
      '<html><head></head><body><img id="hero-img" src="https://example.com/old.png" alt="Old" /></body></html>'
    ),
  ];

  const bad = applyElementEditToFiles(initial, 'index.html', {
    selector: '#hero-img',
    tag: 'img',
    id: 'hero-img',
    originalSrc: 'https://example.com/old.png',
    newSrc: 'javascript:alert(1)',
    styles: {},
  });
  assert.equal(bad.imageUpdated, false);
  assert.ok(bad.warning);

  const good = applyElementEditToFiles(initial, 'index.html', {
    selector: '#hero-img',
    tag: 'img',
    id: 'hero-img',
    originalSrc: 'https://example.com/old.png',
    newSrc: 'https://example.com/new.webp',
    newAlt: 'Studio workspace preview',
    styles: { objectFit: 'cover', borderRadius: '12px' },
  });
  assert.equal(good.imageUpdated, true);
  assert.equal(good.stylesUpdated, true);
  assert.match(good.files[0].content, /src="https:\/\/example\.com\/new\.webp"/);
  assert.match(good.files[0].content, /alt="Studio workspace preview"/);
  assert.match(good.files[0].content, /object-fit: cover !important;/);
});

test('applyElementEditToFiles supports layout flex and gap rules', () => {
  const initial = [
    makeFile('index.html', '<html><head></head><body><div id="grid">A</div></body></html>'),
  ];
  const res = applyElementEditToFiles(initial, 'index.html', {
    selector: '#grid',
    tag: 'div',
    id: 'grid',
    styles: {
      display: 'flex',
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: '16px',
      lineHeight: '1.5',
    },
  });
  const rules = extractVisualEditRules(res.files[0].content);
  assert.equal(rules['#grid'].display, 'flex');
  assert.equal(rules['#grid'].gap, '16px');
  assert.equal(rules['#grid'].lineHeight, '1.5');
});
