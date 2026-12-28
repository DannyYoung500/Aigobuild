import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, Copy, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { SiteFooter } from '../components/SiteFooter';
import { useApp } from '../context/AppContext';
import type { RoutePath } from '../types';

interface DocSection {
  id: string;
  num: string;
  category: string;
  navLabel: string;
  title: string;
  body: string;
  highlights: readonly string[];
  actionLabel?: string;
  actionRoute?: RoutePath;
}

const DOC_SECTIONS: readonly DocSection[] = [
  {
    id: 'plan-build',
    num: '01',
    category: 'Workflow',
    navLabel: 'Plan vs. Build',
    title: 'Plan vs. Build mode',
    body: 'Use Plan mode when you want AigoBuild to clarify requirements and outline file architecture before modifying code. Switch to Build mode when you are ready to generate complete, runnable project source files directly inside your workspace.',
    highlights: [
      'Inline post-build summary cards show health status, Preview live, and one-tap Undo.',
      'Toggle between Simple view (focused chat + preview) and Full view (files, diffs, console).',
    ],
    actionLabel: 'Open Workspace',
    actionRoute: '/workspace',
  },
  {
    id: 'visual-edits',
    num: '02',
    category: 'Editing',
    navLabel: 'Visual edits',
    title: 'Live preview, visual edits & DESIGN.md',
    body: 'Every workspace runs generated HTML, CSS, and JavaScript inside a sandboxed preview pane with desktop, tablet, and mobile viewports. Select elements directly in preview to refine copy, spacing, or styling, or export design tokens from Design Systems.',
    highlights: [
      'Quick-action edits apply directly and present an Undo toast for instant rollback.',
      'Attach up to 5 screenshots, PDF specs, or code files (max 4 MB each) per prompt.',
    ],
    actionLabel: 'View Design Systems',
    actionRoute: '/design-systems',
  },
  {
    id: 'doctor-testing',
    num: '03',
    category: 'Quality',
    navLabel: 'App Doctor & Testing',
    title: 'App Doctor & Preview Testing',
    body: 'Run static diagnostics in App Doctor to catch broken asset links, accessibility issues, mobile layout defects, and security pitfalls. Preview Testing runs sandboxed runtime checks and reports console failures directly.',
    highlights: [
      'Checkpoint-backed Auto-Fix & Re-Scan displays before and after score changes.',
      'Every automated repair preserves a snapshot so you can revert safely at any time.',
    ],
    actionLabel: 'Open App Doctor',
    actionRoute: '/doctor',
  },
  {
    id: 'database-rls',
    num: '04',
    category: 'Data',
    navLabel: 'Database & RLS',
    title: 'Database integration & RLS guidance',
    body: 'Connect Supabase to inspect live PostgreSQL tables, review rows, generate validated table SQL, and follow a guided launch readiness stepper covering Row Level Security policies.',
    highlights: [
      'Projects work fully in client-side preview even before connecting an external database.',
      'Review RLS checklist steps before opening tables to production traffic.',
    ],
    actionLabel: 'Open Database',
    actionRoute: '/database',
  },
  {
    id: 'deployments',
    num: '05',
    category: 'Shipping',
    navLabel: 'Deployments',
    title: 'Deployments & production readiness',
    body: 'Check launch readiness across build integrity, accessibility, responsive styling, and security rules. Connect GitHub or Vercel when you are ready to sync repositories and review filtered build logs.',
    highlights: [
      'Filter readiness items by category and launch targeted AI fixes directly from the checklist.',
      'Export any workspace as a standalone ZIP archive at any stage.',
    ],
    actionLabel: 'View Deployments',
    actionRoute: '/deployments',
  },
  {
    id: 'security-storage',
    num: '06',
    category: 'Security',
    navLabel: 'Security & keys',
    title: 'Saving, checkpoints & key isolation',
    body: 'Server-side AI keys remain strictly inside server environment variables and are never sent to the browser. Your projects, code files, and captured screenshots stay private to your account unless intentionally published to the Gallery.',
    highlights: [
      'Restore earlier states anytime from saved workspace checkpoints.',
      'Zero invented demo templates or hidden public exposure of private projects.',
    ],
    actionLabel: 'View Integrations',
    actionRoute: '/integrations',
  },
];

const SLASH_COMMANDS = [
  { command: '/plan', description: 'Outline structure and clarify requirements before generating code.' },
  { command: '/saas', description: 'Scaffold a multi-page software interface with navigation and settings.' },
  { command: '/dashboard', description: 'Generate structured KPI tables, filters, and reporting panels.' },
  { command: '/store', description: 'Create a responsive product catalogue, collection filters, and item views.' },
  { command: '/api', description: 'Draft server-side endpoint logic, validation, and data handling.' },
  { command: '/fix', description: 'Diagnose and repair runtime errors, layout issues, or broken references.' },
] as const;

const KEYBOARD_SHORTCUTS = [
  { keys: 'Cmd / Ctrl + K', description: 'Open Command Palette to navigate, search, or toggle theme.' },
  { keys: '?', description: 'Display the full keyboard shortcut reference outside text inputs.' },
  { keys: 'Esc', description: 'Close active dialogs, drawers, quick menus, or overlays.' },
  { keys: '/', description: 'Open slash command menu inside the AI prompt composer.' },
] as const;

