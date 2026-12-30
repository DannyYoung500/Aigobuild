/**
 * Server-side AI Model Catalog, Free Auto Router (Groq-powered),
 * Health/Circuit-Breaker Tracker, and Secret-Free Diagnostics.
 *
 * Security invariants:
 * - API keys are never returned, logged, or embedded in error messages.
 * - Free Auto mode NEVER selects or falls back to paid-only models.
 * - Client-provided tier/price claims are ignored; access is always computed server-side.
 */

export type AiSelectionId = 'auto' | 'gemini' | 'openai' | 'anthropic';
export type AiBackendProviderId = 'groq' | 'gemini' | 'openai' | 'anthropic';
export type AiTaskKind = 'chat' | 'plan' | 'build' | 'fix_error' | 'title';
export type AiErrorCategory =
  | 'rate_limit'
  | 'auth_error'
  | 'model_unavailable'
  | 'timeout'
  | 'upstream_error'
  | 'network_error';

export interface AiCatalogModel {
  id: string;
  provider: AiBackendProviderId;
  selectionId: AiSelectionId;
  label: string;
  fullLabel: string;
  description: string;
  tier: 'free' | 'standard' | 'advanced';
  category: 'free' | 'paid';
  isFree: boolean;
  /** Tasks this model is suitable for in Auto routing */
  tasks: AiTaskKind[];
  /** Base routing priority per task type (higher = preferred) */
  taskPriority: Partial<Record<AiTaskKind, number>>;
  contextWindow: number;
  /** Default relative credit cost display hint (owner rules override for billing) */
  baseCreditHint: number;
  /** Maximum completion tokens supported by the model endpoint */
  maxCompletionTokens?: number;
  /** Published inference throughput reference label */
  speedLabel?: string;
  /** Canonical model family logo key for UI display */
  modelFamily?: string;
}

export const FREE_POOL_MODELS: readonly AiCatalogModel[] = [
  {
    id: 'llama-3.3-70b-versatile',
    provider: 'groq',
    selectionId: 'auto',
    label: 'Llama 3.3 70B',
    fullLabel: 'Meta Llama 3.3 70B (Groq)',
    description: 'Strongest Groq production model for coding, planning, and structured builds.',
    tier: 'free',
    category: 'free',
    isFree: true,
    tasks: ['build', 'plan', 'fix_error', 'chat'],
    taskPriority: { build: 100, plan: 100, fix_error: 98, chat: 88, title: 40 },
    contextWindow: 131072,
    maxCompletionTokens: 32768,
    speedLabel: '~280 tok/s',
    modelFamily: 'llama',
    baseCreditHint: 0,
  },
  {
    id: 'openai/gpt-oss-120b',
    provider: 'groq',
    selectionId: 'auto',
    label: 'GPT-OSS 120B',
    fullLabel: 'OpenAI GPT-OSS 120B (Groq)',
    description: 'High-capability open-weight reasoning and architecture model.',
    tier: 'free',
    category: 'free',
    isFree: true,
    tasks: ['plan', 'build', 'fix_error', 'chat'],
    taskPriority: { plan: 96, build: 95, fix_error: 100, chat: 84, title: 35 },
    contextWindow: 131072,
    maxCompletionTokens: 65536,
    speedLabel: '~500 tok/s',
    modelFamily: 'openai',
    baseCreditHint: 0,
  },
  {
    id: 'openai/gpt-oss-20b',
    provider: 'groq',
    selectionId: 'auto',
    label: 'GPT-OSS 20B',
    fullLabel: 'OpenAI GPT-OSS 20B (Groq)',
    description: 'Ultra-fast MoE open-weight model for rapid chat, edits, and lightweight builds.',
    tier: 'free',
    category: 'free',
    isFree: true,
    tasks: ['chat', 'fix_error', 'plan', 'build'],
    taskPriority: { chat: 95, fix_error: 78, plan: 74, build: 70, title: 75 },
    contextWindow: 131072,
    maxCompletionTokens: 65536,
    speedLabel: '~1000 tok/s',
    modelFamily: 'openai',
    baseCreditHint: 0,
  },
  {
    id: 'llama-3.1-8b-instant',
    provider: 'groq',
    selectionId: 'auto',
    label: 'Llama 3.1 8B Instant',
    fullLabel: 'Meta Llama 3.1 8B Instant (Groq)',
    description: 'Ultra-low-latency model for quick answers and project titles.',
    tier: 'free',
    category: 'free',
    isFree: true,
    tasks: ['chat', 'title'],
    taskPriority: { title: 100, chat: 90, plan: 45, fix_error: 45, build: 30 },
    contextWindow: 131072,
    maxCompletionTokens: 8192,
    speedLabel: '~560 tok/s',
    modelFamily: 'llama',
    baseCreditHint: 0,
  },
] as const;

