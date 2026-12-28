import type { AiMode } from '../types';

export interface SlashCommand {
  command: string;
  label: string;
  description: string;
  mode?: AiMode;
  prompt: string;
}

export const SLASH_COMMANDS: SlashCommand[] = [
  {
    command: '/plan',
    label: 'Architecture Plan',
    description: 'Clarify scope, screens, and data model before building',
    mode: 'plan',
    prompt: 'Create a detailed step-by-step architecture plan, screen list, and data schema for ',
  },
  {
    command: '/build',
    label: 'Build Application',
    description: 'Switch to Build mode and generate full runnable files',
    mode: 'build',
    prompt: 'Build a complete, responsive application with clean monochrome UI for ',
  },
  {
    command: '/saas',
    label: 'SaaS MVP',
    description: 'Full SaaS layout with auth, workspace, settings, and billing UI',
    mode: 'build',
    prompt:
      'Build a modern SaaS web application with authentication screens, sidebar workspace layout, team settings, usage metrics, and a pricing section for ',
  },
  {
    command: '/dashboard',
    label: 'Analytics Dashboard',
    description: 'KPI cards, interactive charts, filters, and sortable tables',
    mode: 'build',
    prompt:
      'Design a precision dark analytics dashboard with summary KPI cards, interactive date-range filters, chart panels, and a searchable data table for ',
  },
  {
    command: '/landing',
    label: 'Product Landing',
    description: 'High-contrast hero, feature grid, pricing, FAQ, and footer',
    mode: 'build',
    prompt:
      'Create a minimal monochrome product landing page with a crisp hero section, feature breakdown, live product preview frame, pricing tiers, FAQ, and footer for ',
  },
  {
    command: '/store',
    label: 'E-commerce Store',
    description: 'Product catalog, variants, slide-out cart, and checkout flow',
    mode: 'build',
    prompt:
      'Build a responsive e-commerce storefront with category filtering, product detail modal, variant picker, persistent shopping bag, and checkout summary for ',
  },
  {
    command: '/api',
    label: 'REST API Spec',
    description: 'Endpoints, request/response schemas, and validation rules',
    mode: 'plan',
    prompt:
      'Design a clean REST API specification with route paths, HTTP methods, Zod validation schemas, error responses, and auth requirements for ',
  },
  {
    command: '/auth',
    label: 'Auth & Roles',
    description: 'Sign-in, sign-up, verification, and role-based access rules',
    mode: 'build',
    prompt:
      'Add email/password authentication flows, protected routes, inline validation errors, and row-level security policies for ',
  },
  {
    command: '/mobile',
    label: 'Mobile-First App',
    description: 'Touch-friendly 390px layout with bottom actions and responsive states',
    mode: 'build',
    prompt:
      'Build a mobile-first responsive web app optimized for 390px phone screens with touch-friendly controls, smooth cards, and zero horizontal overflow for ',
  },
  {
    command: '/fix',
    label: 'Debug & Polish',
    description: 'Audit layout bugs, edge cases, contrast, and responsiveness',
    mode: 'build',
    prompt:
      'Review this application for layout bugs, overflow issues, contrast problems, empty states, and error handling—then fix them cleanly.',
  },
];

export function extractSlashQuery(input: string): string | null {
  const match = input.match(/(?:^|\s)(\/[a-zA-Z-]*)$/);
  if (!match) return null;
  return match[1].toLowerCase();
}

export function filterSlashCommands(query: string): SlashCommand[] {
  const q = query.trim().toLowerCase();
  if (!q || q === '/') return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter(
    (cmd) =>
      cmd.command.startsWith(q) ||
      cmd.label.toLowerCase().includes(q.slice(1)) ||
      cmd.description.toLowerCase().includes(q.slice(1))
  );
}

export function applySlashCommand(input: string, command: SlashCommand): string {
  const match = input.match(/(?:^|\s)(\/[a-zA-Z-]*)$/);
  if (!match) return command.prompt;
  const idx = input.lastIndexOf(match[1]);
  const prefix = idx > 0 ? input.slice(0, idx) : '';
  return `${prefix}${command.prompt}`;
}
