import type { AiMode, ProjectFile } from '../types';

export type AppArchetype = 'ecommerce' | 'dashboard' | 'form' | 'landing' | 'general';

export type PreviewQuickActionKind = 'prompt' | 'visual-edit' | 'capture';

export interface PreviewQuickAction {
  id: string;
  label: string;
  kind: PreviewQuickActionKind;
  prompt?: string;
  mode?: AiMode;
  iconKey: 'wrench' | 'palette' | 'cart' | 'sparkles' | 'pointer' | 'layout' | 'camera' | 'smartphone' | 'filter' | 'shield';
  priority: number;
}

export interface ChatFollowUpSuggestion {
  id: string;
  label: string;
  prompt?: string;
  mode?: AiMode;
  action?: 'preview' | 'capture' | 'visual-edit';
}

export function detectAppArchetype(files: ProjectFile[]): AppArchetype {
  if (!files || files.length === 0) return 'general';
  const combined = files
    .filter((f) => /\.(html|htm|css|js|jsx|ts|tsx)$/i.test(f.path))
    .map((f) => f.content)
    .join('\n')
    .toLowerCase();

  if (/\b(add to cart|shopping bag|checkout|wishlist|product|price|\$|€|£)\b/.test(combined) && /\b(product|shop|store|cart|bag|price)\b/.test(combined)) {
    return 'ecommerce';
  }
  if (/\b(kpi|dashboard|analytics|chart|revenue|metric|table|sidebar)\b/.test(combined)) {
    return 'dashboard';
  }
  if (/<form\b/.test(combined) && /\b(login|sign in|sign up|register|contact|subscribe|password|email)\b/.test(combined)) {
    return 'form';
  }
  if (/\b(hero|pricing|features|testimonial|faq|get started|cta)\b/.test(combined)) {
    return 'landing';
  }
  return 'general';
}

export function buildPreviewQuickActions(params: {
  files: ProjectFile[];
  errorCount: number;
  hasEntry: boolean;
  inspectMode?: boolean;
}): PreviewQuickAction[] {
  const { files, errorCount, hasEntry, inspectMode = false } = params;
  const archetype = detectAppArchetype(files);
  const actions: PreviewQuickAction[] = [];

  if (errorCount > 0) {
    actions.push({
      id: 'fix-errors',
      label: errorCount === 1 ? 'Fix 1 error' : `Fix ${errorCount} errors`,
      kind: 'prompt',
      mode: 'build',
      iconKey: 'wrench',
      prompt: 'Fix all runtime, console, and syntax errors detected in the live preview. Return complete updated files.',
      priority: 1,
    });
  }

  if (hasEntry) {
    actions.push({
      id: 'visual-edit',
      label: inspectMode ? 'Exit edit' : 'Visual edit',
      kind: 'visual-edit',
      iconKey: 'pointer',
      priority: 2,
    });
  }

  actions.push({
    id: 'change-colors',
    label: 'Change colors',
    kind: 'prompt',
    mode: 'build',
    iconKey: 'palette',
    prompt: 'Refine the color palette and surface contrast for a cleaner, more cohesive luxury monochrome aesthetic. Return complete updated files.',
    priority: 3,
  });

  if (archetype === 'ecommerce') {
    actions.push({
      id: 'add-cart',
      label: 'Add cart',
      kind: 'prompt',
      mode: 'build',
      iconKey: 'cart',
      prompt: 'Add a working interactive shopping cart drawer with quantity controls, subtotal calculation, remove item button, and persistent localStorage state. Return complete updated files.',
      priority: 4,
    });
    actions.push({
      id: 'polish-cards',
      label: 'Refine pricing',
      kind: 'prompt',
      mode: 'build',
      iconKey: 'sparkles',
      prompt: 'Polish product cards with cleaner typography, subtle hover zoom, quick-add confirmation feedback, and clearer price hierarchy. Return complete updated files.',
      priority: 5,
    });
  } else if (archetype === 'dashboard') {
    actions.push({
      id: 'add-filters',
      label: 'Add filters',
      kind: 'prompt',
      mode: 'build',
      iconKey: 'filter',
      prompt: 'Add interactive search, status filter tabs, and date-range filtering that dynamically update the metrics and table rows. Return complete updated files.',
      priority: 4,
    });
    actions.push({
      id: 'polish-layout',
      label: 'Polish layout',
      kind: 'prompt',
      mode: 'build',
      iconKey: 'layout',
      prompt: 'Improve spacing, card alignment, and typographic hierarchy across KPI cards and tables so it looks crisp on desktop and mobile. Return complete updated files.',
      priority: 5,
    });
  } else if (archetype === 'form') {
    actions.push({
      id: 'validate-form',
      label: 'Add validation',
      kind: 'prompt',
      mode: 'build',
      iconKey: 'shield',
      prompt: 'Add clear inline validation messages, accessible error states, loading feedback, and success confirmation to all forms. Return complete updated files.',
      priority: 4,
    });
  } else {
    actions.push({
      id: 'improve-layout',
      label: 'Improve layout',
      kind: 'prompt',
      mode: 'build',
      iconKey: 'layout',
      prompt: 'Elevate the visual hierarchy, section spacing, typography pairing, and card proportions for a modern production finish. Return complete updated files.',
      priority: 4,
    });
  }

  actions.push({
    id: 'mobile-polish',
    label: 'Mobile polish',
    kind: 'prompt',
    mode: 'build',
    iconKey: 'smartphone',
    prompt: 'Audit and optimize the layout for 390px mobile screens: ensure zero horizontal overflow, clean spacing, readable font sizes, and 44px touch targets. Return complete updated files.',
    priority: 6,
  });

  if (hasEntry) {
    actions.push({
      id: 'capture-shot',
      label: 'Capture',
      kind: 'capture',
      iconKey: 'camera',
      priority: 7,
    });
  }

  return actions.sort((a, b) => a.priority - b.priority);
}