export const PAID_INDIVIDUAL_MODELS: readonly AiCatalogModel[] = [
  {
    id: 'gemini-helium',
    provider: 'gemini',
    selectionId: 'gemini',
    label: 'Gemini',
    fullLabel: 'Google Gemini',
    description: 'Fast multimodal builds, screenshots, and live previews.',
    tier: 'standard',
    category: 'paid',
    isFree: false,
    tasks: ['build', 'plan', 'chat', 'fix_error', 'title'],
    taskPriority: { build: 95, plan: 92, chat: 90, fix_error: 90, title: 80 },
    contextWindow: 1000000,
    modelFamily: 'gemini',
    baseCreditHint: 1,
  },
  {
    id: 'gpt-4o-mini',
    provider: 'openai',
    selectionId: 'openai',
    label: 'GPT-4o mini',
    fullLabel: 'OpenAI GPT-4o mini',
    description: 'Structured code generation and reliable full-stack edits.',
    tier: 'standard',
    category: 'paid',
    isFree: false,
    tasks: ['build', 'plan', 'chat', 'fix_error', 'title'],
    taskPriority: { build: 88, plan: 86, chat: 88, fix_error: 85, title: 75 },
    contextWindow: 128000,
    modelFamily: 'openai',
    baseCreditHint: 1,
  },
  {
    id: 'claude-3-5-sonnet-latest',
    provider: 'anthropic',
    selectionId: 'anthropic',
    label: 'Claude 3.5 Sonnet',
    fullLabel: 'Anthropic Claude 3.5 Sonnet',
    description: 'Complex refactoring, deep architecture, and polished UI craft.',
    tier: 'advanced',
    category: 'paid',
    isFree: false,
    tasks: ['build', 'plan', 'chat', 'fix_error'],
    taskPriority: { build: 99, plan: 98, chat: 92, fix_error: 98 },
    contextWindow: 200000,
    modelFamily: 'anthropic',
    baseCreditHint: 2,
  },
] as const;

export const ENGINEERING_STANDARDS = {
  updatedYear: 2026,
  coreWebVitals: [
    {
      metric: 'LCP',
      name: 'Largest Contentful Paint',
      good: '≤ 2.5s',
      needsWork: '2.5s – 4.0s',
      poor: '> 4.0s',
      tip: 'Use WebP/AVIF, preload the hero image, and avoid render-blocking scripts.',
    },
    {
      metric: 'INP',
      name: 'Interaction to Next Paint',
      good: '≤ 200ms',
      needsWork: '200ms – 500ms',
      poor: '> 500ms',
      tip: 'Split heavy JS tasks, defer non-critical scripts, and keep event handlers snappy.',
    },
    {
      metric: 'CLS',
      name: 'Cumulative Layout Shift',
      good: '≤ 0.1',
      needsWork: '0.1 – 0.25',
      poor: '> 0.25',
      tip: 'Reserve explicit width/height or aspect-ratio on every image, embed, and card slot.',
    },
  ],
  owaspTop10: [
    { code: 'A01', title: 'Broken Access Control', check: 'Enforce server-side role & ownership checks on every route.' },
    { code: 'A02', title: 'Cryptographic Failures', check: 'HTTPS everywhere, secrets in env vars, encrypted storage.' },
    { code: 'A03', title: 'Injection (SQLi / XSS)', check: 'Parameterized queries, escaped output, strict CSP.' },
    { code: 'A04', title: 'Insecure Design', check: 'Rate limits, threat modeling, and safe defaults.' },
    { code: 'A05', title: 'Security Misconfiguration', check: 'Disable debug stacks, harden security response headers.' },
    { code: 'A06', title: 'Vulnerable Components', check: 'Keep dependencies audited and pinned.' },
    { code: 'A07', title: 'Auth & Session Failures', check: 'HttpOnly SameSite cookies, MFA for admins, strong passwords.' },
    { code: 'A08', title: 'Data Integrity Failures', check: 'Verify third-party scripts (SRI) and validate deserialization.' },
    { code: 'A09', title: 'Logging & Monitoring', check: 'Audit auth failures, permission errors, and anomalies.' },
    { code: 'A10', title: 'SSRF Protection', check: 'Allowlist outbound hosts and block internal metadata IPs.' },
  ],
  openApi31: [
    { rule: 'JSON Schema 2020-12', detail: 'Use type: ["string", "null"] instead of legacy nullable: true.' },
    { rule: 'Resource-Oriented URIs', detail: 'Use plural nouns like /v1/tasks — never verbs like /getTasks.' },
    { rule: 'RFC 9457 Problem Details', detail: 'Return { type, title, status, detail, instance } on 4xx/5xx.' },
    { rule: 'Idempotency-Key Header', detail: 'Protect POST/PATCH mutations against mobile retry duplicates.' },
  ],
  pwaChecklist: [
    { platform: 'Android', logo: 'android', detail: 'HTTPS + manifest.json (192 & 512 maskable PNG icons) + Service Worker fetch handler triggers install prompt.' },
    { platform: 'iOS', logo: 'apple', detail: 'Add apple-mobile-web-app-capable & black-translucent status bar meta tags for Safari Home Screen standalone mode.' },
  ],
  sources: [
    { label: 'Groq Models Docs', url: 'https://console.groq.com/docs/models' },
    { label: 'web.dev Core Web Vitals', url: 'https://web.dev/articles/vitals' },
    { label: 'OWASP Top 10', url: 'https://owasp.org/Top10/' },
    { label: 'OpenAPI 3.1 Spec', url: 'https://spec.openapis.org/oas/v3.1.0.html' },
  ],
} as const;

