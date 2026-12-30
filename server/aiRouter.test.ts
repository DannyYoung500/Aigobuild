import assert from 'node:assert/strict';
import test from 'node:test';
import {
  executeFreeAutoChat,
  FREE_POOL_MODELS,
  PAID_ONLY_MODEL_IDS,
  probeGroqConnectivity,
  RouterHealthTracker,
  sanitizeDiagnosticMessage,
  selectAutoFreeCandidates,
} from './aiRouter.ts';

function sseResponse(chunks: string[], headers: Record<string, string> = {}): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const c of chunks) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`));
      }
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream', ...headers },
  });
}

test('Free Auto selects Groq models by task and never includes paid-only models', () => {
  const tracker = new RouterHealthTracker();

  const buildCandidates = selectAutoFreeCandidates({
    task: 'build',
    configuredProviders: { groq: true, openai: true, anthropic: true, gemini: true },
    ownerFreeAllowlist: ['gpt-4o-mini', 'claude-3-5-sonnet-latest', 'llama-3.3-70b-versatile', 'openai/gpt-oss-120b'],
    tracker,
  });
  assert.equal(buildCandidates[0]?.id, 'llama-3.3-70b-versatile');
  assert.equal(buildCandidates.every((m) => !PAID_ONLY_MODEL_IDS.has(m.id)), true);

  const titleCandidates = selectAutoFreeCandidates({
    task: 'title',
    configuredProviders: { groq: true },
    tracker,
  });
  assert.equal(titleCandidates[0]?.id, 'llama-3.1-8b-instant');

  const noGroq = selectAutoFreeCandidates({
    task: 'chat',
    configuredProviders: { groq: false, openai: true, anthropic: true, gemini: true },
    tracker,
  });
  assert.deepEqual(noGroq, []);
});

test('Free Auto falls back to next Groq free model on 429 rate limit and sets cooldown', async () => {
  const tracker = new RouterHealthTracker();
  const calledModels: string[] = [];
  const deltas: string[] = [];

  const outcome = await executeFreeAutoChat({
    task: 'build',
    groqApiKey: 'test-key-never-logged',
    systemInstruction: 'sys',
    userContent: 'Build a counter',
    tracker,
    fetchImpl: async (_url, init) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
      const model = parsed.model ?? '';
      calledModels.push(model);
      if (model === 'llama-3.3-70b-versatile') {
        return new Response(JSON.stringify({ error: { message: 'Rate limit reached' } }), {
          status: 429,
          headers: { 'retry-after': '30', 'x-ratelimit-remaining-requests': '0' },
        });
      }
      return sseResponse(['Hello ', 'world!'], { 'x-ratelimit-remaining-requests': '29' });
    },
    onDelta: (t) => deltas.push(t),
  });

  assert.equal(calledModels.length, 2);
  assert.equal(calledModels[0], 'llama-3.3-70b-versatile');
  assert.equal(outcome.model.id, 'openai/gpt-oss-120b');
  assert.equal(deltas.join(''), 'Hello world!');
  assert.equal(outcome.attempts.length, 2);
  assert.equal(outcome.attempts[0]?.ok, false);
  assert.equal(outcome.attempts[0]?.category, 'rate_limit');
  assert.equal(tracker.isInCooldown('llama-3.3-70b-versatile'), true);
  assert.equal(tracker.isInCooldown('openai/gpt-oss-120b'), false);

  // Subsequent request avoids the rate-limited model
  const nextCandidates = selectAutoFreeCandidates({
    task: 'build',
    configuredProviders: { groq: true },
    tracker,
  });
  assert.equal(nextCandidates[0]?.id, 'openai/gpt-oss-120b');
});

test('Free Auto stops retrying same provider on auth error (401) and never falls back to paid', async () => {
  const tracker = new RouterHealthTracker();
  const calledModels: string[] = [];

  await assert.rejects(
    () =>
      executeFreeAutoChat({
        task: 'chat',
        groqApiKey: 'gsk_supersecretkey123456',
        systemInstruction: 'sys',
        userContent: 'Hi',
        tracker,
        fetchImpl: async (_url, init) => {
          const parsed = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
          calledModels.push(parsed.model ?? '');
          return new Response(JSON.stringify({ error: { message: 'Invalid API key gsk_supersecretkey123456' } }), {
            status: 401,
          });
        },
        onDelta: () => {},
      }),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(err.message.includes('gsk_supersecretkey123456'), false);
      assert.equal(err.message.includes('401'), true);
      return true;
    }
  );

  // Only 1 call made because auth_error poisons that provider for this request
  assert.equal(calledModels.length, 1);
});

test('probeGroqConnectivity checks model availability without exposing secrets', async () => {
  const missing = await probeGroqConnectivity({ apiKey: '' });
  assert.equal(missing.configured, false);
  assert.equal(missing.reachable, false);
  assert.equal(missing.unavailablePoolModels.length, FREE_POOL_MODELS.length);

  const ok = await probeGroqConnectivity({
    apiKey: 'gsk_secretvalue999999',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          data: [
            { id: 'llama-3.3-70b-versatile' },
            { id: 'llama-3.1-8b-instant' },
            { id: 'whisper-large-v3' },
          ],
        }),
        {
          status: 200,
          headers: { 'x-ratelimit-remaining-requests': '100', 'x-ratelimit-reset-requests': '12s' },
        }
      ),
  });

  assert.equal(ok.configured, true);
  assert.equal(ok.reachable, true);
  assert.equal(ok.authenticated, true);
  assert.equal(ok.rateLimitRemaining, 100);
  assert.deepEqual(ok.availablePoolModels, ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']);
  assert.equal(ok.unavailablePoolModels.includes('openai/gpt-oss-120b'), true);
  assert.equal(JSON.stringify(ok).includes('gsk_secretvalue999999'), false);
});

test('sanitizeDiagnosticMessage redacts keys and bearer tokens', () => {
  const clean = sanitizeDiagnosticMessage('Error with gsk_abcdef1234567890 and Bearer my-token-xyz');
  assert.equal(clean.includes('gsk_abcdef1234567890'), false);
  assert.equal(clean.includes('my-token-xyz'), false);
  assert.equal(clean.includes('[redacted]'), true);
});
