import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, Copy, Search, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageMediaBanner, StudioCardCover } from '../components/PageMediaBanner';
import { displayBrandLabel, ProviderLogo } from '../components/ProviderLogo';
import { SiteFooter } from '../components/SiteFooter';
import {
  GroqProductionModelsPanel,
  WebVitalsReferencePanel,
} from '../components/StandardsCard';
import { useApp } from '../context/AppContext';
import type { RoutePath } from '../types';
import aiRouterImg from '../assets/images/ai_router_monolith_1798626020667.jpg';
import docsWorkflowImg from '../assets/images/docs_workflow_studio_1798542810657.jpg';
import docsVisualImg from '../assets/images/docs_visual_design_1798542809395.jpg';
import docsQualityImg from '../assets/images/docs_quality_testing_1798542809830.jpg';
import docsDatabaseImg from '../assets/images/docs_database_schema_1798542810952.jpg';
import docsCloudImg from '../assets/images/docs_cloud_deploy_1798542811207.jpg';
import docsSecurityImg from '../assets/images/docs_security_vault_1798542810929.jpg';

type DocCategory = 'All' | 'Workflow' | 'Editing' | 'Quality' | 'Data' | 'Shipping' | 'Security';

interface DocSection {
  id: string;
  num: string;
  category: Exclude<DocCategory, 'All'>;
  navLabel: string;
  title: string;
  body: string;
  highlights: readonly string[];
  imageSrc: string;
  imageAlt: string;
  logos: readonly string[];
  actionLabel: string;
  actionRoute: RoutePath;
}

const DOC_CATEGORIES: readonly DocCategory[] = [
  'All',
  'Workflow',
  'Editing',
  'Quality',
  'Data',
  'Shipping',
  'Security',
];

const DOC_SECTIONS: readonly DocSection[] = [
  {
    id: 'plan-build',
    num: '01',
    category: 'Workflow',
    navLabel: 'Plan vs. Build',
    title: 'Plan vs. Build mode',
    body: 'Use Plan mode when you want AigoBuild to clarify requirements and outline file architecture before modifying code. Switch to Build mode to generate complete, runnable source files inside your workspace.',
    highlights: [
      'Auto routes strictly across Groq models using standard credits with zero paid fallback.',
      'Individual paid models (Gemini, GPT-4o mini, Claude) apply plan entitlements server-side.',
    ],
    imageSrc: docsWorkflowImg,
    imageAlt: 'Minimalist dark workstation showing monochrome app architecture wireframes',
    logos: ['groq', 'gemini', 'openai', 'anthropic'],
    actionLabel: 'Open Workspace',
    actionRoute: '/workspace',
  },
  {
    id: 'visual-edits',
    num: '02',
    category: 'Editing',
    navLabel: 'Visual edits',
    title: 'Live preview, visual edits & DESIGN.md',
    body: 'Every workspace runs generated HTML, CSS, and JavaScript inside a sandboxed preview pane across desktop, tablet, and mobile viewports. Refine copy, spacing, or styling directly or export design tokens.',
    highlights: [
      'Quick-action edits apply directly and present an Undo toast for instant rollback.',
      'Attach up to 5 screenshots, PDF specs, or code files (max 4 MB each) per prompt.',
    ],
    imageSrc: docsVisualImg,
    imageAlt: 'Monochrome acrylic design system swatches laid out with a brushed steel ruler',
    logos: ['figma', 'tailwind', 'react'],
    actionLabel: 'View Design Systems',
    actionRoute: '/design-systems',
  },
  {
    id: 'doctor-testing',
    num: '03',
    category: 'Quality',
    navLabel: 'App Doctor & Testing',
    title: 'App Doctor & Preview Testing',
    body: 'Run static diagnostics in App Doctor to catch broken asset links, accessibility issues, mobile layout defects, and security pitfalls. Preview Testing runs sandboxed runtime checks and captures console errors.',
    highlights: [
      'Checkpoint-backed Auto-Fix & Re-Scan displays before and after score changes.',
      'Every automated repair preserves a snapshot so you can revert safely at any time.',
    ],
    imageSrc: docsQualityImg,
    imageAlt: 'Anodized dark aluminum calibration gauge beside a clear glass prism on slate',
    logos: ['typescript', 'vite', 'sentry'],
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
    imageSrc: docsDatabaseImg,
    imageAlt: 'Stacked smoked glass architectural layers separated by brushed silver spacers',
    logos: ['supabase', 'postgresql', 'firebase'],
    actionLabel: 'Open Database',
    actionRoute: '/database',
  },
  {
    id: 'deployments',
    num: '05',
    category: 'Shipping',
    navLabel: 'Deployments',
    title: 'Deployments & production readiness',
    body: 'Check launch readiness across build integrity, accessibility, responsive styling, and security rules. Connect GitHub or Vercel when you are ready to sync repositories and inspect filtered build logs.',
    highlights: [
      'Filter readiness items by category and launch targeted AI fixes directly from the checklist.',
      'Export any workspace as a standalone ZIP archive at any stage.',
    ],
    imageSrc: docsCloudImg,
    imageAlt: 'Brutalist brushed aluminum and smoked glass deployment racks in calm daylight',
    logos: ['github', 'vercel', 'netlify'],
    actionLabel: 'View Deployments',
    actionRoute: '/deployments',
  },
  {
    id: 'security-storage',
    num: '06',
    category: 'Security',
    navLabel: 'Security & keys',
    title: 'Saving, checkpoints & key isolation',
    body: 'Server-side AI keys remain strictly inside server environment variables and are never sent to the browser. Projects, code files, and screenshots stay private unless intentionally published.',
    highlights: [
      'Restore earlier states anytime from saved workspace checkpoints.',
      'Private projects stay scoped to your account unless intentionally published.',
    ],
    imageSrc: docsSecurityImg,
    imageAlt: 'Precision milled matte black titanium interlocking security block on basalt',
    logos: ['cloudflare', 'stripe', 'auth'],
    actionLabel: 'View Integrations',
    actionRoute: '/integrations',
  },
];

