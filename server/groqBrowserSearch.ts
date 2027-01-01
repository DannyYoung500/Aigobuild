import { isResearchRequest } from '../src/utils/aiIntent.ts';\n\nimport type { AiCatalogModel, GroqStreamResult } from './aiRouter.ts';

export interface GroqBrowserSearchResult {
  text: string;
  model: AiCatalogModel;
  result: GroqStreamResult;
}

/**
 * Detect requests that need fresh external information. Stable questions and
 * normal conversation stay on the fast knowledge-only path.
 */
export function shouldUseWebSearch(message: string): boolean {
  const text = message.trim();
  if (!text) return false;
  return /\b(search (?:the )?web|search online|look (?:it|this|that) up|find (?:the )?latest|latest (?:news|updates|version|price)|current (?:price|news|status|version|rate)|as of (?:today|now)|today's|right now|this week|recent (?:news|updates|changes)|compare (?:the )?latest)\b/i.test(text);
}

/**
 * Uses Groq's server-side browser_search tool. The API key never leaves the
 * server. Groq currently documents this built-in tool for GPT-OSS 20B/120B.
 */
export async function completeGroqBrowserSearch(input: {
  apiKey: string;
  systemInstruction: string;
  userContent: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  modelId?: 'openai/gpt-oss-20b' | 'openai/gpt-oss-120b';
}): Promise<GroqBrowserSearchResult> {
  const fetchFn = input.fetchImpl ?? fetch;
  const modelId = input.modelId ?? 'openai/gpt-oss-20b';
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 60_000);
  try {
    const response = await fetchFn('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: modelId,
        stream: false,
        temperature: 0.3,
        max_completion_tokens: 4096,
        reasoning_effort: 'low',
        tool_choice: 'auto',
        tools: [{ type: 'browser_search' }],
        messages: [
          { role: 'system', content: input.systemInstruction + '\\n\\nFor time-sensitive facts or explicit web-search requests, use browser search, verify the sources, and cite them in your answer. For stable facts, answer from your own knowledge without searching.' },
          { role: 'user', content: input.userContent },
        ],
      }),
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      let detail = 'The web search provider could not complete the request.';
      try {
        const parsed = JSON.parse(body) as { error?: { message?: string } };
        if (parsed.error?.message) detail = parsed.error.message;
      } catch { /* keep safe fallback */ }
      throw new Error(`Groq browser search failed (HTTP ${response.status}): ${detail.slice(0, 240)}`);
    }
    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const content = payload.choices?.[0]?.message?.content;
    const text = typeof content === 'string'
      ? content.trim()
      : Array.isArray(content)
        ? content.map((part) => part.text ?? '').join('').trim()
        : '';
    if (!text) throw new Error('The web search provider returned an empty answer. Please try again.');
    const model: AiCatalogModel = {
      id: modelId,
      provider: 'groq',
      selectionId: 'auto',
      label: modelId.endsWith('120b') ? 'GPT-OSS 120B · Web search' : 'GPT-OSS 20B · Web search',
      fullLabel: `OpenAI ${modelId.endsWith('120b') ? 'GPT-OSS 120B' : 'GPT-OSS 20B'} (Groq Browser Search)`,
      description: 'Fast web-grounded answers using Groq browser search.',
      tier: 'free',
      category: 'free',
      isFree: true,
      tasks: ['chat', 'plan'],
      taskPriority: { chat: 100, plan: 100 },
      contextWindow: 131072,
      baseCreditHint: 0,
    };
    return {
      text,
      model,
      result: {
        model: modelId,
        inputTokens: payload.usage?.prompt_tokens ?? 0,
        outputTokens: payload.usage?.completion_tokens ?? 0,
        latencyMs: Date.now() - startedAt,
        rateLimitRemaining: null,
        rateLimitReset: null,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}
