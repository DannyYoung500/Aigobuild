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

test('browser search streams real source records and the final answer', async () => {
  let requestBody: Record<string, unknown> | undefined;
  let authorization = '';
  const events = [
    { choices: [{ delta: { executed_tools: [{ type: 'browser_search', search_results: { results: [
      { title: 'Official documentation', url: 'https://docs.example.com/start', content: 'Start here.' },
    ] } }] } }] },
    { choices: [{ delta: { content: 'The latest release is 1.2.3.' } }] },
    { choices: [], usage: { prompt_tokens: 20, completion_tokens: 30 } },
  ];
  const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n';
  const receivedSources: Array<Array<{ title: string; url: string; snippet: string; domain: string }>> = [];
  const receivedActivities: string[] = [];
  const result = await completeGroqBrowserSearch({
    apiKey: 'server-secret',
    systemInstruction: 'You are AigoBuild.',
    userContent: 'Search online for the latest release.',
    fetchImpl: async (_input, init) => {
      authorization = new Headers(init?.headers).get('authorization') ?? '';
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    },
    onSources: (sources) => receivedSources.push(sources),
    onActivity: (message) => receivedActivities.push(message),
  });

  assert.equal(result.text, 'The latest release is 1.2.3.');
  assert.equal(result.result.inputTokens, 20);
  assert.equal(result.result.outputTokens, 30);
  assert.equal(authorization, 'Bearer server-secret');
  assert.equal(requestBody?.stream, true);
  assert.deepEqual(requestBody?.tools, [{ type: 'browser_search' }]);
  assert.equal(requestBody?.tool_choice, 'required');
  assert.equal(result.sources.length, 1);
  assert.equal(result.sources[0].domain, 'docs.example.com');
  assert.equal(receivedSources.length, 1);
  assert.match(receivedActivities[0], /1 source pages/);
});
