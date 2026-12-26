import { extractClarificationQuestions } from './fileParser';

export interface ClarificationOption {
  label: string;
  description?: string;
  recommended?: boolean;
}

export interface ClarificationQuestion {
  id: string;
  question: string;
  optional: boolean;
  options: ClarificationOption[];
}

export interface ClarificationFlow {
  title: string;
  questions: ClarificationQuestion[];
}

export interface ParsedPlanMessage {
  /** Markdown text safe to render in the chat bubble (structured block stripped) */
  cleanText: string;
  /** Structured interactive questions, if any */
  flow: ClarificationFlow | null;
  /** True while streaming an unclosed <<<CLARIFICATION_QUESTIONS>>> block */
  hasIncompleteBlock: boolean;
}

export interface ClarificationAnswer {
  value: string;
  isCustom: boolean;
  skipped: boolean;
}

const BLOCK_REGEX =
  /<<<CLARIFICATION_QUESTIONS>>>\s*([\s\S]*?)\s*<<<END_CLARIFICATION_QUESTIONS>>>/;
const OPEN_MARKER = '<<<CLARIFICATION_QUESTIONS>>>';

function sanitizeOption(raw: unknown): ClarificationOption | null {
  if (typeof raw === 'string') {
    const label = raw.trim().slice(0, 120);
    return label ? { label } : null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 120) : '';
  if (!label) return null;
  const description =
    typeof obj.description === 'string' ? obj.description.trim().slice(0, 160) : undefined;
  const recommended = obj.recommended === true;
  return { label, description: description || undefined, recommended };
}

function sanitizeFlow(raw: unknown): ClarificationFlow | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
  const questions: ClarificationQuestion[] = [];

  for (let i = 0; i < rawQuestions.length && questions.length < 5; i++) {
    const item = rawQuestions[i];
    if (!item || typeof item !== 'object') continue;
    const qObj = item as Record<string, unknown>;
    const text = typeof qObj.question === 'string' ? qObj.question.trim().slice(0, 220) : '';
    if (text.length < 6) continue;

    const options = Array.isArray(qObj.options)
      ? qObj.options
          .map(sanitizeOption)
          .filter((o): o is ClarificationOption => o !== null)
          .slice(0, 5)
      : [];

    // Ensure at most one option is flagged recommended
    let seenRecommended = false;
    const normalizedOptions = options.map((opt) => {
      if (opt.recommended && !seenRecommended) {
        seenRecommended = true;
        return opt;
      }
      return opt.recommended ? { ...opt, recommended: false } : opt;
    });

    const rawId = typeof qObj.id === 'string' ? qObj.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
    questions.push({
      id: rawId || `q_${i + 1}`,
      question: text,
      optional: qObj.optional !== false,
      options: normalizedOptions,
    });
  }

  if (questions.length === 0) return null;
  const title =
    typeof obj.title === 'string' && obj.title.trim().length > 0
      ? obj.title.trim().slice(0, 80)
      : 'Quick questions before we build';
  return { title, questions };
}

/**
 * Splits a Plan-mode assistant message into display-safe markdown and an optional
 * structured interactive clarification flow. Gracefully handles incomplete streaming
 * blocks and falls back to plain markdown `?` questions when structured JSON is absent.
 */
export function parsePlanMessage(rawText: string): ParsedPlanMessage {
  const source = rawText ?? '';
  const match = BLOCK_REGEX.exec(source);

  if (match) {
    let flow: ClarificationFlow | null = null;
    try {
      const parsed = JSON.parse(match[1].trim());
      flow = sanitizeFlow(parsed);
    } catch {
      flow = null;
    }
    const cleanText = source.replace(BLOCK_REGEX, '').trim();
    if (flow) {
      return { cleanText, flow, hasIncompleteBlock: false };
    }
    return {
      cleanText,
      flow: buildFallbackFlow(cleanText),
      hasIncompleteBlock: false,
    };
  }

  const openIdx = source.indexOf(OPEN_MARKER);
  if (openIdx !== -1) {
    return {
      cleanText: source.slice(0, openIdx).trim(),
      flow: null,
      hasIncompleteBlock: true,
    };
  }

  return {
    cleanText: source.trim(),
    flow: buildFallbackFlow(source),
    hasIncompleteBlock: false,
  };
}

function buildFallbackFlow(markdownText: string): ClarificationFlow | null {
  const rawQuestions = extractClarificationQuestions(markdownText);
  if (rawQuestions.length === 0) return null;
  return {
    title: 'Quick questions before we build',
    questions: rawQuestions.map((q, idx) => ({
      id: `fallback_${idx + 1}`,
      question: q,
      optional: true,
      options: [],
    })),
  };
}

export function getClarificationProgress(stepIndex: number, totalQuestions: number): {
  current: number;
  total: number;
  percent: number;
} {
  const total = Math.max(1, totalQuestions);
  const clamped = Math.max(0, Math.min(stepIndex, total - 1));
  return {
    current: clamped + 1,
    total,
    percent: Math.round(((clamped + 1) / total) * 100),
  };
}

export function formatClarificationAnswers(
  title: string,
  questions: ClarificationQuestion[],
  answers: Record<string, ClarificationAnswer>,
  intent: 'plan' | 'build'
): string {
  const lines = questions.map((q, i) => {
    const ans = answers[q.id];
    const display =
      !ans || ans.skipped || !ans.value.trim() ? 'Skipped (use your best judgment)' : ans.value.trim();
    return `${i + 1}. **${q.question}**\n   Answer: ${display}`;
  });

  const heading =
    intent === 'build'
      ? `Here are my answers for "${title}". Please build the complete application now using these preferences:`
      : `Here are my answers for "${title}". Please update the implementation plan with these preferences:`;

  return `${heading}\n\n${lines.join('\n')}`;
}
