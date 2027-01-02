import { isResearchRequest } from '../src/utils/aiIntent.ts';
import type { AiCatalogModel, GroqStreamResult } from './aiRouter.ts';
import { extractGroqSearchSources, type WebSearchSource } from './webSearchSources.ts';

export interface GroqBrowserSearchResult {
  text: string;
  model: AiCatalogModel;
  result: GroqStreamResult;
  sources: WebSearchSource[];
}

export function shouldUseWebSearch(message: string): boolean {
  return isResearchRequest(message);
}

export async function completeGroqBrowserSearch(input: {
  apiKey: string;
  systemInstruction: string;
  userContent: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  modelId?: 'openai/gpt-oss-20b' | 'openai/gpt-oss-120b';
  onSources?: (sources: WebSearchSource[]) => void;
  onActivity?: (message: string) => void;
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
        stream: true,
        temperature: 0.3,
        max_completion_tokens: 4096,
        reasoning_effort: 'low',
        tool_choice: 'required',
        tools: [{ type: 'browser_search' }],
        messages: [
          {
            role: 'system',
            content: input.systemInstruction + '\n\nFor time-sensitive facts or explicit web-search requests, use browser search, verify the sources, and cite them in your answer. For stable facts, answer from your own knowledge without searching.',
          },
          { role: 'user', content: input.userContent },
        ],
      }),
    });

    if (!response.ok || !response.body) {
      const body = await response.text().catch(() => '');
      let detail = 'The web search provider could not complete the request.';
      try {
        const parsed = JSON.parse(body) as { error?: { message?: string } };
        if (parsed.error?.message) detail = parsed.error.message;
      } catch { /* keep safe fallback */ }
      throw new Error(`Groq browser search failed (HTTP ${response.status}): ${detail.slice(0, 240)}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let text = '';
    let inputTokens = 0;
    let outputTokens = 0;
    let sources: WebSearchSource[] = [];
    let lastSourceCount = 0;

    const consumeEvent = (rawEvent: string) => {
      const dataLine = rawEvent.split('\n').find((line) => line.trimStart().startsWith('data:'));
      if (!dataLine) return;
      const raw = dataLine.trim().slice(5).trim();
      if (!raw || raw === '[DONE]') return;

      let chunk: {
        choices?: Array<{
          delta?: {
            content?: string | null;
            executed_tools?: unknown;
          };
        }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      try {
        chunk = JSON.parse(raw);
      } catch {
        return;
      }

      const delta = chunk.choices?.[0]?.delta;
      if (typeof delta?.content === 'string') text += delta.content;
      if (Array.isArray(delta?.executed_tools)) {
        const nextSources = extractGroqSearchSources(delta.executed_tools, 12);
        if (nextSources.length > 0) {
          const merged = [...sources, ...nextSources];
          const seen = new Set<string>();
          sources = merged.filter((source) => {
            if (seen.has(source.url)) return false;
            seen.add(source.url);
            return true;
          }).slice(0, 12);
          if (sources.length > lastSourceCount) {
            lastSourceCount = sources.length;
            input.onSources?.(sources);
            input.onActivity?.(`Found ${sources.length} source pages across ${new Set(sources.map((source) => source.domain)).size} websites`);
          }
        }
      }
      if (typeof chunk.usage?.prompt_tokens === 'number') inputTokens = chunk.usage.prompt_tokens;
      if (typeof chunk.usage?.completion_tokens === 'number') outputTokens = chunk.usage.completion_tokens;
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? '';
      for (const event of events) consumeEvent(event);
    }
    buffer += decoder.decode();
    if (buffer.trim()) consumeEvent(buffer);

    text = text.trim();
    if (!text) throw new Error('The web search provider returned an empty answer. Please try again.');

    const model: AiCatalogModel = {
      id: modelId,
      provider: 'groq',
      selectionId: 'auto',
      label: modelId.endsWith('120b') ? 'GPT-OSS 120B · Web search' : 'GPT-OSS 20B · Web search',
      fullLabel: `OpenAI ${modelId.endsWith('120b') ? 'GPT-OSS 120B' : 'GPT-OSS 20B'} (Groq Browser Search)`,
      description: 'Free web-grounded answers using Groq browser search.',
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
      sources,
      result: {
        model: modelId,
        inputTokens,
        outputTokens,
        latencyMs: Date.now() - startedAt,
        rateLimitRemaining: null,
        rateLimitReset: null,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}
