import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Code2,
  CreditCard,
  Database,
  Download,
  FlaskConical,
  FolderKanban,
  History,
  Keyboard,
  LayoutTemplate,
  Lock,
  MessageSquare,
  Moon,
  Palette,
  Plug,
  Rocket,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Sun,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageMediaBanner } from '../components/PageMediaBanner';
import settingsPhoto from '../assets/images/landing_hero_monolith_1798392391317.jpg';
import { useApp } from '../context/AppContext';
import type { AiMode, ReasoningLevel } from '../types';

type SettingsCategoryId =
  | 'all'
  | 'general'
  | 'workspace'
  | 'development'
  | 'infrastructure'
  | 'security';

interface SettingsNavLink {
  id: string;
  category: Exclude<SettingsCategoryId, 'all'>;
  title: string;
  description: string;
  keywords: string;
  route: '/team' | '/projects' | '/conversations' | '/templates' | '/design-systems' | '/editor' | '/testing' | '/doctor' | '/deployments' | '/integrations' | '/database' | '/security' | '/account' | '/checkpoints' | '/billing';
  icon: typeof Users;
}

const SETTINGS_CATEGORIES: Array<{ id: SettingsCategoryId; label: string }> = [
  { id: 'all', label: 'All settings' },
  { id: 'general', label: 'General' },
  { id: 'workspace', label: 'Workspace management' },
  { id: 'development', label: 'Development' },
  { id: 'infrastructure', label: 'Infrastructure & data' },
  { id: 'security', label: 'Security & billing' },
];

const SETTINGS_LINKS: SettingsNavLink[] = [
  {
    id: 'members',
    category: 'workspace',
    title: 'Members & permissions',
    description: 'Invite teammates, manage workspace roles, and review active access.',
    keywords: 'team members roles invite permissions access workspace',
    route: '/team',
    icon: Users,
  },
  {
    id: 'projects',
    category: 'workspace',
    title: 'Project access',
    description: 'Browse, organize, rename, and manage every project in this workspace.',
    keywords: 'projects library apps archive rename organize',
    route: '/projects',
    icon: FolderKanban,
  },
  {
    id: 'conversations',
    category: 'workspace',
    title: 'Conversation history',
    description: 'Resume or review past AI planning and build conversations.',
    keywords: 'chat conversations history messages threads',
    route: '/conversations',
    icon: MessageSquare,
  },
  {
    id: 'templates',
    category: 'development',
    title: 'Templates',
    description: 'Launch new apps from curated starting architectures.',
    keywords: 'templates starter blueprints gallery',
    route: '/templates',
    icon: LayoutTemplate,
  },
  {
    id: 'design-systems',
    category: 'development',
    title: 'Design systems',
    description: 'Manage reusable colors, typography tokens, and UI rules.',
    keywords: 'design tokens typography theme palette components',
    route: '/design-systems',
    icon: Palette,
  },
  {
    id: 'editor',
    category: 'development',
    title: 'Code editor',
    description: 'Open the full multi-file source code editor.',
    keywords: 'code editor files source syntax',
    route: '/editor',
    icon: Code2,
  },
  {
    id: 'testing',
    category: 'development',
    title: 'Testing & verification',
    description: 'Review automated build checks and runtime verification reports.',
    keywords: 'testing checks qa verification errors',
    route: '/testing',
    icon: FlaskConical,
  },
  {
    id: 'doctor',
    category: 'development',
    title: 'App Doctor',
    description: 'Diagnose and repair broken layouts, missing files, and runtime bugs.',
    keywords: 'doctor debug repair fix health diagnostics',
    route: '/doctor',
    icon: Stethoscope,
  },
  {
    id: 'deployments',
    category: 'infrastructure',
    title: 'Deployments & domains',
    description: 'Publish projects, inspect build history, and manage connected domains.',
    keywords: 'deploy publish hosting domains vercel github production',
    route: '/deployments',
    icon: Rocket,
  },
  {
    id: 'integrations',
    category: 'infrastructure',
    title: 'Connected applications',
    description: 'Connect external repositories, databases, design tools, and services.',
    keywords: 'integrations connectors github supabase figma drive oauth api',
    route: '/integrations',
    icon: Plug,
  },
  {
    id: 'database',
    category: 'infrastructure',
    title: 'Data management',
    description: 'Inspect connected schemas, tables, and application storage.',
    keywords: 'database data tables schema storage sql records',
    route: '/database',
    icon: Database,
  },
  {
    id: 'security',
    category: 'security',
    title: 'Security inspector',
    description: 'Audit project code for secrets, unsafe patterns, and security rules.',
    keywords: 'security audit secrets rules vulnerabilities scan',
    route: '/security',
    icon: ShieldCheck,
  },
  {
    id: 'account',
    category: 'security',
    title: 'Account & identity',
    description: 'Manage your profile details, email, and authentication session.',
    keywords: 'account profile email password identity auth sign out',
    route: '/account',
    icon: UserCircle,
  },
  {
    id: 'checkpoints',
    category: 'security',
    title: 'Checkpoints & history',
    description: 'Restore earlier project snapshots and review build milestones.',
    keywords: 'checkpoints snapshots backups rollback restore history',
    route: '/checkpoints',
    icon: History,
  },
  {
    id: 'billing',
    category: 'security',
    title: 'Plans & credits',
    description: 'Review your active plan, AI credit usage, invoices, and payment methods.',
    keywords: 'billing plan credits usage invoice payment subscription upgrade',
    route: '/billing',
    icon: CreditCard,
  },
];

