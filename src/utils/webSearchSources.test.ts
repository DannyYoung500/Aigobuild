import test from 'node:test';
import assert from 'node:assert/strict';
import { extractGroqSearchSources } from '../../server/webSearchSources.ts';

test('extracts trusted display fields from actual Groq search result objects', () => {
  const sources = extractGroqSearchSources([
    { type: 'browser_search', search_results: { results: [
      { title: 'Example Docs', url: 'https://docs.example.com/guide', content: 'Official guide with setup details.', score: 0.92 },
      { title: 'Example Blog', url: 'https://blog.example.com/post', content: 'A useful explanation.' },
    ] } },
  ]);
  assert.deepEqual(sources, [
    { title: 'Example Docs', url: 'https://docs.example.com/guide', snippet: 'Official guide with setup details.', domain: 'docs.example.com' },
    { title: 'Example Blog', url: 'https://blog.example.com/post', snippet: 'A useful explanation.', domain: 'blog.example.com' },
  ]);
});

test('rejects unsafe URLs, malformed results, and duplicate URLs', () => {
  const sources = extractGroqSearchSources([
    { search_results: { results: [
      { title: 'Safe', url: 'https://example.com/a', content: 'A' },
      { title: 'Duplicate', url: 'https://example.com/a#top', content: 'B' },
      { title: 'Insecure', url: 'javascript:alert(1)', content: 'C' },
      { title: 'Credentials', url: 'https://user:pass@example.com', content: 'D' },
      { title: 'Bad', url: 'not a URL', content: 'E' },
    ] } },
  ]);
  assert.deepEqual(sources, [
    { title: 'Safe', url: 'https://example.com/a', snippet: 'A', domain: 'example.com' },
  ]);
});

test('limits source count and truncates untrusted titles and snippets', () => {
  const results = Array.from({ length: 15 }, (_, i) => ({
    title: 'T'.repeat(300),
    url: `https://site${i}.example.com/page`,
    content: 'S'.repeat(800),
  }));
  const sources = extractGroqSearchSources([{ search_results: { results } }]);
  assert.equal(sources.length, 12);
  assert.equal(sources[0].title.length, 180);
  assert.equal(sources[0].snippet.length, 320);
});