export function buildChatFollowUpSuggestions(params: {
  hasFiles: boolean;
  hasErrors: boolean;
  lastMode: AiMode;
  streaming: boolean;
}): ChatFollowUpSuggestion[] {
  const { hasFiles, hasErrors, lastMode, streaming } = params;
  if (streaming) return [];

  const suggestions: ChatFollowUpSuggestion[] = [];
  if (hasErrors) {
    suggestions.push({
      id: 'fix-detected-errors',
      label: 'Fix detected errors',
      mode: 'build',
      prompt: 'Inspect the project for errors and broken states, fix them, and return complete updated files.',
    });
  }

  if (lastMode === 'plan') {
    suggestions.push({
      id: 'build-from-plan',
      label: 'Build this plan',
      mode: 'build',
      prompt: 'Approved. Build the complete working application based on this plan and return full files.',
    });
  } else if (hasFiles) {
    suggestions.push({
      id: 'open-preview',
      label: 'Open Live Preview',
      action: 'preview',
    });
    suggestions.push({
      id: 'refine-mobile',
      label: 'Optimize for mobile',
      mode: 'build',
      prompt: 'Make the entire interface crisp on 390px mobile screens with zero overflow and comfortable touch targets. Return complete updated files.',
    });
    suggestions.push({
      id: 'add-interactivity',
      label: 'Add micro-interactions',
      mode: 'build',
      prompt: 'Add subtle hover states, smooth transitions, empty states, and interactive feedback across buttons and controls. Return complete updated files.',
    });
    suggestions.push({
      id: 'capture-preview',
      label: 'Capture snapshot',
      action: 'capture',
    });
  } else {
    suggestions.push({
      id: 'starter-build',
      label: 'Switch to Build mode',
      mode: 'build',
      prompt: 'Build the initial working version of this project with clean modern UI and responsive layout. Return complete files.',
    });
  }

  return suggestions.slice(0, 4);
}
