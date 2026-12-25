import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DASHBOARD_QUICK_SUGGESTIONS,
  DASHBOARD_ROTATING_PROMPTS,
  deriveProjectName,
  formatFileSize,
  HERO_ROTATING_PROMPTS,
  PROMPT_CATEGORY_SUGGESTIONS,
  stepTypewriter,
  validateAttachmentFile,
} from './heroPrompts';

test('contains all 40 rotating prompts with zero Telegram references', () => {
  assert.equal(HERO_ROTATING_PROMPTS.length, 40);
  for (const p of HERO_ROTATING_PROMPTS) {
    assert.ok(p.trim().length > 15);
    assert.equal(p.toLowerCase().includes('telegram'), false);
  }
});

test('category suggestions cover all 8 required categories with zero Telegram references', () => {
  const labels = PROMPT_CATEGORY_SUGGESTIONS.map((c) => c.label);
  assert.deepEqual(labels, [
    'Websites',
    'SaaS Applications',
    'Dashboards',
    'E-commerce',
    'Social Platforms',
    'Business Tools',
    'AI Applications',
    'Marketplaces',
  ]);
  for (const c of PROMPT_CATEGORY_SUGGESTIONS) {
    assert.equal(c.prompt.toLowerCase().includes('telegram'), false);
  }
});

test('stepTypewriter progresses through typing, pausing, deleting, and wrapping', () => {
  const sample = ['Hi', 'Ok'];
  const s1 = stepTypewriter({ promptIndex: 0, charIndex: 0, phase: 'typing' }, sample);
  assert.equal(s1.text, 'H');
  assert.equal(s1.next.phase, 'typing');

  const s2 = stepTypewriter(s1.next, sample);
  assert.equal(s2.text, 'Hi');
  assert.equal(s2.next.phase, 'pausing');

  const s3 = stepTypewriter(s2.next, sample);
  assert.equal(s3.next.phase, 'deleting');

  const s4 = stepTypewriter({ promptIndex: 0, charIndex: 0, phase: 'deleting' }, sample);
  assert.equal(s4.next.promptIndex, 1);
  assert.equal(s4.next.phase, 'typing');

  const s5 = stepTypewriter({ promptIndex: 1, charIndex: 0, phase: 'deleting' }, sample);
  assert.equal(s5.next.promptIndex, 0);
});

test('validateAttachmentFile accepts valid images/docs and rejects invalid or oversized files', () => {
  assert.equal(validateAttachmentFile({ name: 'ui.png', type: 'image/png', size: 12000 }, 0), null);
  assert.equal(validateAttachmentFile({ name: 'spec.md', type: 'text/markdown', size: 400 }, 2), null);
  assert.ok(validateAttachmentFile({ name: 'huge.png', type: 'image/png', size: 5 * 1024 * 1024 }, 0));
  assert.ok(validateAttachmentFile({ name: 'app.exe', type: 'application/octet-stream', size: 200 }, 0));
  assert.ok(validateAttachmentFile({ name: 'extra.txt', type: 'text/plain', size: 100 }, 5));
  assert.equal(formatFileSize(1536), '1.5 KB');
});

test('dashboard rotating prompts combine 20 primary prompts with unique landing examples', () => {
  assert.ok(DASHBOARD_ROTATING_PROMPTS.length > 40);
  assert.equal(
    DASHBOARD_ROTATING_PROMPTS[0],
    'Build a complete SaaS application with authentication and billing.'
  );
  assert.equal(
    DASHBOARD_ROTATING_PROMPTS[19],
    'Create a modern business intelligence platform.'
  );
  const lowerSet = new Set(DASHBOARD_ROTATING_PROMPTS.map((p) => p.trim().toLowerCase()));
  assert.equal(lowerSet.size, DASHBOARD_ROTATING_PROMPTS.length);
  for (const p of DASHBOARD_ROTATING_PROMPTS) {
    assert.equal(p.toLowerCase().includes('telegram'), false);
  }
});

test('dashboard quick suggestions cover all 8 required labels', () => {
  assert.deepEqual(
    DASHBOARD_QUICK_SUGGESTIONS.map((s) => s.label),
    [
      'Website',
      'SaaS Application',
      'Dashboard',
      'E-commerce',
      'AI Application',
      'Social Platform',
      'Business Software',
      'Marketplace',
    ]
  );
  for (const s of DASHBOARD_QUICK_SUGGESTIONS) {
    assert.ok(s.prompt.trim().length > 30);
    assert.equal(s.prompt.toLowerCase().includes('telegram'), false);
  }
});

test('deriveProjectName strips leading verb prefixes and trims cleanly', () => {
  assert.equal(deriveProjectName('Build a modern SaaS billing platform with charts.'), 'Modern SaaS billing platform');
  assert.equal(deriveProjectName('Plan an online booking system.'), 'Online booking system');
  assert.equal(deriveProjectName('   '), 'Untitled Project');
});