export const PAID_ONLY_MODEL_IDS = new Set(PAID_INDIVIDUAL_MODELS.map((m) => m.id));
export const FREE_MODEL_IDS = new Set(FREE_POOL_MODELS.map((m) => m.id));

export function getPaidModelBySelection(selection: Exclude<AiSelectionId, 'auto'>): AiCatalogModel {
  return PAID_INDIVIDUAL_MODELS.find((m) => m.selectionId === selection) ?? PAID_INDIVIDUAL_MODELS[0];
}

export interface ModelHealthSnapshot {
  modelId: string;
  provider: AiBackendProviderId;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  rateLimitHits: number;
  avgLatencyMs: number | null;
  lastLatencyMs: number | null;
  lastStatusCode: number | null;
  lastErrorCategory: AiErrorCategory | null;
  lastErrorMessage: string | null;
  lastRateLimitRemaining: number | null;
  lastRateLimitReset: string | null;
  cooldownUntil: number;
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  healthy: boolean;
}

interface InternalModelHealth {
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  rateLimitHits: number;
  totalLatencyMs: number;
  latencySamples: number;
  lastLatencyMs: number | null;
  lastStatusCode: number | null;
  lastErrorCategory: AiErrorCategory | null;
  lastErrorMessage: string | null;
  lastRateLimitRemaining: number | null;
  lastRateLimitReset: string | null;
  cooldownUntil: number;
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
}

function emptyHealth(): InternalModelHealth {
  return {
    successCount: 0,
    failureCount: 0,
    consecutiveFailures: 0,
    rateLimitHits: 0,
    totalLatencyMs: 0,
    latencySamples: 0,
    lastLatencyMs: null,
    lastStatusCode: null,
    lastErrorCategory: null,
    lastErrorMessage: null,
    lastRateLimitRemaining: null,
    lastRateLimitReset: null,
    cooldownUntil: 0,
    lastSuccessAt: null,
    lastFailureAt: null,
  };
}