const SHORTCUTS = [
  { label: 'Command Palette', keys: 'Ctrl / Cmd + K' },
  { label: 'Slash Commands in composer', keys: '/' },
  { label: 'Keyboard Shortcuts guide', keys: '?' },
  { label: 'Save active file', keys: 'Ctrl / Cmd + S' },
  { label: 'Send prompt', keys: 'Enter' },
  { label: 'Insert newline in prompt', keys: 'Shift + Enter' },
];

export function SettingsPage() {
  const { preferences, updatePreferences, projects, activeWorkspace, navigate } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SettingsCategoryId>('all');

  const q = query.trim().toLowerCase();

  const matchesText = (haystack: string) => !q || haystack.toLowerCase().includes(q);

  const showGeneral =
    (category === 'all' || category === 'general') &&
    (matchesText('general workspace info appearance dark light theme accent purple shortcuts keyboard'));
  const showAppearance =
    (category === 'all' || category === 'general') &&
    matchesText('appearance theme obsidian dark gallery light purple accent');
  const showShortcuts =
    (category === 'all' || category === 'general') &&
    matchesText('keyboard shortcuts command palette slash save prompt');
  const showAiDefaults =
    (category === 'all' || category === 'development') &&
    matchesText('ai workspace defaults mode plan build reasoning depth preview refresh');
  const showExportData =
    (category === 'all' || category === 'infrastructure') &&
    matchesText('export json data backup project metadata download');

  const visibleLinks = useMemo(
    () =>
      SETTINGS_LINKS.filter((item) => {
        if (category !== 'all' && item.category !== category) return false;
        return matchesText(`${item.title} ${item.description} ${item.keywords}`);
      }),
    [category, q]
  );

  const linksByCategory = (cat: Exclude<SettingsCategoryId, 'all'>) =>
    visibleLinks.filter((item) => item.category === cat);

  const hasResults =
    showGeneral || showAppearance || showShortcuts || showAiDefaults || showExportData || visibleLinks.length > 0;

  const handleExportAll = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), projects }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aigobuild-projects-summary.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell title="Settings" subtitle="Configure your workspace, AI defaults, integrations, and security">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <PageMediaBanner
          compact
          eyebrow="Workspace Centre"
          title="Control every tool and policy"
          description="Tune AI defaults, appearance, team permissions, connected integrations, security posture, and billing preferences from one console."
          imageSrc={settingsPhoto}
          imageAlt="Architectural brushed dark monolith studio artwork"
          logos={['google', 'supabase', 'github', 'vercel', 'stripe']}
        />
        {/* Search header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-violet-500 font-medium">
              Workspace Centre
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight mt-1">
              Settings
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              Manage {activeWorkspace?.name ?? 'your workspace'} preferences, tools, and account access.
            </p>
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search settings..."
              aria-label="Search settings"
              className="w-full h-10 pl-9 pr-9 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] text-sm placeholder:text-zinc-500 focus:outline-none focus:border-violet-500 transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear settings search"
                className="p-1 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] absolute right-2 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile category strip */}
        <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1">
          {SETTINGS_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-violet-600 border-violet-500 text-white'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-8">
          {/* Desktop category rail */}
          <aside className="hidden lg:block space-y-1 self-start sticky top-6">
            {SETTINGS_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`w-full h-9 px-3 rounded-lg text-left text-xs font-medium transition-colors flex items-center justify-between ${
                    active
                      ? 'bg-violet-600/15 text-violet-700 dark:text-violet-300 border border-violet-500/30'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 border border-transparent'
                  }`}
                >
                  <span>{cat.label}</span>
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />}
                </button>
              );
            })}
          </aside>

          {/* Main settings content */}
          <div className="space-y-8 min-w-0">
            {!hasResults && (
              <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center space-y-2">
                <p className="text-sm font-medium">No matching settings found</p>
                <p className="text-xs text-zinc-500">Try a different keyword or reset the category filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCategory('all');
                  }}
                  className="mt-2 h-8 px-3 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
                >
                  Show all settings
                </button>
              </div>
            )}

            {/* General */}
            {(showGeneral || showAppearance || showShortcuts) && (
              <section className="space-y-4">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-violet-500" />
                  <h2 className="font-display text-base font-semibold tracking-tight">General</h2>
                </div>

                {showGeneral && activeWorkspace && (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-500">Active workspace</p>
                      <p className="text-sm font-semibold mt-0.5 truncate">{activeWorkspace.name}</p>
                      <p className="text-xs text-zinc-500 mt-0.5 capitalize">
                        Role: {activeWorkspace.role} · {projects.length} {projects.length === 1 ? 'project' : 'projects'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/team')}
                      className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:border-violet-500 hover:text-violet-500 transition-colors"
                    >
                      Manage workspace
                    </button>
                  </div>
                )}

                {showAppearance && (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {([
                      { id: 'dark', label: 'Obsidian Dark', desc: 'Black, graphite, and violet accent workspace', icon: Moon },
                      { id: 'light', label: 'Gallery Light', desc: 'Crisp white, silver, and high-contrast ink', icon: Sun },
                    ] as const).map((item) => {
                      const Icon = item.icon;
                      const active = preferences.theme === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void updatePreferences({ theme: item.id })}
                          aria-pressed={active}
                          className={`text-left p-4 rounded-2xl border transition-colors ${
                            active
                              ? 'border-violet-500 bg-violet-500/5 dark:bg-violet-500/10'
                              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] hover:border-zinc-400 dark:hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium">{item.label}</span>
                            <Icon className={`w-4 h-4 ${active ? 'text-violet-500' : 'text-zinc-500'}`} />
                          </div>
                          <p className="text-xs text-zinc-500">{item.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {showShortcuts && (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] overflow-hidden">
                    <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                      <Keyboard className="w-3.5 h-3.5 text-zinc-400" />
                      <span className="text-xs font-semibold">Keyboard shortcuts</span>
                    </div>
                    <div className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                      {SHORTCUTS.map((sc) => (
                        <div key={sc.label} className="px-4 py-2.5 flex items-center justify-between gap-3">
                          <span className="text-zinc-600 dark:text-zinc-400">{sc.label}</span>
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                            {sc.keys}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Workspace management */}
            {linksByCategory('workspace').length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-violet-500" />
                  <h2 className="font-display text-base font-semibold tracking-tight">Workspace management</h2>
                </div>
                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
                  {linksByCategory('workspace').map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.route)}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/70 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="h-9 w-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{item.title}</p>
                            <p className="text-xs text-zinc-500 truncate">{item.description}</p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Development */}
            {(showAiDefaults || linksByCategory('development').length > 0) && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-violet-500" />
                  <h2 className="font-display text-base font-semibold tracking-tight">Development</h2>
                </div>

                {showAiDefaults && (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] divide-y divide-zinc-200 dark:divide-zinc-800">
                    <div className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium">Default workspace mode</p>
                        <p className="text-xs text-zinc-500">Choose whether new chats start in Plan or Build mode.</p>
                      </div>
                      <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0">
                        {(['plan', 'build'] as AiMode[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => void updatePreferences({ defaultMode: m })}
                            aria-pressed={preferences.defaultMode === m}
                            className={`h-8 px-3 rounded-md text-xs font-medium capitalize transition-colors ${
                              preferences.defaultMode === m
                                ? 'bg-violet-600 text-white'
                                : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <label htmlFor="pref-reasoning" className="text-sm font-medium block">
                          Reasoning depth
                        </label>
                        <p className="text-xs text-zinc-500">Controls AI thinking depth on chat and code generation.</p>
                      </div>
                      <select
                        id="pref-reasoning"
                        value={preferences.defaultReasoning}
                        onChange={(e) => void updatePreferences({ defaultReasoning: e.target.value as ReasoningLevel })}
                        className="h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#18181f] text-xs font-medium focus:outline-none focus:border-violet-500 shrink-0"
                      >
                        <option value="low">Fast</option>
                        <option value="medium">Balanced</option>
                        <option value="high">Deep</option>
                      </select>
                    </div>

                    <div className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium">Automatic live preview refresh</p>
                        <p className="text-xs text-zinc-500">Reload Preview automatically after Build mode writes updated files.</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={preferences.autoPreview}
                        onClick={() => void updatePreferences({ autoPreview: !preferences.autoPreview })}
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                          preferences.autoPreview ? 'bg-violet-600' : 'bg-zinc-300 dark:bg-zinc-700'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full transition-transform bg-white ${
                            preferences.autoPreview ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                )}

                {linksByCategory('development').length > 0 && (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
                    {linksByCategory('development').map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(item.route)}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/70 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="h-9 w-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-medium">{item.title}</p>
                              <p className="text-xs text-zinc-500 truncate">{item.description}</p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Infrastructure & data */}
            {(linksByCategory('infrastructure').length > 0 || showExportData) && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-violet-500" />
                  <h2 className="font-display text-base font-semibold tracking-tight">Infrastructure &amp; data</h2>
                </div>

                {linksByCategory('infrastructure').length > 0 && (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
                    {linksByCategory('infrastructure').map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(item.route)}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/70 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="h-9 w-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-medium">{item.title}</p>
                              <p className="text-xs text-zinc-500 truncate">{item.description}</p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {showExportData && (
                  <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium">Export project metadata</p>
                      <p className="text-xs text-zinc-500 tabular-nums">
                        Download a JSON summary of your {projects.length} {projects.length === 1 ? 'project' : 'projects'}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportAll}
                      className="h-9 px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:border-violet-500 hover:text-violet-500 transition-colors shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export JSON
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Security & billing */}
            {linksByCategory('security').length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-violet-500" />
                  <h2 className="font-display text-base font-semibold tracking-tight">Security &amp; billing</h2>
                </div>
                <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
                  {linksByCategory('security').map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.route)}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/70 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="h-9 w-9 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{item.title}</p>
                            <p className="text-xs text-zinc-500 truncate">{item.description}</p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