export function DocsPage() {
  const { navigate } = useApp();
  const [query, setQuery] = useState('');
  const [refTab, setRefTab] = useState<'commands' | 'shortcuts'>('commands');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_SECTIONS;
    return DOC_SECTIONS.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.body.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.highlights.some((h) => h.toLowerCase().includes(q))
    );
  }, [query]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(text);
      window.setTimeout(() => setCopiedKey((prev) => (prev === text ? null : prev)), 1500);
    } catch {
      // Clipboard may be restricted in sandboxed frames
    }
  };

  return (
    <AppShell
      title="Documentation"
      footer={<SiteFooter compact />}
      actions={
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="h-9 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium whitespace-nowrap"
        >
          Back to Home
        </button>
      }
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 lg:py-12">
        {/* Header & Search */}
        <section className="pb-8 border-b border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-zinc-500">Reference Guide</p>
            <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-[-0.03em] leading-[1.1]">
              AigoBuild documentation
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Practical guides for planning, building, inspecting source code, running diagnostics, and preparing production deployments.
            </p>
          </div>
          <div className="relative w-full md:w-80 shrink-0">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter documentation..."
              aria-label="Filter documentation"
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111113] text-sm"
            />
          </div>
        </section>

        {/* Main 2-column indexed layout */}
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 pt-8 lg:pt-10 items-start">
          {/* Sticky Index */}
          <aside className="lg:col-span-3 lg:sticky lg:top-20 space-y-4">
            <p className="text-xs font-medium text-zinc-500">On this page</p>
            <nav
              aria-label="Documentation sections"
              className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0"
            >
              {DOC_SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`#doc-${s.id}`}
                  className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors flex items-center gap-2 whitespace-nowrap lg:whitespace-normal shrink-0"
                >
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums shrink-0">{s.num}</span>
                  <span>{s.navLabel}</span>
                </a>
              ))}
              <a
                href="#doc-reference"
                className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors flex items-center gap-2 whitespace-nowrap lg:whitespace-normal shrink-0"
              >
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums shrink-0">07</span>
                <span>Commands &amp; shortcuts</span>
              </a>
            </nav>
          </aside>

          {/* Content column */}
          <div className="lg:col-span-9 space-y-10">
            {filteredSections.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center space-y-2">
                <p className="text-sm font-medium">No documentation sections match your search.</p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-xs underline underline-offset-4 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                >
                  Reset filter
                </button>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-6">
                {filteredSections.map((section) => (
                  <article
                    key={section.id}
                    id={`doc-${section.id}`}
                    className="scroll-mt-24 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-6 flex flex-col gap-4 aigo-surface-hover"
                  >
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <span className="font-mono tabular-nums">{section.num}</span>
                      <span aria-hidden="true">·</span>
                      <span>{section.category}</span>
                    </div>
                    <div className="space-y-2 flex-1">
                      <h3 className="font-display text-base font-semibold tracking-tight">
                        {section.title}
                      </h3>
                      <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {section.body}
                      </p>
                      <ul className="pt-2 space-y-1.5 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        {section.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <span aria-hidden="true" className="text-zinc-400 mt-0.5">—</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {section.actionRoute && section.actionLabel && (
                      <button
                        type="button"
                        onClick={() => navigate(section.actionRoute!)}
                        className="self-start text-xs font-medium text-[#09090b] dark:text-[#fafafa] inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-80 transition-opacity"
                      >
                        {section.actionLabel}
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}

            {/* Interactive Quick Reference Tabs */}
            <section
              id="doc-reference"
              className="scroll-mt-24 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-base font-semibold tracking-tight">
                    Quick reference
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Copy slash commands directly into the prompt composer or review studio shortcuts.
                  </p>
                </div>
                <div
                  role="tablist"
                  aria-label="Quick reference tabs"
                  className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5 bg-zinc-50 dark:bg-[#0d0d10]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={refTab === 'commands'}
                    onClick={() => setRefTab('commands')}
                    className={`h-8 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      refTab === 'commands'
                        ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                        : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                    }`}
                  >
                    Slash commands
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={refTab === 'shortcuts'}
                    onClick={() => setRefTab('shortcuts')}
                    className={`h-8 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      refTab === 'shortcuts'
                        ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                        : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                    }`}
                  >
                    Keyboard shortcuts
                  </button>
                </div>
              </div>

              {refTab === 'commands' ? (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {SLASH_COMMANDS.map((item) => {
                    const isCopied = copiedKey === item.command;
                    return (
                      <div
                        key={item.command}
                        className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-6"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <code className="font-mono text-xs font-medium px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0">
                            {item.command}
                          </code>
                          <span className="text-sm text-zinc-600 dark:text-zinc-400">
                            {item.description}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopy(item.command)}
                          aria-label={`Copy ${item.command}`}
                          className="self-start sm:self-center h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {isCopied ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {KEYBOARD_SHORTCUTS.map((item) => (
                    <div
                      key={item.keys}
                      className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6"
                    >
                      <kbd className="self-start sm:self-center font-mono text-xs font-medium px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 whitespace-nowrap shrink-0">
                        {item.keys}
                      </kbd>
                      <span className="text-sm text-zinc-600 dark:text-zinc-400">
                        {item.description}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Integrations callout */}
            <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-display text-sm font-semibold">Check live service configuration</h3>
                <p className="text-xs text-zinc-500">
                  Verify whether Gemini API, cloud account sync, Supabase, GitHub, and Vercel are connected.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/integrations')}
                className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap shrink-0"
              >
                View Integrations
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
