import { supabase } from '../lib/supabase';
import type { AiMode, AiProvider, ProjectFile, PromptAttachment, ReasoningLevel } from '../types';

export interface ToolContextItem {
  provider: string;
  label: string;
  summary: string;
}

export interface AiProviderStatus {
  id: AiProvider;
  name: string;
  label?: string;
  model: string;
  description?: string;
  category?: 'free' | 'paid';
  tier?: 'free' | 'standard' | 'advanced';
  isFree?: boolean;
  configured: boolean;
  source: 'workspace' | 'server' | 'none';
  allowed?: boolean;
  lockReason?: string | null;
  creditsPerChat?: number;
  creditsPerBuild?: number;
  availablePoolCount?: number;
}

export interface AiStreamMeta {
  provider: string;
  model: string;
  label?: string;
  routedBy: 'auto' | 'manual';
  isFree: boolean;
  fallbackAttempt?: number;
}

export interface AiStreamActivity {
  category: 'thinking' | 'tool';
  message: string;
}

export interface WebSearchSource {
  title: string;
  url: string;
  snippet: string;
  domain: string;
}

export interface StreamChatParams {
  mode: AiMode;
  provider?: AiProvider;
  reasoning: ReasoningLevel;
  projectName: string;
  projectId?: string;
  workspaceId?: string | null;
  selectedConnectorIds?: string[];
  toolContext?: ToolContextItem[];
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  files: ProjectFile[];
  attachments?: PromptAttachment[];
  operationType?: 'build' | 'edit' | 'chat' | 'fix_error';
  complexity?: string;
  idempotencyKey?: string;
  approvedCredits?: number;
  signal?: AbortSignal;
  onMeta?: (meta: AiStreamMeta) => void;
  onActivity?: (activity: AiStreamActivity) => void;
  onSources?: (sources: WebSearchSource[]) => void;
  onDelta: (chunk: string) => void;
}

export async function checkAiHealth(): Promise<{
  ok: boolean;
  aiConfigured: boolean;
  freeAutoConfigured?: boolean;
  model: string;
}> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Could not reach the AigoBuild API server.');
  }
  return res.json();
}

async function attachBearerToken(headers: Record<string, string>): Promise<void> {
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // Proceed unauthenticated when session lookup fails
  }
}

export async function fetchAiProviders(workspaceId?: string | null): Promise<AiProviderStatus[]> {
  const headers: Record<string, string> = {};
  await attachBearerToken(headers);
  const qs = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : '';
  const res = await fetch(`/api/ai/providers${qs}`, { headers });
  if (!res.ok) {
    throw new Error('Could not check AI provider availability.');
  }
  const data = (await res.json()) as { providers?: AiProviderStatus[] };
  return data.providers ?? [];
}

export async function generateProjectTitle(prompt: string): Promise<string | null> {
  try {
    const res = await fetch('/api/ai/title', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string };
    return data.title?.trim() || null;
  } catch {
    return null;
  }
}

export async function streamAiChat(params: StreamChatParams): Promise<string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  await attachBearerToken(headers);

  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      mode: params.mode,
      provider: params.provider ?? 'auto',
      reasoning: params.reasoning,
      projectName: params.projectName,
      projectId: params.projectId,
      workspaceId: params.workspaceId ?? undefined,
      selectedConnectorIds: params.selectedConnectorIds,
      toolContext: params.toolContext ?? [],
      messages: params.messages.slice(-24),
      files: params.files.slice(0, 16).map((f) => ({
        path: f.path,
        content: f.content,
      })),
      attachments: (params.attachments ?? []).slice(0, 5).map((a) => ({
        name: a.name,
        mimeType: a.mimeType,
        kind: a.kind,
        data: a.data,
      })),
      ...(params.operationType ? { operationType: params.operationType } : {}),
      ...(params.complexity ? { complexity: params.complexity } : {}),
      ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
      ...(typeof params.approvedCredits === 'number' ? { approvedCredits: params.approvedCredits } : {}),
    }),
  });

  if (!res.ok) {
    let message =
      res.status === 404
        ? 'AI backend endpoint (/api/ai/chat) was not found (404). Make sure the server API function is deployed and routing /api/* correctly.'
        : `AI request failed (${res.status}).`;
    try {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as { error?: string };
        if (data.error) message = data.error;
      }
    } catch {
      // Keep descriptive default error
    }
    throw new Error(message);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.body || (!contentType.includes('text/event-stream') && contentType.includes('text/html'))) {
    throw new Error('The server returned an unexpected response instead of an AI stream. Verify /api/ai/chat backend routing.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      let event: {
        type?: string;
        text?: string;
        error?: string;
        provider?: string;
        model?: string;
        label?: string;
        routedBy?: 'auto' | 'manual';
        isFree?: boolean;
        fallbackAttempt?: number;
        category?: 'thinking' | 'tool';
        message?: string;
        sources?: WebSearchSource[];
      };
      try {
        event = JSON.parse(jsonStr);
      } catch {
        continue;
      }
      if (event.type === 'activity' && event.category && event.message) {
        params.onActivity?.({ category: event.category, message: event.message });
      } else if (event.type === 'sources' && Array.isArray(event.sources)) {
        params.onSources?.(event.sources);
      } else if (event.type === 'meta' && event.provider && event.model) {
        params.onMeta?.({
          provider: event.provider,
          model: event.model,
          label: event.label,
          routedBy: event.routedBy ?? 'auto',
          isFree: Boolean(event.isFree),
          fallbackAttempt: event.fallbackAttempt,
        });
      } else if (event.type === 'delta' && event.text) {
        fullText += event.text;
        params.onDelta(event.text);
      } else if (event.type === 'error') {
        throw new Error(event.error || 'AI generation failed.');
      }
    }
  }

  return fullText;
}
