import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowLeft,
  Bell,
  Building2,
  Command,
  CreditCard,
  FileText,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  Lightbulb,
  LogOut,
  Menu,
  Plug,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type {
  OwnerAnnouncement,
  OwnerDateRange,
  OwnerSection,
  OwnerSecurityEvent,
} from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { BrandMark } from '../BrandMark';
import { UserAvatar } from '../UserAvatar';
import { OwnerCommandPalette } from './OwnerCommandPalette';

interface NavGroup {
  label: string;
  items: Array<{ id: OwnerSection; label: string; icon: typeof LayoutDashboard }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Platform',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'recommendations', label: 'Advisor', icon: Lightbulb },
      { id: 'users', label: 'Users', icon: Users },
      { id: 'workspaces', label: 'Workspaces', icon: Building2 },
      { id: 'projects', label: 'Projects', icon: FolderKanban },
      { id: 'templates', label: 'Templates', icon: LayoutTemplate },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'ai-usage', label: 'AI Usage', icon: Sparkles },
      { id: 'deployments', label: 'Deployments', icon: Rocket },
      { id: 'integrations', label: 'Integrations', icon: Plug },
      { id: 'api-keys', label: 'API Keys & Webhooks', icon: KeyRound },
      { id: 'billing', label: 'Billing', icon: CreditCard },
    ],
  },
  {
    label: 'Governance',
    items: [
      { id: 'roles', label: 'Roles & Permissions', icon: UserCog },
      { id: 'support', label: 'Support & Incidents', icon: LifeBuoy },
      { id: 'security', label: 'Security', icon: ShieldCheck },
      { id: 'audit-logs', label: 'Audit Logs', icon: FileText },
      { id: 'health', label: 'System Health', icon: Activity },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const RANGE_OPTIONS: Array<{ id: OwnerDateRange; label: string }> = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'all', label: 'All' },
];

interface SearchResults {
  users: Array<{ uid: string; email: string; displayName: string }>;
  workspaces: Array<{ id: string; name: string }>;
  deployments: Array<{ id: string; projectName: string; status: string }>;
  integrations: Array<{ id: string; label: string; provider: string }>;
  auditLogs: Array<{ id: string; action: string; actorEmail: string }>;
}

