import assert from 'node:assert/strict';
import test from 'node:test';
import type { ProjectFile } from '../types';
import {
  buildChatFollowUpSuggestions,
  buildPreviewQuickActions,
  detectAppArchetype,
} from './previewQuickActions';

function makeFile(path: string, content: string): ProjectFile {
  return {
    id: path,
    path,
    language: path.endsWith('.css') ? 'css' : path.endsWith('.js') ? 'javascript' : 'html',
    content,
    updatedAt: Date.now(),
  };
}

test('detectAppArchetype identifies ecommerce, dashboard, form, landing, and general projects', () => {
  assert.equal(
    detectAppArchetype([makeFile('index.html', '<main><h1>Featured Products</h1><p>€ 1,290</p><button>Add to cart</button></main>')]),
    'ecommerce'
  );
  assert.equal(
    detectAppArchetype([makeFile('index.html', '<aside class="sidebar">Analytics Dashboard</aside><div class="kpi">Revenue</div>')]),
    'dashboard'
  );
  assert.equal(
    detectAppArchetype([makeFile('index.html', '<form><input type="email" /><input type="password" /><button>Sign in</button></form>')]),
    'form'
  );
  assert.equal(
    detectAppArchetype([makeFile('index.html', '<section class="hero"><h1>Launch</h1><section id="pricing">Pricing</section></section>')]),
    'landing'
  );
  assert.equal(detectAppArchetype([]), 'general');
});

test('buildPreviewQuickActions prioritizes error fix and includes ecommerce cart action', () => {
  const files = [makeFile('index.html', '<section><h1>Shop</h1><p>$45</p><div>Product card</div></section>')];
  const actions = buildPreviewQuickActions({
    files,
    errorCount: 2,
    hasEntry: true,
    inspectMode: false,
  });

  assert.equal(actions[0].id, 'fix-errors');
  assert.equal(actions[0].label, 'Fix 2 errors');
  assert.ok(actions.some((a) => a.id === 'add-cart'));
  assert.ok(actions.some((a) => a.id === 'visual-edit' && a.label === 'Visual edit'));
  assert.ok(actions.some((a) => a.id === 'capture-shot'));
});

test('buildPreviewQuickActions toggles visual edit label when inspect mode is active and omits frame actions without entry', () => {
  const activeActions = buildPreviewQuickActions({
    files: [makeFile('index.html', '<h1>Hello</h1>')],
    errorCount: 0,
    hasEntry: true,
    inspectMode: true,
  });
  assert.ok(activeActions.some((a) => a.id === 'visual-edit' && a.label === 'Exit edit'));
  assert.ok(!activeActions.some((a) => a.id === 'fix-errors'));

  const emptyActions = buildPreviewQuickActions({
    files: [],
    errorCount: 0,
    hasEntry: false,
  });
  assert.ok(!emptyActions.some((a) => a.id === 'visual-edit'));
  assert.ok(!emptyActions.some((a) => a.id === 'capture-shot'));
});

test('buildChatFollowUpSuggestions handles streaming, plan mode, build mode, and error states', () => {
  assert.deepEqual(
    buildChatFollowUpSuggestions({ hasFiles: true, hasErrors: false, lastMode: 'build', streaming: true }),
    []
  );
  const planChips = buildChatFollowUpSuggestions({ hasFiles: false, hasErrors: false, lastMode: 'plan', streaming: false });
  assert.equal(planChips.some((c) => /build.*plan/i.test(c.label)), false);

  const buildChips = buildChatFollowUpSuggestions({ hasFiles: true, hasErrors: true, lastMode: 'build', streaming: false });
  assert.equal(buildChips[0].id, 'fix-detected-errors');
  assert.ok(buildChips.some((c) => c.action === 'preview'));
  assert.ok(buildChips.length <= 4);
});