/** Redacts anything resembling an API key or bearer token before storing error text. */
export function sanitizeDiagnosticMessage(raw: string): string {
  return raw
    .replace(/\b(gsk_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9_-]{8,})\b/g, '[redacted]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

export function classifyUpstreamError(status: number | null, message: string): AiErrorCategory {
  const lower = message.toLowerCase();
  if (status === 429 || lower.includes('rate_limit') || lower.includes('rate limit') || lower.includes('quota')) {
    return 'rate_limit';
  }
  if (status === 401 || status === 403 || lower.includes('invalid_api_key') || lower.includes('unauthorized') || lower.includes('permission_denied')) {
    return 'auth_error';
  }
  if (status === 404 || lower.includes('model_not_found') || lower.includes('decommissioned') || lower.includes('does not exist')) {
    return 'model_unavailable';
  }
  if (status === 408 || status === 504 || lower.includes('abort') || lower.includes('timeout') || lower.includes('timed out')) {
    return 'timeout';
  }
  if (status !== null && status >= 500) {
    return 'upstream_error';
  }
  if (lower.includes('fetch failed') || lower.includes('econn') || lower.includes('enotfound')) {
    return 'network_error';
  }
  return 'upstream_error';
}

export function computeCooldownMs(
  category: AiErrorCategory,
  consecutiveFailures: number,
  retryAfterHeader?: string | null
): number {
  if (category === 'rate_limit') {
    if (retryAfterHeader) {
      const secs = Number(retryAfterHeader.trim());
      if (Number.isFinite(secs) && secs > 0) {
        return Math.min(5 * 60_000, Math.max(5_000, Math.round(secs * 1000)));
      }
    }
    return 60_000;
  }
  if (category === 'model_unavailable') {
    return 30 * 60_000;
  }
  if (category === 'auth_error') {
    return 10 * 60_000;
  }
  // Exponential backoff for timeout / 5xx / network errors (15s, 30s, 60s, capped at 120s)
  const exp = Math.max(0, Math.min(3, consecutiveFailures - 1));
  return Math.min(120_000, 15_000 * Math.pow(2, exp));
}

export class RouterHealthTracker {
  private readonly models = new Map<string, InternalModelHealth>();

  private getOrCreate(modelId: string): InternalModelHealth {
    let entry = this.models.get(modelId);
    if (!entry) {
      entry = emptyHealth();
      this.models.set(modelId, entry);
    }
    return entry;
  }

  recordSuccess(
    modelId: string,
    latencyMs: number,
    meta?: { rateLimitRemaining?: number | null; rateLimitReset?: string | null },
    nowMs = Date.now()
  ): void {
    const h = this.getOrCreate(modelId);
    h.successCount += 1;
    h.consecutiveFailures = 0;
    h.cooldownUntil = 0;
    h.lastSuccessAt = nowMs;
    h.lastStatusCode = 200;
    h.lastLatencyMs = Math.max(0, Math.round(latencyMs));
    h.totalLatencyMs += h.lastLatencyMs;
    h.latencySamples += 1;
    if (meta?.rateLimitRemaining !== undefined) h.lastRateLimitRemaining = meta.rateLimitRemaining;
    if (meta?.rateLimitReset !== undefined) h.lastRateLimitReset = meta.rateLimitReset;
  }

  recordFailure(
    modelId: string,
    input: {
      statusCode: number | null;
      message: string;
      latencyMs?: number;
      retryAfterHeader?: string | null;
      rateLimitRemaining?: number | null;
      rateLimitReset?: string | null;
    },
    nowMs = Date.now()
  ): AiErrorCategory {
    const h = this.getOrCreate(modelId);
    const category = classifyUpstreamError(input.statusCode, input.message);
    h.failureCount += 1;
    h.consecutiveFailures += 1;
    if (category === 'rate_limit') h.rateLimitHits += 1;
    h.lastFailureAt = nowMs;
    h.lastStatusCode = input.statusCode;
    h.lastErrorCategory = category;
    h.lastErrorMessage = sanitizeDiagnosticMessage(input.message);
    if (typeof input.latencyMs === 'number') {
      h.lastLatencyMs = Math.max(0, Math.round(input.latencyMs));
    }
    if (input.rateLimitRemaining !== undefined) h.lastRateLimitRemaining = input.rateLimitRemaining;
    if (input.rateLimitReset !== undefined) h.lastRateLimitReset = input.rateLimitReset;
    h.cooldownUntil = nowMs + computeCooldownMs(category, h.consecutiveFailures, input.retryAfterHeader);
    return category;
  }

  isInCooldown(modelId: string, nowMs = Date.now()): boolean {
    const h = this.models.get(modelId);
    return Boolean(h && h.cooldownUntil > nowMs);
  }

  getSnapshot(model: AiCatalogModel, nowMs = Date.now()): ModelHealthSnapshot {
    const h = this.models.get(model.id) ?? emptyHealth();
    return {
      modelId: model.id,
      provider: model.provider,
      successCount: h.successCount,
      failureCount: h.failureCount,
      consecutiveFailures: h.consecutiveFailures,
      rateLimitHits: h.rateLimitHits,
      avgLatencyMs: h.latencySamples > 0 ? Math.round(h.totalLatencyMs / h.latencySamples) : null,
      lastLatencyMs: h.lastLatencyMs,
      lastStatusCode: h.lastStatusCode,
      lastErrorCategory: h.lastErrorCategory,
      lastErrorMessage: h.lastErrorMessage,
      lastRateLimitRemaining: h.lastRateLimitRemaining,
      lastRateLimitReset: h.lastRateLimitReset,
      cooldownUntil: h.cooldownUntil,
      lastSuccessAt: h.lastSuccessAt,
      lastFailureAt: h.lastFailureAt,
      healthy: h.cooldownUntil <= nowMs,
    };
  }

  getAllSnapshots(nowMs = Date.now()): ModelHealthSnapshot[] {
    return [...FREE_POOL_MODELS, ...PAID_INDIVIDUAL_MODELS].map((m) => this.getSnapshot(m, nowMs));
  }

  reset(): void {
    this.models.clear();
  }
}

export const routerHealthTracker = new RouterHealthTracker();

/**
 * Selects ordered eligible FREE models for Auto mode.
 * STRICT INVARIANT: Paid-only models are ALWAYS excluded, even if passed in allowlist.
 */
export function selectAutoFreeCandidates(input: {
  task: AiTaskKind;
  configuredProviders: Partial<Record<AiBackendProviderId, boolean>>;
  ownerFreeAllowlist?: string[] | null;
  tracker?: RouterHealthTracker;
  nowMs?: number;
  maxAttempts?: number;
}): AiCatalogModel[] {
  const nowMs = input.nowMs ?? Date.now();
  const tracker = input.tracker ?? routerHealthTracker;
  const maxAttempts = Math.max(1, Math.min(4, input.maxAttempts ?? 3));

  const allowSet =
    Array.isArray(input.ownerFreeAllowlist) && input.ownerFreeAllowlist.length > 0
      ? new Set(input.ownerFreeAllowlist.map((s) => s.trim()).filter(Boolean))
      : null;

  // Step 1: Restrict strictly to FREE_POOL_MODELS, never paid-only models.
  let pool = FREE_POOL_MODELS.filter((m) => {
    if (!m.isFree || PAID_ONLY_MODEL_IDS.has(m.id)) return false;
    if (!input.configuredProviders[m.provider]) return false;
    if (allowSet && !allowSet.has(m.id) && !allowSet.has('auto')) return false;
    return true;
  });

  if (pool.length === 0) return [];

  // Step 2: Prefer models explicitly tagged for this task.
  const taskMatched = pool.filter((m) => m.tasks.includes(input.task));
  if (taskMatched.length > 0) {
    pool = taskMatched;
  }

  // Step 3: Sort healthy models ahead of cooled-down ones; break ties by taskPriority & latency.
  const ranked = [...pool].sort((a, b) => {
    const aCooling = tracker.isInCooldown(a.id, nowMs) ? 1 : 0;
    const bCooling = tracker.isInCooldown(b.id, nowMs) ? 1 : 0;
    if (aCooling !== bCooling) return aCooling - bCooling;

    const aPrio = a.taskPriority[input.task] ?? 50;
    const bPrio = b.taskPriority[input.task] ?? 50;
    if (aPrio !== bPrio) return bPrio - aPrio;

    const aSnap = tracker.getSnapshot(a, nowMs);
    const bSnap = tracker.getSnapshot(b, nowMs);
    const aLat = aSnap.avgLatencyMs ?? 400;
    const bLat = bSnap.avgLatencyMs ?? 400;
    return aLat - bLat;
  });

  // Never eagerly retry models that are still actively cooled down unless every model is cooled down.
  const healthyOnly = ranked.filter((m) => !tracker.isInCooldown(m.id, nowMs));
  const selected = healthyOnly.length > 0 ? healthyOnly : ranked;
  return selected.slice(0, maxAttempts);
}

export interface GroqStreamResult {
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  rateLimitRemaining: number | null;
  rateLimitReset: string | null;
}

export class AiUpstreamError extends Error {
  readonly statusCode: number | null;
  readonly category: AiErrorCategory;
  readonly retryAfterHeader: string | null;
  readonly rateLimitRemaining: number | null;
  readonly rateLimitReset: string | null;

  constructor(
    message: string,
    opts: {
      statusCode: number | null;
      category: AiErrorCategory;
      retryAfterHeader?: string | null;
      rateLimitRemaining?: number | null;
      rateLimitReset?: string | null;
    }
  ) {
    super(sanitizeDiagnosticMessage(message));
    this.name = 'AiUpstreamError';
    this.statusCode = opts.statusCode;
    this.category = opts.category;
    this.retryAfterHeader = opts.retryAfterHeader ?? null;
    this.rateLimitRemaining = opts.rateLimitRemaining ?? null;
    this.rateLimitReset = opts.rateLimitReset ?? null;
  }
}

function parseIntHeader(value: string | null): number | null {
  if (!value) return null;
  const n = Number(value.trim());
  return Number.isFinite(n) ? n : null;
}

export async function streamGroqChatCompletion(input: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userContent: string;
  reasoning?: 'low' | 'medium' | 'high';
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  onDelta: (text: string) => void;
}): Promise<GroqStreamResult> {
  const fetchFn = input.fetchImpl ?? fetch;
  const startedAt = Date.now();
  const timeoutMs = input.timeoutMs ?? 45_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onCallerAbort = () => controller.abort();
  if (input.signal) {
    if (input.signal.aborted) {
      clearTimeout(timer);
      throw new AiUpstreamError('Request cancelled.', { statusCode: 499, category: 'timeout' });
    }
    input.signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  let rateLimitRemaining: number | null = null;
  let rateLimitReset: string | null = null;

  try {
    const temperature = input.reasoning === 'low' ? 0.35 : input.reasoning === 'high' ? 0.6 : 0.45;
    const body: Record<string, unknown> = {
      model: input.model,
      stream: true,
      temperature,
      max_tokens: input.maxTokens ?? 4096,
      messages: [
        { role: 'system', content: input.systemInstruction },
        { role: 'user', content: input.userContent },
      ],
    };

    const res = await fetchFn('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    rateLimitRemaining = parseIntHeader(res.headers.get('x-ratelimit-remaining-requests'));
    rateLimitReset = res.headers.get('x-ratelimit-reset-requests');
    const retryAfterHeader = res.headers.get('retry-after');

    if (!res.ok || !res.body) {
      const txt = await res.text().catch(() => '');
      let parsedMsg = txt.slice(0, 260);
      try {
        const j = JSON.parse(txt) as { error?: { message?: string } };
        if (j.error?.message) parsedMsg = j.error.message;
      } catch {
        // Keep raw snippet
      }
      const category = classifyUpstreamError(res.status, parsedMsg);
      throw new AiUpstreamError(
        `Groq ${input.model} error (HTTP ${res.status}): ${parsedMsg || 'Upstream failure'}`,
        {
          statusCode: res.status,
          category,
          retryAfterHeader,
          rateLimitRemaining,
          rateLimitReset,
        }
      );
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let inputTokens = 0;
    let outputTokens = 0;
    let emittedChars = 0;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const raw = trimmed.slice(5).trim();
        if (!raw || raw === '[DONE]') continue;
        try {
          const chunk = JSON.parse(raw) as {
            choices?: Array<{ delta?: { content?: string } }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number };
            x_groq?: { usage?: { prompt_tokens?: number; completion_tokens?: number } };
          };
          const text = chunk.choices?.[0]?.delta?.content;
          if (text) {
            emittedChars += text.length;
            input.onDelta(text);
          }
          const usage = chunk.usage ?? chunk.x_groq?.usage;
          if (usage?.prompt_tokens) inputTokens = usage.prompt_tokens;
          if (usage?.completion_tokens) outputTokens = usage.completion_tokens;
        } catch {
          // Ignore malformed SSE chunk without killing the stream
        }
      }
    }

    if (emittedChars === 0) {
      throw new AiUpstreamError(`Groq ${input.model} returned an empty response.`, {
        statusCode: 502,
        category: 'upstream_error',
        rateLimitRemaining,
        rateLimitReset,
      });
    }

    return {
      model: input.model,
      inputTokens,
      outputTokens,
      latencyMs: Date.now() - startedAt,
      rateLimitRemaining,
      rateLimitReset,
    };
  } catch (err) {
    if (err instanceof AiUpstreamError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    const category = classifyUpstreamError(null, msg);
    throw new AiUpstreamError(`Groq ${input.model} request failed: ${msg}`, {
      statusCode: category === 'timeout' ? 504 : null,
      category,
      rateLimitRemaining,
      rateLimitReset,
    });
  } finally {
    clearTimeout(timer);
    if (input.signal) {
      input.signal.removeEventListener('abort', onCallerAbort);
    }
  }
}

export interface AutoRoutingOutcome {
  model: AiCatalogModel;
  result: GroqStreamResult;
  attempts: Array<{
    modelId: string;
    provider: AiBackendProviderId;
    ok: boolean;
    category?: AiErrorCategory;
    statusCode?: number | null;
    latencyMs: number;
    error?: string;
  }>;
}

/**
 * Executes Free Auto routing with controlled fallback strictly across eligible FREE models.
 * Throws if no free model is configured or if all attempted free models fail.
 * NEVER falls back to paid models.
 */
export async function executeFreeAutoChat(input: {
  task: AiTaskKind;
  groqApiKey: string;
  systemInstruction: string;
  userContent: string;
  reasoning?: 'low' | 'medium' | 'high';
  ownerFreeAllowlist?: string[] | null;
  tracker?: RouterHealthTracker;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxAttempts?: number;
  onAttemptStart?: (model: AiCatalogModel, attemptIndex: number) => void;
  onDelta: (text: string) => void;
}): Promise<AutoRoutingOutcome> {
  const tracker = input.tracker ?? routerHealthTracker;
  const hasGroq = Boolean(input.groqApiKey.trim());

  const candidates = selectAutoFreeCandidates({
    task: input.task,
    configuredProviders: { groq: hasGroq },
    ownerFreeAllowlist: input.ownerFreeAllowlist,
    tracker,
    maxAttempts: input.maxAttempts ?? 3,
  });

  if (candidates.length === 0) {
    throw new AiUpstreamError(
      hasGroq
        ? 'No free models are currently enabled for Auto mode. Check your model access configuration.'
        : 'Free Auto mode is not configured on the server yet (GROQ_API_KEY missing). No paid fallback is used for Free requests.',
      { statusCode: 503, category: 'model_unavailable' }
    );
  }

  const attempts: AutoRoutingOutcome['attempts'] = [];
  const failedProviders = new Set<AiBackendProviderId>();
  let lastError: AiUpstreamError | null = null;

  for (let i = 0; i < candidates.length; i += 1) {
    const model = candidates[i];
    if (failedProviders.has(model.provider)) continue;

    input.onAttemptStart?.(model, i);
    let emittedForAttempt = false;
    const t0 = Date.now();

    try {
      const result = await streamGroqChatCompletion({
        apiKey: input.groqApiKey.trim(),
        model: model.id,
        systemInstruction: input.systemInstruction,
        userContent: input.userContent,
        reasoning: input.reasoning,
        timeoutMs: input.timeoutMs,
        signal: input.signal,
        fetchImpl: input.fetchImpl,
        onDelta: (chunk) => {
          emittedForAttempt = true;
          input.onDelta(chunk);
        },
      });

      tracker.recordSuccess(model.id, result.latencyMs, {
        rateLimitRemaining: result.rateLimitRemaining,
        rateLimitReset: result.rateLimitReset,
      });
      attempts.push({
        modelId: model.id,
        provider: model.provider,
        ok: true,
        latencyMs: result.latencyMs,
      });
      return { model, result, attempts };
    } catch (err) {
      const latencyMs = Date.now() - t0;
      const upstream =
        err instanceof AiUpstreamError
          ? err
          : new AiUpstreamError(err instanceof Error ? err.message : String(err), {
              statusCode: null,
              category: classifyUpstreamError(null, err instanceof Error ? err.message : String(err)),
            });

      lastError = upstream;
      tracker.recordFailure(model.id, {
        statusCode: upstream.statusCode,
        message: upstream.message,
        latencyMs,
        retryAfterHeader: upstream.retryAfterHeader,
        rateLimitRemaining: upstream.rateLimitRemaining,
        rateLimitReset: upstream.rateLimitReset,
      });
      attempts.push({
        modelId: model.id,
        provider: model.provider,
        ok: false,
        category: upstream.category,
        statusCode: upstream.statusCode,
        latencyMs,
        error: upstream.message,
      });

      // Do not fall back after caller abort or after partial text was already streamed
      if (input.signal?.aborted || emittedForAttempt) {
        throw upstream;
      }

      // Skip remaining models on the same provider if the API key itself was rejected
      if (upstream.category === 'auth_error') {
        failedProviders.add(model.provider);
      }
    }
  }

  throw (
    lastError ??
    new AiUpstreamError('All eligible free models failed to respond. No paid fallback was used.', {
      statusCode: 503,
      category: 'upstream_error',
    })
  );
}

export interface GroqDiagnosticProbeResult {
  provider: 'groq';
  configured: boolean;
  reachable: boolean;
  authenticated: boolean;
  statusCode: number | null;
  latencyMs: number | null;
  rateLimitRemaining: number | null;
  rateLimitReset: string | null;
  availablePoolModels: string[];
  unavailablePoolModels: string[];
  totalRemoteModels: number;
  errorCategory: AiErrorCategory | null;
  error: string | null;
  checkedAt: number;
}

/**
 * Zero-cost metadata probe against Groq's /models endpoint.
 * Never spends tokens or customer credits, and never exposes API keys.
 */
export async function probeGroqConnectivity(input: {
  apiKey: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<GroqDiagnosticProbeResult> {
  const checkedAt = Date.now();
  const key = input.apiKey.trim();
  if (!key) {
    return {
      provider: 'groq',
      configured: false,
      reachable: false,
      authenticated: false,
      statusCode: null,
      latencyMs: null,
      rateLimitRemaining: null,
      rateLimitReset: null,
      availablePoolModels: [],
      unavailablePoolModels: FREE_POOL_MODELS.map((m) => m.id),
      totalRemoteModels: 0,
      errorCategory: null,
      error: 'GROQ_API_KEY is not configured in server environment variables.',
      checkedAt,
    };
  }

  const fetchFn = input.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 8000);
  const startedAt = Date.now();

  try {
    const res = await fetchFn('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${key}` },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    const rateLimitRemaining = parseIntHeader(res.headers.get('x-ratelimit-remaining-requests'));
    const rateLimitReset = res.headers.get('x-ratelimit-reset-requests');

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      const cat = classifyUpstreamError(res.status, txt);
      return {
        provider: 'groq',
        configured: true,
        reachable: true,
        authenticated: res.status !== 401 && res.status !== 403,
        statusCode: res.status,
        latencyMs,
        rateLimitRemaining,
        rateLimitReset,
        availablePoolModels: [],
        unavailablePoolModels: FREE_POOL_MODELS.map((m) => m.id),
        totalRemoteModels: 0,
        errorCategory: cat,
        error: sanitizeDiagnosticMessage(`Groq API returned HTTP ${res.status}: ${txt.slice(0, 180)}`),
        checkedAt,
      };
    }

    const body = (await res.json().catch(() => ({}))) as { data?: Array<{ id?: string }> };
    const remoteIds = new Set(
      (Array.isArray(body.data) ? body.data : [])
        .map((item) => (typeof item.id === 'string' ? item.id.trim() : ''))
        .filter(Boolean)
    );
    const availablePoolModels = FREE_POOL_MODELS.map((m) => m.id).filter((id) => remoteIds.has(id));
    const unavailablePoolModels = FREE_POOL_MODELS.map((m) => m.id).filter((id) => !remoteIds.has(id));

    return {
      provider: 'groq',
      configured: true,
      reachable: true,
      authenticated: true,
      statusCode: res.status,
      latencyMs,
      rateLimitRemaining,
      rateLimitReset,
      availablePoolModels,
      unavailablePoolModels,
      totalRemoteModels: remoteIds.size,
      errorCategory: null,
      error: null,
      checkedAt,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const raw = err instanceof Error ? err.message : String(err);
    const cat = classifyUpstreamError(null, raw);
    return {
      provider: 'groq',
      configured: true,
      reachable: false,
      authenticated: false,
      statusCode: null,
      latencyMs,
      rateLimitRemaining: null,
      rateLimitReset: null,
      availablePoolModels: [],
      unavailablePoolModels: FREE_POOL_MODELS.map((m) => m.id),
      totalRemoteModels: 0,
      errorCategory: cat,
      error: sanitizeDiagnosticMessage(`Could not reach Groq API: ${raw}`),
      checkedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}
