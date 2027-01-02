import assert from 'node:assert/strict';
import test from 'node:test';
import { isConversationalTurn, isResearchFollowUp } from './aiIntent.ts';

test('routes greetings and acknowledgements to ordinary chat', () => {
  for (const message of ['Hi', 'Hello!', 'Hey there', 'Good morning', 'Thanks', 'How are you?']) {
    assert.equal(isConversationalTurn(message), true, message);
  }
});

test('routes short direct information questions to ordinary chat', () => {
  assert.equal(isConversationalTurn('What is React?'), true);
  assert.equal(isConversationalTurn('How does authentication work?'), true);
});

test('does not mistake explicit project work for casual chat', () => {
  assert.equal(isConversationalTurn('Help me build a Telegram mini app'), false);
  assert.equal(isConversationalTurn('Please fix the login error'), false);
  assert.equal(isConversationalTurn('Plan an e-commerce website'), false);
});

test('does not classify empty messages as conversational turns', () => {
  assert.equal(isConversationalTurn('   '), false);
});

test('treats generic web-search capability questions as conversation', () => {
  assert.equal(isConversationalTurn('Can you search online'), true);
  assert.equal(isConversationalTurn('Can you browse the web?'), true);
  assert.equal(isConversationalTurn('Could you look online?'), true);
  assert.equal(isConversationalTurn('Can you search online for the latest AI news?'), false);
  assert.equal(isConversationalTurn('Search the best free AI that can code'), false);
});

test('recognizes direct research requests as research, not implementation', async () => {
  const { isResearchRequest } = await import('./aiIntent.ts');
  assert.equal(isResearchRequest('Search the best free AI that can code'), true);
  assert.equal(isResearchRequest('Find the latest free coding assistants'), true);
  assert.equal(isResearchRequest('Research current AI coding tools'), true);
  assert.equal(isResearchRequest('Build a coding assistant'), false);
});


test('keeps short topical follow-ups conversational', () => {
  assert.equal(isConversationalTurn('What of TikTok'), true);
  assert.equal(isConversationalTurn('What about Instagram?'), true);
  assert.equal(isConversationalTurn('And Facebook?'), true);
});

test('continues an explicit web-research thread for short follow-up questions', () => {
  const messages = [
    { role: 'user' as const, content: 'Search online for the popular YouTuber' },
    { role: 'assistant' as const, content: 'MrBeast is one of the most popular YouTubers.' },
    { role: 'user' as const, content: 'What of TikTok' },
  ];
  assert.equal(isResearchFollowUp(messages), true);
});

test('does not turn unrelated short questions into web research', () => {
  const messages = [
    { role: 'user' as const, content: 'Search online for the popular YouTuber' },
    { role: 'assistant' as const, content: 'MrBeast is one of the most popular YouTubers.' },
    { role: 'user' as const, content: 'How are you?' },
  ];
  assert.equal(isResearchFollowUp(messages), false);
});
