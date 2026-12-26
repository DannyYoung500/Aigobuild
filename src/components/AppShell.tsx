import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Code2,
  CreditCard,
  Database,
  Eye,
  FlaskConical,
  FolderKanban,
  GitCompare,
  HelpCircle,
  Home,
  LayoutTemplate,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Rocket,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { RoutePath } from '../types';
import { listAiTasks } from '../utils/aiTasks';
import { TEMPLATES } from '../utils/templates';
import { BrandMark } from './BrandMark';
import { UserAvatar } from './UserAvatar';

interface NavItem {
  label: string;
  path: RoutePath;
  icon: typeof Home;
  action?: 'new-project' | 'search';
}

const WORKSPACE_NAV: NavItem[] = [
  { label: 'Home', path: '/dashboard', icon: Home },
  { label: 'My Projects', path: '/projects', icon: FolderKanban },
  { label: 'Conversations', path: '/conversations', icon: MessageSquare },
];

const BUILD_NAV: NavItem[] = [
  { label: 'AI App Builder', path: '/workspace', icon: Sparkles },
  { label: 'Templates', path: '/templates', icon: LayoutTemplate },
  { label: 'Design Systems', path: '/design-systems', icon: Palette },
  { label: 'AI Tasks', path: '/tasks', icon: ListChecks },
  { label: 'Checkpoints', path: '/checkpoints', icon: GitCompare },
  { label: 'Code Editor', path: '/editor', icon: Code2 },
];

const DEV_NAV: NavItem[] = [
  { label: 'Preview & Testing', path: '/testing', icon: FlaskConical },
  { label: 'Database Manager', path: '/database', icon: Database },
  { label: 'Integrations', path: '/integrations', icon: Plug },
  { label: 'Deployments', path: '/deployments', icon: Rocket },
  { label: 'Security Inspector', path: '/security', icon: Shield },
  { label: 'Analytics', path: '/analytics', icon: BarChart3 },
];

const ACCOUNT_NAV: NavItem[] = [
  { label: 'Team & Sharing', path: '/team', icon: Users },
  { label: 'Usage & Billing', path: '/billing', icon: CreditCard },
  { label: 'Settings', path: '/settings', icon: Settings },
  { label: 'Documentation', path: '/docs', icon: BookOpen },
  { label: 'Help & Support', path: '/docs', icon: HelpCircle },
];

const ALL_SEARCHABLE_PAGES: NavItem[] = [
  ...WORKSPACE_NAV,
  ...BUILD_NAV,
  ...DEV_NAV,
  { label: 'Team & Sharing', path: '/team', icon: Users },
  { label: 'Usage & Billing', path: '/billing', icon: CreditCard },
  { label: 'Settings', path: '/settings', icon: Settings },
  { label: 'Account', path: '/account', icon: Activity },
  { label: 'Documentation', path: '/docs', icon: BookOpen },
];