export function OwnerShell({
  section,
  onSelectSection,
  dateRange,
  onDateRangeChange,
  ownerEmail,
  ownerName,
  ownerPhotoUrl,
  alerts,
  announcement,
  onRefreshAll,
  onExitToStudio,
  onSignOut,
  children,
}: {
  section: OwnerSection;
  onSelectSection: (s: OwnerSection) => void;
  dateRange: OwnerDateRange;
  onDateRangeChange: (r: OwnerDateRange) => void;
  ownerEmail: string;
  ownerName: string;
  ownerPhotoUrl?: string | null;
  alerts: OwnerSecurityEvent[];
  announcement?: OwnerAnnouncement | null;
  onRefreshAll?: () => void;
  onExitToStudio: () => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void apiRequest<SearchResults>(`/api/owner/search?q=${encodeURIComponent(q)}`)
        .then((res) => setSearchResults(res))
        .catch(() => setSearchResults(null));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const warningCount = alerts.filter((a) => a.severity === 'warning' || a.severity === 'critical').length;

  const activeLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === section)?.label ?? 'Overview';

  const sidebarBody = (
    <div className="flex flex-col h-full">
      <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/80">
        <button
          type="button"
          onClick={() => onSelectSection('overview')}
          className="inline-flex items-center gap-2.5 font-display text-[14px] font-semibold tracking-tight whitespace-nowrap shrink-0"
        >
          <BrandMark size={18} />
          <span>AigoBuild</span>
          <span className="text-[11px] font-normal text-zinc-500">· Owner</span>
        </button>
      </div>

      <nav aria-label="Owner control centre navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-0.5">
            <p className="px-2.5 pb-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    setDrawerOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full h-9 px-2.5 rounded-lg inline-flex items-center gap-2.5 text-[13px] transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-zinc-200/80 dark:bg-zinc-800/90 text-[#09090b] dark:text-[#fafafa] font-medium'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-zinc-200 dark:border-zinc-800/80 space-y-2">
        <button
          type="button"
          onClick={() => onExitToStudio()}
          className="w-full h-8 px-2.5 rounded-lg inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Studio
        </button>
        <div className="px-1.5 pt-1 flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2.5 flex-1">
            <UserAvatar photoUrl={ownerPhotoUrl} name={ownerName} email={ownerEmail} size={30} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium truncate text-[#09090b] dark:text-[#fafafa]">{ownerName}</p>
              <p className="text-[11px] truncate text-zinc-500">{ownerEmail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out of owner dashboard"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  const hasSearchHits =
    searchResults &&
    (searchResults.users.length > 0 ||
      searchResults.workspaces.length > 0 ||
      searchResults.deployments.length > 0 ||
      searchResults.integrations.length > 0 ||
      searchResults.auditLogs.length > 0);

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#09090b] text-[#09090b] dark:text-[#fafafa] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 border-r border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0d0d10] sticky top-0 h-screen">
        {sidebarBody}
      </aside>

      {/* Mobile slide-in drawer */}
      {drawerOpen && (
        <div
          data-mobile-drawer
          role="dialog"
          aria-modal="true"
          aria-label="Owner navigation menu"
          className="fixed inset-0 z-[60] lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px] aigo-fade-in"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full bg-white dark:bg-[#0d0d10] border-r border-zinc-200 dark:border-zinc-800/80 shadow-2xl aigo-drawer-in flex flex-col">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3 z-20 h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarBody}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 sm:px-6 border-b border-zinc-200 dark:border-zinc-800/80 bg-white/90 dark:bg-[#09090b]/90 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-9 w-9 -ml-1.5 rounded-lg inline-flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-sm sm:text-base font-semibold tracking-tight truncate">
              {activeLabel}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Command palette button */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] text-[11px] text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Command className="w-3 h-3" />
              <span className="hidden sm:inline font-mono">K</span>
            </button>

            {/* Global search */}
            <div className="relative hidden md:block">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search users, workspaces, logs…"
                aria-label="Global owner search"
                className="w-56 xl:w-64 h-8 pl-8 pr-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] text-xs placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
              />
              {searchOpen && searchQuery.trim().length > 0 && (
                <div className="absolute right-0 mt-1.5 w-80 max-h-80 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-xl p-2 space-y-2 z-50">
                  {!hasSearchHits ? (
                    <p className="px-2 py-3 text-xs text-zinc-500 text-center">
                      No matching records found.
                    </p>
                  ) : (
                    <>
                      {searchResults!.users.length > 0 && (
                        <div>
                          <p className="px-2 py-1 text-[10px] font-medium text-zinc-400">Users</p>
                          {searchResults!.users.map((u) => (
                            <button
                              key={u.uid}
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                onSelectSection('users');
                              }}
                              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs"
                            >
                              <span className="font-medium block truncate">{u.displayName}</span>
                              <span className="text-[11px] text-zinc-500 block truncate">{u.email}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults!.workspaces.length > 0 && (
                        <div>
                          <p className="px-2 py-1 text-[10px] font-medium text-zinc-400">Workspaces</p>
                          {searchResults!.workspaces.map((w) => (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                onSelectSection('workspaces');
                              }}
                              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs truncate"
                            >
                              {w.name}
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults!.deployments.length > 0 && (
                        <div>
                          <p className="px-2 py-1 text-[10px] font-medium text-zinc-400">Deployments</p>
                          {searchResults!.deployments.map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                onSelectSection('deployments');
                              }}
                              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs flex justify-between gap-2"
                            >
                              <span className="truncate">{d.projectName}</span>
                              <span className="text-[11px] text-zinc-500 shrink-0">{d.status}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults!.auditLogs.length > 0 && (
                        <div>
                          <p className="px-2 py-1 text-[10px] font-medium text-zinc-400">Audit logs</p>
                          {searchResults!.auditLogs.map((l) => (
                            <button
                              key={l.id}
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                onSelectSection('audit-logs');
                              }}
                              className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs truncate"
                            >
                              {l.action} · {l.actorEmail}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Date range filter */}
            <div
              role="group"
              aria-label="Date range filter"
              className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
            >
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onDateRangeChange(opt.id)}
                  aria-pressed={dateRange === opt.id}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                    dateRange === opt.id
                      ? 'bg-white dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]'
                      : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Alerts popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((o) => !o)}
                aria-label="Security and platform notifications"
                className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 relative"
              >
                <Bell className="w-3.5 h-3.5" />
                {warningCount > 0 && (
                  <span className="sr-only">{warningCount} security alerts</span>
                )}
              </button>
              {alertsOpen && (
                <div className="absolute right-0 mt-1.5 w-80 max-h-96 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-xl p-3 space-y-2 z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-200 dark:border-zinc-800">
                    <span className="text-xs font-semibold">Recent Security Events</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAlertsOpen(false);
                        onSelectSection('security');
                      }}
                      className="text-[11px] text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                    >
                      View all
                    </button>
                  </div>
                  {alerts.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-4 text-center">No recent security events.</p>
                  ) : (
                    <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {alerts.slice(0, 6).map((evt) => (
                        <li key={evt.id} className="py-2 text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                            <span className="font-medium text-zinc-700 dark:text-zinc-300 capitalize">
                              {evt.severity}
                            </span>
                            <span className="font-mono tabular-nums">
                              {new Date(evt.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-zinc-600 dark:text-zinc-400 leading-snug">{evt.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>



        {announcement?.enabled && announcement.message.trim() && (
          <div className="px-4 sm:px-6 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#121215] text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 shrink-0">
                {announcement.severity}
              </span>
              <span className="text-zinc-800 dark:text-zinc-200 truncate">{announcement.message}</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-zinc-500 shrink-0">
              <span>{announcement.target === 'all' ? 'Visible to all users' : 'Owners only'}</span>
              <button
                type="button"
                onClick={() => onSelectSection('settings')}
                className="underline hover:text-[#09090b] dark:hover:text-[#fafafa]"
              >
                Edit
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>

      <OwnerCommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onSelectSection={onSelectSection}
        onDateRangeChange={onDateRangeChange}
        onRefreshAll={onRefreshAll}
        onExitToStudio={onExitToStudio}
      />
    </div>
  );
}
