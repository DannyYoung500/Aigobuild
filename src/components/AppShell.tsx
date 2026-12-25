import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  BookOpen,
  CreditCard,
  Database,
  FolderKanban,
  Home,
  LayoutTemplate,
  LogOut,
  Menu,
  Moon,
  Plug,
  Plus,
  Rocket,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { RoutePath } from '../types';
import { BrandMark } from './BrandMark';
import { UserAvatar } from './UserAvatar';

interface NavItem {
  label: string;
  path: RoutePath;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Home', path: '/dashboard', icon: Home },
  { label: 'Projects', path: '/projects', icon: FolderKanban },
  { label: 'Templates', path: '/templates', icon: LayoutTemplate },
  { label: 'Integrations', path: '/integrations', icon: Plug },
  { label: 'Database Manager', path: '/database', icon: Database },
  { label: 'Deployment Center', path: '/deployments', icon: Rocket },
  { label: 'Usage Analytics', path: '/analytics', icon: BarChart3 },
  { label: 'Workspace & Team', path: '/team', icon: Users },
  { label: 'Documentation', path: '/docs', icon: BookOpen },
  { label: 'Billing', path: '/billing', icon: CreditCard },
  { label: 'Settings', path: '/settings', icon: Settings },
];

const MOBILE_DOCK_ITEMS: Array<{ label: string; path: RoutePath; icon: typeof Home }> = [
  { label: 'Home', path: '/dashboard', icon: Home },
  { label: 'Projects', path: '/projects', icon: FolderKanban },
  { label: 'Integrations', path: '/integrations', icon: Plug },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const {
    route,
    navigate,
    user,
    displayName,
    workspaces,
    activeWorkspaceId,
    setActiveWorkspaceId,
    preferences,
    updatePreferences,
    createNewProject,
    logout,
  } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleNewProject = async () => {
    const { project } = await createNewProject({
      name: 'Untitled Project',
      description: 'Created from AigoBuild studio.',
      mode: preferences.defaultMode,
    });
    setDrawerOpen(false);
    navigate('/workspace', { projectId: project.id });
  };

  const toggleTheme = () => {
    void updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' });
  };

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/80">
        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            navigate('/');
          }}
          className="inline-flex items-center gap-2.5 font-display text-[15px] font-semibold tracking-tight whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity"
        >
          <BrandMark size={19} />
          <span>AigoBuild</span>
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 space-y-2.5">
        {user && workspaces.length > 0 && (
          <div>
            <label htmlFor="sidebar-workspace-switch" className="sr-only">
              Active workspace
            </label>
            <select
              id="sidebar-workspace-switch"
              value={activeWorkspaceId ?? ''}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
              className="w-full h-9 px-3 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#141417] text-xs font-medium text-[#09090b] dark:text-[#fafafa]"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id} className="bg-white dark:bg-zinc-900">
                  {ws.name} ({ws.role})
                </option>
              ))}
            </select>
          </div>
        )}
        <button
          type="button"
          onClick={() => void handleNewProject()}
          className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New project
        </button>
      </div>

      <nav aria-label="Studio navigation" className="px-3 flex-1 space-y-0.5 overflow-y-auto pb-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route.path === item.path;
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                navigate(item.path, item.path === '/workspace' ? { projectId: route.projectId } : undefined);
              }}
              aria-current={active ? 'page' : undefined}
              className={`w-full h-9 px-3 inline-flex items-center gap-2.5 rounded-xl text-[13px] transition-colors whitespace-nowrap ${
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
      </nav>

      <div className="p-3 border-t border-zinc-200 dark:border-zinc-800/80 space-y-2">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} mode`}
          className="w-full h-9 px-3 inline-flex items-center justify-between rounded-xl text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
        >
          <span>Appearance</span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            {preferences.theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            {preferences.theme === 'dark' ? 'Obsidian' : 'Light'}
          </span>
        </button>

        {user ? (
          <div className="px-1.5 pt-1.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                navigate('/account');
              }}
              className="min-w-0 text-left flex-1 flex items-center gap-2.5"
            >
              <UserAvatar photoUrl={user.photoURL} name={displayName} email={user.email} size={32} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium truncate text-[#09090b] dark:text-[#fafafa]">
                  {displayName}
                </p>
                <p className="text-[11px] truncate text-zinc-500">{user.email}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sign out"
              className="p-2 rounded-lg text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="h-9 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => navigate('/signup')}
              className="h-9 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Sign up
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#09090b] text-[#09090b] dark:text-[#fafafa] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 border-r border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0d0d10] sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close overlay"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
          />
          <aside className="relative w-72 max-w-[84vw] h-full bg-white dark:bg-[#0d0d10] border-r border-zinc-200 dark:border-zinc-800 z-10">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 sm:px-6 border-b border-zinc-200 dark:border-zinc-800/80 bg-white/85 dark:bg-[#09090b]/85 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="AigoBuild home"
              className="lg:hidden inline-flex items-center shrink-0 mr-0.5"
            >
              <BrandMark size={18} />
            </button>
            <h1 className="font-display text-base font-semibold tracking-tight truncate">{title}</h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {actions}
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

        <main className="flex-1 min-w-0 pb-[calc(8.5rem+env(safe-area-inset-bottom))] lg:pb-0">
          {subtitle ? (
            <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-3xl leading-relaxed">
                {subtitle}
              </p>
              {children}
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Floating translucent monochrome mobile bottom dock */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-0 z-40 flex justify-center px-4 pointer-events-none"
      >
        <div className="pointer-events-auto inline-flex items-center gap-1 p-1.5 rounded-full border border-zinc-300/80 dark:border-white/[0.12] bg-white/90 dark:bg-[#141417]/88 backdrop-blur-xl shadow-[0_14px_40px_-12px_rgba(0,0,0,0.45)]">
          {MOBILE_DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route.path === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`h-10 px-4 rounded-full inline-flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-[#09090b] dark:bg-white/[0.14] text-[#fafafa]'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="h-10 px-4 rounded-full inline-flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
          >
            <Menu className="w-[18px] h-[18px]" />
          </button>
        </div>
      </nav>
    </div>
  );
}
