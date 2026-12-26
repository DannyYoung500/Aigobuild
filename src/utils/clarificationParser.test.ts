import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatClarificationAnswers,
  getClarificationProgress,
  parsePlanMessage,
} from './clarificationParser.ts';

test('parsePlanMessage extracts structured clarification block and hides raw JSON', () => {
  const raw = `I'd like to confirm two details before drafting your plan.

<<<CLARIFICATION_QUESTIONS>>>
{
  "title": "Shape your workspace",
  "questions": [
    {
      "id": "focus",
      "question": "What should we focus on first?",
      "optional": false,
      "options": [
        { "label": "Core MVP workflow", "description": "Fastest runnable app", "recommended": true },
        { "label": "Full multi-page app", "recommended": true }
      ]
    },
    {
      "id": "storage",
      "question": "How should data persist?",
      "optional": true,
      "options": ["Local browser storage", "Static starter data"]
    }
  ]
}
<<<END_CLARIFICATION_QUESTIONS>>>`;

  const parsed = parsePlanMessage(raw);
  assert.equal(parsed.hasIncompleteBlock, false);
  assert.equal(parsed.cleanText, "I'd like to confirm two details before drafting your plan.");
  assert.ok(parsed.flow);
  assert.equal(parsed.flow.title, 'Shape your workspace');
  assert.equal(parsed.flow.questions.length, 2);
  // Only the first recommended flag is kept
  assert.equal(parsed.flow.questions[0].options[0].recommended, true);
  assert.equal(parsed.flow.questions[0].options[1].recommended, false);
  assert.equal(parsed.flow.questions[1].options[0].label, 'Local browser storage');
});

test('parsePlanMessage detects incomplete streaming block without leaking raw JSON', () => {
  const partial = `Let me ask a quick question.\n<<<CLARIFICATION_QUESTIONS>>>\n{"title":"Half`;
  const parsed = parsePlanMessage(partial);
  assert.equal(parsed.hasIncompleteBlock, true);
  assert.equal(parsed.cleanText, 'Let me ask a quick question.');
  assert.equal(parsed.flow, null);
});

test('parsePlanMessage falls back cleanly to markdown questions', () => {
  const md = `Here are two questions:\n- Who is the primary audience for this app?\n- Should it support offline editing?`;
  const parsed = parsePlanMessage(md);
  assert.equal(parsed.hasIncompleteBlock, false);
  assert.ok(parsed.flow);
  assert.equal(parsed.flow.questions.length, 2);
  assert.equal(parsed.flow.questions[0].options.length, 0);
});

test('getClarificationProgress clamps bounds accurately', () => {
  assert.deepEqual(getClarificationProgress(0, 5), { current: 1, total: 5, percent: 20 });
  assert.deepEqual(getClarificationProgress(4, 5), { current: 5, total: 5, percent: 100 });
  assert.deepEqual(getClarificationProgress(99, 3), { current: 3, total: 3, percent: 100 });
});

test('formatClarificationAnswers handles answered and skipped questions clearly', () => {
  const msg = formatClarificationAnswers(
    'Project scope',
    [
      { id: 'q1', question: 'Main focus?', optional: false, options: [] },
      { id: 'q2', question: 'Theme preference?', optional: true, options: [] },
    ],
    {
      q1: { value: 'Core MVP workflow', isCustom: false, skipped: false },
      q2: { value: '', isCustom: false, skipped: true },
    },
    'build'
  );
  assert.match(msg, /build the complete application/i);
  assert.match(msg, /Core MVP workflow/);
  assert.match(msg, /Skipped/);
});
