import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStepPrompt, extractPlanSteps } from './planParser.ts';

test('extractPlanSteps prioritizes markdown checkboxes', () => {
  const md = `
## Verification
- [ ] Build the responsive header
- [x] Define color tokens
- [ ] Wire task filtering logic
`;
  const steps = extractPlanSteps(md);
  assert.equal(steps.length, 3);
  assert.equal(steps[0].title, 'Build the responsive header');
  assert.equal(steps[0].checked, false);
  assert.equal(steps[1].checked, true);
});

test('extractPlanSteps parses numbered lists and ignores clarifying questions', () => {
  const md = `
1. Who is your target audience?
2. Create **index.html** semantic structure
3. Add \`styles.css\` monochrome theme
4. Implement client-side sorting in app.js
`;
  const steps = extractPlanSteps(md);
  assert.equal(steps.length, 3);
  assert.equal(steps[0].title, 'Create index.html semantic structure');
  assert.equal(steps[1].title, 'Add styles.css monochrome theme');
});

test('buildStepPrompt includes step title and completion progress', () => {
  const prompt = buildStepPrompt(
    { id: 's2', title: 'Add state persistence', checked: false },
    [{ id: 's1', title: 'Create layout', checked: true }],
    3
  );
  assert.match(prompt, /2\/3/);
  assert.match(prompt, /Add state persistence/);
  assert.match(prompt, /Create layout/);
});
