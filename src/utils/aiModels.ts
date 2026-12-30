import type { AiMode, AiProvider } from '../types';

export interface PaidModelSpec {
  id: Exclude<AiProvider, 'auto'>;
  label: string;
  fullLabel: string;
  tagline: string;
  tier: 'standard' | 'advanced';
  defaultChatCredits: number;
  defaultBuildCredits: number;
}

/**
 * Single client-side source of truth for model display metadata.
 * Server responses from `/api/ai/providers` always override availability,
 * plan entitlements, and billing credit amounts at runtime.
 */
export const AUTO_MODEL_SPEC = {
  id: 'auto' as const,
  label: 'Auto',
  fullLabel: 'Auto (Groq)',
  providerLabel: 'Groq',
  defaultChatCredits: 1,
  defaultBuildCredits: 5,
  noPaidFallbackNote: 'Uses credits · No paid fallback',
} as const;

export const PAID_MODEL_SPECS: readonly PaidModelSpec[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    fullLabel: 'Google Gemini',
    tagline: 'Fast multimodal builds, screenshots, and live previews.',
    tier: 'standard',
    defaultChatCredits: 1,
    defaultBuildCredits: 5,
  },
  {
    id: 'openai',
    label: 'GPT-4o mini',
    fullLabel: 'OpenAI GPT-4o mini',
    tagline: 'Structured code generation and reliable full-stack edits.',
    tier: 'standard',
    defaultChatCredits: 1,
    defaultBuildCredits: 5,
  },
  {
    id: 'anthropic',
    label: 'Claude',
    fullLabel: 'Anthropic Claude 3.5 Sonnet',
    tagline: 'Complex refactoring, deep architecture, and polished UI craft.',
    tier: 'advanced',
    defaultChatCredits: 2,
    defaultBuildCredits: 10,
  },
] as const;

export function getModelShortLabel(provider: AiProvider): string {
  if (provider === 'auto') return AUTO_MODEL_SPEC.label;
  return PAID_MODEL_SPECS.find((m) => m.id === provider)?.label ?? provider;
}

export function getModelPricingLabel(mode: AiMode | 'chat'): string {
  return mode === 'build' ? 'Per build' : 'Per reply';
}

export function formatFreePoolDescription(input: {
  configured: boolean | undefined;
  availablePoolCount: number;
}): string {
  if (input.configured === true) {
    const count = Math.max(0, input.availablePoolCount);
    if (count === 1) return 'Routes through 1 ready Groq model using standard credits.';
    if (count > 1) return `Routes across ${count} ready Groq models using standard credits.`;
    return 'Groq router active using standard credits. No paid fallback.';
  }
  if (input.configured === false) {
    return 'Groq key required on server. Never routes to paid models.';
  }
  return 'Automatically selects an available Groq model using standard credits.';
}

/**
 * Fast deterministic FNV-1a 32-bit hash for detecting real preview HTML changes
 * without comparing large strings or relying on `.length` alone.
 */
export function hashPreviewHtml(html: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < html.length; i += 1) {
    hash ^= html.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${html.length}:${(hash >>> 0).toString(36)}`;
}
