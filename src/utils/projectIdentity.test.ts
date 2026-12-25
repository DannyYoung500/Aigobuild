import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractMonogram,
  formatRelativeDate,
  inferProjectType,
  isValidProjectIconUrl,
} from './projectIdentity.ts';

test('inferProjectType respects explicit projectType and keywords', () => {
  assert.equal(
    inferProjectType({ name: 'Anything', description: '', projectType: 'commerce' }),
    'commerce'
  );
  assert.equal(
    inferProjectType({ name: 'Kanso Apparel', description: 'Checkout and cart' }),
    'commerce'
  );
  assert.equal(
    inferProjectType({ name: 'Metrics Hub', description: 'Weekly KPI dashboard' }),
    'dashboard'
  );
  assert.equal(
    inferProjectType({ name: 'Monolith', description: 'B2B SaaS subscription workspace' }),
    'saas'
  );
  assert.equal(
    inferProjectType({ name: 'Landing Page', description: 'Simple company site' }),
    'web'
  );
});

test('formatRelativeDate formats human intervals accurately', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeDate(now - 10_000, now), 'Just now');
  assert.equal(formatRelativeDate(now - 5 * 60_000, now), '5m ago');
  assert.equal(formatRelativeDate(now - 3 * 3_600_000, now), '3h ago');
  assert.equal(formatRelativeDate(now - 2 * 86_400_000, now), '2d ago');
});

test('isValidProjectIconUrl allows safe URLs and rejects dangerous or oversized inputs', () => {
  assert.equal(isValidProjectIconUrl('https://example.com/icon.png'), true);
  assert.equal(isValidProjectIconUrl('/favicon.svg'), true);
  assert.equal(isValidProjectIconUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isValidProjectIconUrl('javascript:alert(1)'), false);
  assert.equal(isValidProjectIconUrl('//evil.example.com/x.png'), false);
  assert.equal(isValidProjectIconUrl('http://insecure.example.com/x.png'), false);
  assert.equal(isValidProjectIconUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(
    isValidProjectIconUrl('data:image/png;base64,' + 'A'.repeat(280_000)),
    false
  );
});

test('extractMonogram produces clean 1-2 character uppercase labels', () => {
  assert.equal(extractMonogram('AigoBuild Studio'), 'AS');
  assert.equal(extractMonogram('Monolith'), 'MO');
  assert.equal(extractMonogram('   '), 'P');
});
