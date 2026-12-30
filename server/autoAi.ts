export type FreeAiProvider = 'groq' | 'gemini';

export interface FreeAiCandidate {
  provider: FreeAiProvider;
  model: string;
}

export interface AutoModelSelectionInput {
  mode: 'plan' | 'build';
  hasGroqKey: boolean;
  hasGeminiKey: boolean;
  hasImageOrPdfAttachment?: boolean;
  allowedModels?: string[];
}

const FREE_MODEL_CANDIDATES: readonly FreeAiCandidate[] = [
  { provider: 'groq', model: 'openai/gpt-oss-120b' },
  { provider: 'gemini', model: 'gemini-helium' },
];

/**
 * Only models explicitly classified as free-tier eligible may enter Auto routing.
 * OpenAI and Anthropic paid API models are deliberately absent from this registry.
 */
export function getAutoModelCandidates(input: AutoModelSelectionInput): FreeAiCandidate[] {
  const candidates = FREE_MODEL_CANDIDATES.filter((candidate) => {
    const configured = candidate.provider === 'groq' ? input.hasGroqKey : input.hasGeminiKey;
    const entitled = !input.allowedModels || input.allowedModels.includes(candidate.model);
    return configured && entitled;
  });

  // Gemini is the only currently registered candidate used for image/PDF input.
  if (input.hasImageOrPdfAttachment) {
    return candidates.filter((candidate) => candidate.provider === 'gemini');
  }

  // Prefer the coding-oriented free candidate for builds; use Gemini for planning.
  return candidates.sort((a, b) => {
    const preferred = input.mode === 'build' ? 'groq' : 'gemini';
    return Number(b.provider === preferred) - Number(a.provider === preferred);
  });
}

export function isAutoFreeModel(model: string): boolean {
  return FREE_MODEL_CANDIDATES.some((candidate) => candidate.model === model);
}

export function canFallbackToNextFreeModel(hasStreamedText: boolean, remainingCandidates: number): boolean {
  return !hasStreamedText && remainingCandidates > 0;
}