const COLLAPSED_STORAGE_KEY = 'aigobuild.sidebar.collapsed.v1';

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function GlobalSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { projects, navigate } = useApp();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const matchingPages = useMemo(
    () =>
      ALL_SEARCHABLE_PAGES.filter((p) => !q || p.label.toLowerCase().includes(q)).slice(0, 8),
    [q]
  );

  const matchingProjects = useMemo(
    () =>
      projects
        .filter(
          (p) =>
            !p.archived &&
            (!q ||
              p.name.toLowerCase().includes(q) ||
              p.description.toLowerCase().includes(q))
        )
        .slice(0, 6),
    [projects, q]
  );

  const matchingTemplates = useMemo(
    () =>
      TEMPLATES.filter(
        (t) =>
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
      ).slice(0, 4),
    [q]
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-[2px] flex items-start justify-center pt-[10vh] px-4 aigo-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-12 px-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2.5">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, projects, or templates..."
            aria-label="Search AigoBuild"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="text-[11px] font-mono text-zinc-400 border border-zinc-200 dark:border-zinc-700 rounded px-1.5 py-0.5 hover:text-[#09090b] dark:hover:text-[#fafafa]"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {matchingProjects.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Projects
              </p>
              {matchingProjects.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/workspace', { projectId: proj.id });
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <FolderKanban className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span className="font-medium truncate">{proj.name}</span>
                  </span>
                  <span className="text-[10px] text-zinc-500 shrink-0">Open</span>
                </button>
              ))}
            </div>
          )}

          {matchingPages.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Navigation
              </p>
              {matchingPages.map((page) => {
                const Icon = page.icon;
                return (
                  <button
                    key={`${page.path}-${page.label}`}
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(page.path);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                  >
                    <Icon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>{page.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {matchingTemplates.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Templates
              </p>
              {matchingTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/templates');
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <LayoutTemplate className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span className="truncate">{tpl.name}</span>
                  </span>
                  <span className="text-[10px] text-zinc-500 shrink-0">{tpl.category}</span>
                </button>
              ))}
            </div>
          )}

          {matchingProjects.length === 0 &&
            matchingPages.length === 0 &&
            matchingTemplates.length === 0 && (
              <p className="py-10 text-center text-xs text-zinc-500">
                No matching pages, projects, or templates.
              </p>
            )}
        </div>
      </div>
    </div>
  );
}

export function SidebarNavBody({
  collapsed = false,
  onToggleCollapse,
  onCloseDrawer,
  onOpenSearch,
  showCloseButton = false,
}: {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onCloseDrawer?: () => void;
  onOpenSearch?: () => void;
  showCloseButton?: boolean;
}) {
  const {
    route,
    navigate,
    user,
    isPlatformOwner,
    displayName,
    projects,
    workspaces,
    activeWorkspaceId,
    setActiveWorkspaceId,
    preferences,
    updatePreferences,
    createNewProject,
    logout,
  } = useApp();

  const recentProjects = useMemo(
    () =>
      [...projects]
        .filter((p) => !p.archived)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 3),
    [projects]
  );

  const handleNewProject = async () => {
    const { project } = await createNewProject({
      name: 'Untitled Project',
      description: 'Created from AigoBuild studio.',
      mode: preferences.defaultMode,
    });
    onCloseDrawer?.();
    navigate('/workspace', { projectId: project.id });
  };

  const toggleTheme = () => {
    void updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' });
  };

  const renderNavRow = (item: NavItem) => {
    const Icon = item.icon;
    const isHelp = item.label === 'Help & Support';
    const active = !isHelp && route.path === item.path;
    return (
      <button
        key={`${item.path}-${item.label}`}
        type="button"
        title={collapsed ? item.label : undefined}
        onClick={() => {
          onCloseDrawer?.();
          navigate(item.path);
        }}
        aria-current={active ? 'page' : undefined}
        className={`w-full h-8 inline-flex items-center rounded-lg text-[13px] transition-colors whitespace-nowrap ${
          collapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
        } ${
          active
            ? 'bg-zinc-200/85 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa] font-medium'
            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-[#09090b] dark:hover:text-[#fafafa]'
        }`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </button>
    );
  };

  const renderSection = (label: string, items: NavItem[]) => (
    <div className="space-y-0.5">
      {!collapsed && (
        <p className="px-2.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
          {label}
        </p>
      )}
      {items.map(renderNavRow)}
    </div>
  );

  return (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div
        className={`h-14 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center shrink-0 ${
          collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}
      >
        {!collapsed && (
          <button
            type="button"
            onClick={() => {
              onCloseDrawer?.();
              navigate('/');
            }}
            className="inline-flex items-center gap-2.5 font-display text-[15px] font-semibold tracking-tight whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity"
          >
            <BrandMark size={19} />
            <span>AigoBuild</span>
          </button>
        )}

        {showCloseButton ? (
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label="Close navigation menu"
            className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <X className="w-4 h-4" />
          </button>
        ) : onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        ) : null}
      </div>

      {/* Workspace switcher + Search + New Project */}
      <div className="p-3 space-y-2 shrink-0">
        {!collapsed && user && workspaces.length > 0 && (
          <div>
            <label htmlFor="sidebar-workspace-switch" className="sr-only">
              Active workspace
            </label>
            <select
              id="sidebar-workspace-switch"
              value={activeWorkspaceId ?? ''}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#141417] text-xs font-medium text-[#09090b] dark:text-[#fafafa]"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id} className="bg-white dark:bg-zinc-900">
                  {ws.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleNewProject()}
          title={collapsed ? 'New Project' : undefined}
          aria-label="New project"
          className={`w-full h-9 inline-flex items-center justify-center rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap ${
            collapsed ? 'px-0' : 'gap-2 px-3'
          }`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          {!collapsed && <span>New Project</span>}
        </button>

        {onOpenSearch && (
          <button
            type="button"
            onClick={() => {
              onCloseDrawer?.();
              onOpenSearch();
            }}
            title={collapsed ? 'Search (⌘K)' : undefined}
            aria-label="Search workspace"
            className={`w-full h-8 inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors ${
              collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Search className="w-3.5 h-3.5 shrink-0" />
              {!collapsed && <span>Search</span>}
            </span>
            {!collapsed && (
              <kbd className="font-mono text-[10px] text-zinc-400">⌘K</kbd>
            )}
          </button>
        )}
      </div>

      {/* Scrollable organized navigation sections */}
      <nav aria-label="Primary navigation" className="flex-1 min-h-0 overflow-y-auto px-3 pb-3 space-y-4">
        {renderSection('Workspace', WORKSPACE_NAV)}
        {renderSection('Build', BUILD_NAV)}
        {renderSection('Development', DEV_NAV)}
        {!collapsed && user && recentProjects.length > 0 && (
          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Recent Projects
            </p>
            {recentProjects.map((proj) => {
              const isActive = route.path === '/workspace' && route.projectId === proj.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => {
                    onCloseDrawer?.();
                    navigate('/workspace', { projectId: proj.id });
                  }}
                  className={`w-full h-7 px-2.5 rounded-lg text-xs inline-flex items-center gap-2 text-left transition-colors ${
                    isActive
                      ? 'bg-zinc-200/80 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa] font-medium'
                      : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                  }`}
                >
                  <Eye className="w-3 h-3 shrink-0 text-zinc-400" />
                  <span className="truncate">{proj.name}</span>
                </button>
              );
            })}
          </div>
        )}
        {renderSection('Account', ACCOUNT_NAV)}
      </nav>

      {/* Bottom Profile & Theme */}
      <div className="p-3 border-t border-zinc-200 dark:border-zinc-800/80 space-y-1.5 shrink-0">
        {isPlatformOwner && (
          <button
            type="button"
            title={collapsed ? 'Owner Console' : undefined}
            onClick={() => {
              onCloseDrawer?.();
              navigate('/owner');
            }}
            className={`w-full h-8 inline-flex items-center rounded-lg text-xs font-medium text-[#09090b] dark:text-[#fafafa] bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors ${
              collapsed ? 'justify-center px-0' : 'gap-2 px-2.5'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span className="truncate">Owner Console</span>}
          </button>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          title={collapsed ? `Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} mode` : undefined}
          aria-label={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} mode`}
          className={`w-full h-8 inline-flex items-center rounded-lg text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors ${
            collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
          }`}
        >
          {collapsed ? (
            preferences.theme === 'dark' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4" />
            )
          ) : (
            <>
              <span>Appearance</span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                {preferences.theme === 'dark' ? (
                  <Moon className="w-3.5 h-3.5" />
                ) : (
                  <Sun className="w-3.5 h-3.5" />
                )}
                {preferences.theme === 'dark' ? 'Dark' : 'Light'}
              </span>
            </>
          )}
        </button>

        {user ? (
          <div
            className={`pt-1 flex items-center ${
              collapsed ? 'justify-center' : 'justify-between gap-2 px-1'
            }`}
          >
            <button
              type="button"
              title={collapsed ? `${displayName} (${user.email ?? ''})` : undefined}
              onClick={() => {
                onCloseDrawer?.();
                navigate('/account');
              }}
              className={`min-w-0 text-left flex items-center gap-2.5 ${collapsed ? '' : 'flex-1'}`}
            >
              <UserAvatar photoUrl={user.photoURL} name={displayName} email={user.email} size={30} />
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium truncate text-[#09090b] dark:text-[#fafafa]">
                    {displayName}
                  </p>
                  <p className="text-[11px] truncate text-zinc-500">{user.email}</p>
                </div>
              )}
            </button>
            {!collapsed && (
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                title="Sign out"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : collapsed ? (
          <button
            type="button"
            onClick={() => navigate('/login')}
            title="Sign in"
            aria-label="Sign in"
            className="w-full h-9 rounded-lg border border-zinc-300 dark:border-zinc-700 inline-flex items-center justify-center text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <LogOut className="w-3.5 h-3.5 rotate-180" />
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="h-9 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => navigate('/signup')}
              className="h-9 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Sign up
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Full-height slide-in left sidebar drawer reusable in both AppShell and WorkspacePage.
 */
export function StudioNavDrawer({
  open,
  onClose,
  onOpenSearch,
}: {
  open: boolean;
  onClose: () => void;
  onOpenSearch?: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <button
        type="button"
        aria-label="Close navigation overlay"
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px] aigo-fade-in"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Navigation sidebar"
        className="relative z-10 w-[280px] max-w-[84vw] h-full bg-white dark:bg-[#0d0d10] border-r border-zinc-200 dark:border-zinc-800 shadow-2xl aigo-drawer-in"
      >
        <SidebarNavBody
          showCloseButton
          onCloseDrawer={onClose}
          onOpenSearch={onOpenSearch}
        />
      </aside>
    </div>
  );
}

export function AppShell({
  title,
  subtitle,
  actions,
  footer,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { navigate, user, displayName } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(readInitialCollapsed);
  const [statusBanner, setStatusBanner] = useState<{
    severity: 'info' | 'warning' | 'critical';
    message: string;
  } | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const recentTasks = useMemo(
    () => (notifOpen ? listAiTasks().slice(0, 6) : []),
    [notifOpen]
  );

  // Cmd/Ctrl+K global search shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const closeOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, [notifOpen]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSED_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage error
      }
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    void fetch('/api/platform/status')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          body: {
            maintenanceMode?: boolean;
            maintenanceMessage?: string;
            announcement?: { severity?: 'info' | 'warning' | 'critical'; message?: string } | null;
          } | null
        ) => {
          if (!active || !body) return;
          if (body.maintenanceMode && body.maintenanceMessage) {
            setStatusBanner({ severity: 'warning', message: body.maintenanceMessage });
          } else if (body.announcement?.message) {
            setStatusBanner({
              severity: body.announcement.severity ?? 'info',
              message: body.announcement.message,
            });
          } else {
            setStatusBanner(null);
          }
        }
      )
      .catch(() => {
        // ignore transient errors
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#09090b] text-[#09090b] dark:text-[#fafafa] flex">
      {/* Desktop persistent collapsible left sidebar */}
      <aside
        data-desktop-sidebar
        className={`hidden lg:flex lg:flex-col shrink-0 border-r border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0d0d10] sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        <SidebarNavBody
          collapsed={collapsed}
          onToggleCollapse={toggleCollapsed}
          onOpenSearch={() => setSearchOpen(true)}
        />
      </aside>

      {/* Mobile full-height slide-in left drawer */}
      <div className="lg:hidden">
        <StudioNavDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onOpenSearch={() => setSearchOpen(true)}
        />
      </div>

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-3 sm:px-6 border-b border-zinc-200 dark:border-zinc-800/80 bg-white/90 dark:bg-[#09090b]/90 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-10 w-10 rounded-lg inline-flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              aria-label="AigoBuild home"
              className="lg:hidden inline-flex items-center shrink-0"
            >
              <BrandMark size={18} />
            </button>
            <h1 className="font-display text-base font-semibold tracking-tight truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {actions}
            {user && (
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Notifications"
                  className="h-9 w-9 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                >
                  <Bell className="w-4 h-4" />
                </button>
                {notifOpen && (
                  <div className="absolute right-0 top-11 z-40 w-80 max-w-[85vw] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Recent Activity</span>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/tasks');
                        }}
                        className="text-[11px] text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] underline underline-offset-4"
                      >
                        View all tasks
                      </button>
                    </div>
                    {recentTasks.length === 0 ? (
                      <p className="py-6 text-center text-xs text-zinc-500">
                        No recorded AI tasks or alerts yet.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-64 overflow-y-auto">
                        {recentTasks.map((t) => (
                          <div
                            key={t.id}
                            className="p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-medium truncate">{t.title}</span>
                              <span className="capitalize text-zinc-500 shrink-0">{t.status}</span>
                            </div>
                            <p className="text-[10px] text-zinc-500 truncate">{t.projectName}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            {user && (
              <button
                type="button"
                onClick={() => navigate('/account')}
                aria-label="Account profile"
                className="lg:hidden shrink-0"
              >
                <UserAvatar photoUrl={user.photoURL} name={displayName} email={user.email} size={30} />
              </button>
            )}
          </div>
        </header>

        {statusBanner && !bannerDismissed && (
          <div
            role="status"
            className="px-4 sm:px-6 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#121215] text-xs flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 shrink-0">
                {statusBanner.severity}
              </span>
              <span className="text-zinc-800 dark:text-zinc-200 truncate">{statusBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss status notice"
              className="p-1 rounded text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 min-w-0 flex flex-col">
          {subtitle ? (
            <div className="max-w-6xl mx-auto w-full px-4 sm:px-8 py-8 space-y-6 flex-1">
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-3xl leading-relaxed">
                {subtitle}
              </p>
              {children}
            </div>
          ) : (
            <div className="flex-1 min-w-0">{children}</div>
          )}
          {footer}
        </main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
