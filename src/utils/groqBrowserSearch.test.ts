import assert from 'node:assert/strict';
import test from 'node:test';
import { completeGroqBrowserSearch, shouldUseWebSearch } from '../../server/groqBrowserSearch.ts';

test('web search is enabled for explicit search and freshness requests', () => {
  assert.equal(shouldUseWebSearch('Search online for the latest React release'), true);
  assert.equal(shouldUseWebSearch('What is the current price of Bitcoin?'), true);
  assert.equal(shouldUseWebSearch('Give me recent updates this week'), true);
});

test('stable questions and ordinary conversation stay on the knowledge path', () => {
  assert.equal(shouldUseWebSearch('Hi'), false);
  assert.equal(shouldUseWebSearch('Explain how React hooks work'), false);
  assert.equal(shouldUseWebSearch('What is a closure in JavaScript?'), false);
});

test('browser search uses the server-side Groq tool and returns a final answer', async () => {
  let requestBody: Record<string, unknown> | undefined;
  let authorization = '';
  const result = await completeGroqBrowserSearch({
    apiKey: 'server-secret',
    systemInstruction: 'You are AigoBuild.',
    userContent: 'Search online for the latest release.',
    fetchImpl: async (_input, init) => {
      authorization = new Headers(init?.headers).get('authorization') ?? '';
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({
        choices: [{ message: { content: 'The latest release is 1.2.3.\n\nSources: https://example.com/releases' } }],
        usage: { prompt_tokens: 20, completion_tokens: 30 },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });

  assert.equal(result.text.includes('1.2.3'), true);
  assert.equal(result.result.inputTokens, 20);
  assert.equal(authorization, 'Bearer server-secret');
  assert.equal(requestBody?.stream, false);
  assert.deepEqual(requestBody?.tools, [{ type: 'browser_search' }]);
  assert.equal(requestBody?.tool_choice, 'auto');
});
