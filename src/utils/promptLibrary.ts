import type { AiMode } from '../types';

export interface PromptBlueprint {
  id: string;
  title: string;
  category: 'Architecture' | 'Frontend' | 'Backend' | 'Quality' | 'Custom';
  mode: AiMode;
  prompt: string;
  isCustom?: boolean;
  createdAt?: number;
}

export const BUILTIN_PROMPT_BLUEPRINTS: PromptBlueprint[] = [
  {
    id: 'bp-precision-saas',
    title: 'Precision Dark SaaS Workspace',
    category: 'Frontend',
    mode: 'build',
    prompt:
      'Build a precision dark SaaS workspace using #09090b canvas, #111113 cards, subtle 1px hairline borders, crisp typography, sidebar navigation, search, and interactive empty states.',
  },
  {
    id: 'bp-architecture-plan',
    title: 'Structured MVP Architecture Plan',
    category: 'Architecture',
    mode: 'plan',
    prompt:
      'Before writing code, break this idea into: (1) core user flows, (2) exact pages and routes, (3) database tables with row-level security rules, and (4) a phased build checklist.',
  },
  {
    id: 'bp-crud-table',
    title: 'Filterable CRUD Data Table',
    category: 'Frontend',
    mode: 'build',
    prompt:
      'Create a responsive data table with live search, status filter tabs, sorting, empty state, and inline create/edit/delete modals (never window.alert or window.confirm).',
  },
  {
    id: 'bp-supabase-rls',
    title: 'Hardened Database & RLS Schema',
    category: 'Backend',
    mode: 'plan',
    prompt:
      'Design normalized PostgreSQL tables with created_at/updated_at timestamps, foreign key indexes, strict owner-scoped RLS policies, and safe API validation.',
  },
  {
    id: 'bp-accessibility-audit',
    title: 'Accessibility & Mobile Overflow Audit',
    category: 'Quality',
    mode: 'build',
    prompt:
      'Audit the layout for 390px mobile overflow, keyboard focus rings, ARIA labels on icon buttons, WCAG contrast ratios, and smooth transitions with prefers-reduced-motion support.',
  },
  {
    id: 'bp-api-contract',
    title: 'REST API & Error Contract',
    category: 'Backend',
    mode: 'plan',
    prompt:
      'Define REST endpoints with Zod input validation, clear HTTP status codes (400/401/403/404/500), rate-limiting notes, and typed client fetch wrappers.',
  },
];

const CUSTOM_PROMPTS_KEY = 'aigobuild.promptLibrary.custom.v1';

export function loadCustomPrompts(): PromptBlueprint[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PROMPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PromptBlueprint =>
        item &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.prompt === 'string' &&
        (item.mode === 'plan' || item.mode === 'build')
    );
  } catch {
    return [];
  }
}

export function saveCustomPrompts(items: PromptBlueprint[]): void {
  try {
    localStorage.setItem(CUSTOM_PROMPTS_KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    // ignore quota errors
  }
}

export function addCustomPrompt(input: {
  title: string;
  prompt: string;
  mode: AiMode;
}): PromptBlueprint[] {
  const nextItem: PromptBlueprint = {
    id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim().slice(0, 80),
    category: 'Custom',
    mode: input.mode,
    prompt: input.prompt.trim().slice(0, 2000),
    isCustom: true,
    createdAt: Date.now(),
  };
  const next = [nextItem, ...loadCustomPrompts()];
  saveCustomPrompts(next);
  return next;
}

export function removeCustomPrompt(id: string): PromptBlueprint[] {
  const next = loadCustomPrompts().filter((item) => item.id !== id);
  saveCustomPrompts(next);
  return next;
}

export function filterPromptBlueprints(
  items: PromptBlueprint[],
  query: string,
  category: 'All' | PromptBlueprint['category']
): PromptBlueprint[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (category !== 'All' && item.category !== category) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.prompt.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });
}