const QUICK_ROUTES: { title: string; detail: string; route: RoutePath; logos: readonly string[] }[] = [
  {
    title: 'Mobile App Builder',
    detail: 'Preview Android & iOS viewports and package installable PWA files.',
    route: '/mobile',
    logos: ['react', 'tailwind'],
  },
  {
    title: 'Website & ZIP Importer',
    detail: 'Bring existing HTML, archives, or repo folders directly into the canvas.',
    route: '/importer',
    logos: ['github', 'figma'],
  },
  {
    title: 'API Builder',
    detail: 'Design OpenAPI 3.1 specs, Express routers, and typed fetch clients.',
    route: '/api-builder',
    logos: ['nodejs', 'typescript'],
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

const SUPPORTED_STACK = ['groq', 'gemini', 'openai', 'anthropic', 'supabase', 'github', 'vercel', 'stripe', 'paystack'] as const;

export function DocsPage() {
  const { navigate } = useApp();
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<DocCategory>('All');
  const [refTab, setRefTab] = useState<'commands' | 'shortcuts'>('commands');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DOC_SECTIONS.filter((s) => {
      if (activeCategory !== 'All' && s.category !== activeCategory) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.body.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.logos.some((l) => displayBrandLabel(l).toLowerCase().includes(q)) ||
        s.highlights.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [query, activeCategory]);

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
      <div className="max-w-6xl mx-auto w-full min-w-0 px-4 sm:px-8 py-6 lg:py-10 space-y-8">
        {/* Hero Media Banner with real photo and stack logos */}
        <PageMediaBanner
          imageSrc={aiRouterImg}
          imageAlt="Monochrome architectural AI routing prism representing AigoBuild model orchestration"
          eyebrow="Reference Guide"
          title="AigoBuild documentation"
          description="Structured guides for Auto (Groq) routing, Plan vs. Build workflows, visual editing, automated diagnostics, database security, and production deployments."
          logos={['groq', 'llama', 'gemini', 'openai', 'anthropic', 'supabase', 'github', 'vercel']}
        />

        <div className="space-y-4">
          <GroqProductionModelsPanel />
          <WebVitalsReferencePanel />
        </div>

        {/* Well-Arranged Search + Category Filter Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800 min-w-0">
          <div
            role="tablist"
            aria-label="Documentation categories"
            className="flex items-center gap-1.5 overflow-x-auto max-w-full min-w-0 pb-1 md:pb-0"
          >
            {DOC_CATEGORIES.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCategory(cat)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                      : 'border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter guides or tools..."
              aria-label="Filter documentation"
              className="w-full h-9 pl-9 pr-8 rounded-lg border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Main 2-column indexed layout */}
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-start min-w-0">
          {/* Sticky Index */}
          <aside className="min-w-0 max-w-full lg:col-span-3 lg:sticky lg:top-20 space-y-5">
            <div className="space-y-2.5 min-w-0">
              <p className="text-xs font-medium text-zinc-500 px-2.5">On this page</p>
              <nav
                aria-label="Documentation sections"
                className="flex lg:flex-col gap-1 overflow-x-auto max-w-full pb-2 lg:pb-0"
              >
                {DOC_SECTIONS.map((s) => (
                  <a
                    key={s.id}
                    href={`#doc-${s.id}`}
                    onClick={() => setActiveCategory('All')}
                    className="px-2.5 py-2 rounded-lg text-xs text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors flex items-center justify-between gap-2 whitespace-nowrap lg:whitespace-normal shrink-0"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] text-zinc-400 tabular-nums shrink-0">{s.num}</span>
                      <span className="truncate">{s.navLabel}</span>
                    </span>
                    <ProviderLogo providerId={s.logos[0]} size={12} bare className="hidden lg:inline-flex opacity-80" />
                  </a>
                ))}
                <a
                  href="#doc-reference"
                  className="px-2.5 py-2 rounded-lg text-xs text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors flex items-center gap-2 whitespace-nowrap lg:whitespace-normal shrink-0"
                >
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums shrink-0">07</span>
                  <span>Commands &amp; shortcuts</span>
                </a>
              </nav>
            </div>

            <div className="hidden lg:block pt-4 border-t border-zinc-200 dark:border-zinc-800 px-2.5 space-y-2.5">
              <p className="text-xs font-medium text-zinc-500">Quick jumps</p>
              <div className="space-y-2">
                {QUICK_ROUTES.map((item) => (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => navigate(item.route)}
                    className="w-full text-left group space-y-0.5 py-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#09090b] dark:text-[#fafafa] group-hover:underline underline-offset-4">
                        {item.title}
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0">
                        {item.logos.map((lid) => (
                          <ProviderLogo key={lid} providerId={lid} size={11} bare />
                        ))}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 leading-snug">{item.detail}</p>
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* Content column */}
          <div className="min-w-0 lg:col-span-9 space-y-10">
            {filteredSections.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-12 text-center space-y-2">
                <p className="text-sm font-medium">No documentation guides match your filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveCategory('All');
                  }}
                  className="text-xs underline underline-offset-4 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                >
                  Show all guides
                </button>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-6 items-stretch">
                {filteredSections.map((section) => (
                  <article
                    key={section.id}
                    id={`doc-${section.id}`}
                    className="group scroll-mt-24 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden flex flex-col aigo-surface-hover hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                  >
                    <StudioCardCover
                      imageSrc={section.imageSrc}
                      imageAlt={section.imageAlt}
                      logos={section.logos}
                    />
                    <div className="p-5 sm:p-6 flex flex-col flex-1 gap-3">
                      <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums">{section.num}</span>
                          <span aria-hidden="true">·</span>
                          <span>{section.category}</span>
                        </div>
                        <span className="text-[11px] text-zinc-400 truncate">
                          {section.logos.map((l) => displayBrandLabel(l).split(' ')[0]).join(' / ')}
                        </span>
                      </div>

                      <div className="space-y-2 flex-1">
                        <h3 className="font-display text-base font-semibold tracking-tight text-[#09090b] dark:text-[#fafafa]">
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

                      <div className="pt-3 mt-auto border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(section.actionRoute)}
                          className="text-xs font-medium text-[#09090b] dark:text-[#fafafa] inline-flex items-center gap-1.5 hover:underline underline-offset-4 whitespace-nowrap"
                        >
                          {section.actionLabel}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {/* Mobile-only Quick Jumps */}
            <div className="grid sm:grid-cols-3 gap-4 lg:hidden">
              {QUICK_ROUTES.map((item) => (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => navigate(item.route)}
                  className="text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-2 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{item.title}</span>
                    <span className="inline-flex items-center gap-1">
                      {item.logos.map((lid) => (
                        <ProviderLogo key={lid} providerId={lid} size={12} bare />
                      ))}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 leading-snug">{item.detail}</p>
                </button>
              ))}
            </div>

            {/* Interactive Quick Reference Tabs */}
            <section
              id="doc-reference"
              className="scroll-mt-24 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center -space-x-1.5 shrink-0">
                    <ProviderLogo providerId="groq" size={26} />
                    <ProviderLogo providerId="gemini" size={26} />
                    <ProviderLogo providerId="openai" size={26} />
                    <ProviderLogo providerId="anthropic" size={26} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold tracking-tight">
                      Quick reference
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">
                      Copy slash commands into the composer or review studio shortcuts.
                    </p>
                  </div>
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
                        className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-6 hover:bg-zinc-50 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <code className="font-mono text-xs font-medium px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0 min-w-[92px] text-center">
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
                          className="self-start sm:self-center h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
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
                      <kbd className="self-start sm:self-center font-mono text-xs font-medium px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 whitespace-nowrap shrink-0 min-w-[128px] text-center">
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

            {/* Connected Stack & Live Service Configuration Callout */}
            <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="space-y-3">
                <div className="space-y-1">
                  <h3 className="font-display text-sm font-semibold">Check live service configuration</h3>
                  <p className="text-xs text-zinc-500">
                    Verify active connections for AI providers, Supabase, GitHub, Vercel, and payment gateways.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {SUPPORTED_STACK.map((id) => (
                    <span
                      key={id}
                      title={displayBrandLabel(id)}
                      className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500"
                    >
                      <ProviderLogo providerId={id} size={22} />
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/integrations')}
                className="self-start md:self-center h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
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
