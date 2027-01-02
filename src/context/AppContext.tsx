import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { checkSupabaseConnection, supabase } from '../lib/supabase';
import { apiRequest } from '../services/apiClient';
import { clearGoogleWorkspaceSession } from '../services/googleWorkspace';
import { getProfileAvatarUrl } from '../utils/profileAvatar';
import {
  createProject as createProjectStore,
  DEFAULT_PREFS,
  deleteProject as deleteProjectStore,
  duplicateProjectRecord,
  listProjects,
  loadLocalPreferences,
  saveLocalPreferences,
  updateProjectMeta,
} from '../services/storage';
import type {
  AiMode,
  Project,
  ProjectFile,
  ProjectType,
  PromptAttachment,
  RoutePath,
  TemplateItem,
  UserPreferences,
  WorkspaceInvitation,
  WorkspaceSummary,
} from '../types';

export interface RouteState {
  path: RoutePath;
  projectId: string | null;
  pendingPrompt: string | null;
  pendingMode: AiMode | null;
  pendingAttachments: PromptAttachment[];
  connectorProviderId?: string | null;
}

interface AppUser extends SupabaseUser {
  uid: string;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  providerData: Array<{ providerId: string; email: string | null }>;
}

interface AppContextValue {
  user: AppUser | null;
  authReady: boolean;
  isPlatformOwner: boolean;
  displayName: string;
  preferences: UserPreferences;
  projects: Project[];
  projectsLoading: boolean;
  projectsError: string | null;
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string | null;
  activeWorkspace: WorkspaceSummary | null;
  pendingInvites: WorkspaceInvitation[];
  setActiveWorkspaceId: (id: string) => void;
  refreshWorkspaces: () => Promise<void>;
  route: RouteState;
  navigate: (
    path: RoutePath,
    opts?: {
      projectId?: string | null;
      pendingPrompt?: string | null;
      pendingMode?: AiMode | null;
      pendingAttachments?: PromptAttachment[];
      connectorProviderId?: string | null;
    }
  ) => void;
  clearPendingPrompt: () => void;
  refreshProjects: () => Promise<void>;
  createNewProject: (input: {
    name: string;
    description?: string;
    templateId?: string;
    iconUrl?: string;
    projectType?: ProjectType;
    mode?: AiMode;
    files?: Array<{ path: string; content: string }>;
  }) => Promise<{ project: Project; files: ProjectFile[] }>;
  createFromTemplate: (template: TemplateItem) => Promise<Project>;
  renameProject: (projectId: string, name: string) => Promise<void>;
  duplicateProject: (projectId: string) => Promise<Project | null>;
  togglePinProject: (projectId: string) => Promise<void>;
  toggleArchiveProject: (projectId: string) => Promise<void>;
  updateProjectScreenshot: (projectId: string, screenshotUrl: string) => Promise<void>;
  updateProjectIdentity: (projectId: string, patch: { iconUrl?: string; projectType?: ProjectType }) => Promise<void>;
  removeProject: (projectId: string) => Promise<void>;
  patchProjectLocal: (projectId: string, patch: Partial<Project>) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  updateAccountName: (newName: string) => Promise<void>;
  updateAccountAvatar: (file: File) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (displayName: string, email: string, password: string) => Promise<{ confirmationRequired: boolean }>;
  resendSignupEmail: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const VALID_PATHS = new Set<RoutePath>([
  '/',
  '/login',
  '/signup',
  '/dashboard',
  '/projects',
  '/templates',
  '/database',
  '/integrations',
  '/deployments',
  '/analytics',
  '/team',
  '/pricing',
  '/billing',
  '/docs',
  '/workspace',
  '/editor',
  '/conversations',
  '/design-systems',
  '/tasks',
  '/checkpoints',
  '/testing',
  '/security',
  '/doctor',
  '/importer',
  '/mobile',
  '/automations',
  '/api-builder',
  '/performance',
  '/settings',
  '/account',
  '/owner',
]);

function parseBrowserRoute(): RouteState {
  const pathname = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const projectId = params.get('project');

  if (pathname.startsWith('/workspace')) {
    return { path: '/workspace', projectId, pendingPrompt: null, pendingMode: null, pendingAttachments: [] };
  }
  if (pathname.startsWith('/editor')) {
    return { path: '/editor', projectId, pendingPrompt: null, pendingMode: null, pendingAttachments: [] };
  }
  if (pathname.startsWith('/owner')) {
    return { path: '/owner', projectId: null, pendingPrompt: null, pendingMode: null, pendingAttachments: [] };
  }
  if (VALID_PATHS.has(pathname as RoutePath)) {
    return { path: pathname as RoutePath, projectId, pendingPrompt: null, pendingMode: null, pendingAttachments: [], connectorProviderId: pathname === '/integrations' ? params.get('provider') : null };
  }
  return { path: '/', projectId: null, pendingPrompt: null, pendingMode: null, pendingAttachments: [] };
}

const AppContext = createContext<AppContextValue | null>(null);

function toAppUser(user: SupabaseUser | null): AppUser | null {
  if (!user) return null;
  const metadata = user.user_metadata ?? {};
  const displayName = [metadata.display_name, metadata.full_name, metadata.name]
    .find((value) => typeof value === 'string' && value.trim())?.trim() || null;
  const photoURL = getProfileAvatarUrl(null, metadata, user.identities ?? []);
  const providerData = (user.identities ?? []).map((identity) => ({
    providerId: identity.provider,
    email: user.email ?? null,
  }));
  return {
    ...user, uid: user.id, displayName, photoURL,
    emailVerified: Boolean(user.email_confirmed_at), providerData,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isPlatformOwner, setIsPlatformOwner] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadLocalPreferences());
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(() => {
    try {
      return localStorage.getItem('aigobuild_active_workspace');
    } catch {
      return null;
    }
  });
  const [pendingInvites, setPendingInvites] = useState<WorkspaceInvitation[]>([]);
  const [route, setRoute] = useState<RouteState>(() => parseBrowserRoute());

  const setActiveWorkspaceId = useCallback((id: string) => {
    setActiveWorkspaceIdState(id);
    try {
      localStorage.setItem('aigobuild_active_workspace', id);
    } catch {
      // Ignore storage error
    }
  }, []);

  const refreshWorkspaces = useCallback(async () => {
    if (!user) {
      setWorkspaces([]);
      setPendingInvites([]);
      return;
    }
    try {
      const data = await apiRequest<{
        workspaces: WorkspaceSummary[];
        pendingInvitesForMe: WorkspaceInvitation[];
      }>('/api/workspaces');
      setWorkspaces(data.workspaces);
      setPendingInvites(data.pendingInvitesForMe ?? []);
      setActiveWorkspaceIdState((prev) => {
        if (prev && data.workspaces.some((w) => w.id === prev)) return prev;
        const first = data.workspaces[0]?.id ?? null;
        if (first) {
          try {
            localStorage.setItem('aigobuild_active_workspace', first);
          } catch {
            // Ignore
          }
        }
        return first;
      });
    } catch {
      // Keep current list on transient failure
    }
  }, [user]);

  useEffect(() => {
    if (!authReady) return;
    if (user) {
      void refreshWorkspaces();
      // Check owner status strictly on the server only when signed in
      const emailLower = (user.email ?? '').trim().toLowerCase();
      if (
        emailLower === 'dannyyoungofficial1@gmail.com' ||
        emailLower === 'dannyyoungofficail2@gmail.com'
      ) {
        void apiRequest<{ authorized: boolean }>('/api/owner/session')
          .then((res) => setIsPlatformOwner(Boolean(res.authorized)))
          .catch(() => setIsPlatformOwner(false));
      } else {
        setIsPlatformOwner(false);
      }
    } else {
      setWorkspaces([]);
      setPendingInvites([]);
      setIsPlatformOwner(false);
    }
  }, [authReady, user, refreshWorkspaces]);

  // Sync Tailwind v4 dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveLocalPreferences(preferences);
  }, [preferences]);

  // Listen to browser back/forward
  useEffect(() => {
    const onPopState = () => {
      setRoute(parseBrowserRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Supabase is the single application authentication provider.
  useEffect(() => {
    void checkSupabaseConnection().then((result) => {
      if (result.status !== 'connected' && result.status !== 'not_configured') {
        console.warn('Supabase connection check failed:', result.message);
      }
    });
    if (!supabase) {
      setAuthReady(true);
      return;
    }
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = toAppUser(session?.user ?? null);
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) setProfileName(nextUser.displayName || nextUser.email?.split('@')[0] || 'Builder');
      else {
        clearGoogleWorkspaceSession();
        setProfileName('');
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || !supabase) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase.from('profiles').upsert({
        id: user.id,
        email: user.email ?? '',
        display_name: user.displayName || user.email?.split('@')[0] || 'Builder',
      }, { onConflict: 'id' })
      .select('display_name, theme, default_mode, default_reasoning, auto_preview, avatar_url').single();
      if (cancelled) return;
      if (error) {
        console.warn('Could not load Supabase profile:', error.message);
        return;
      }
      setProfileName(data.display_name || 'Builder');
      setUser((current) => current?.id === user.id
        ? { ...current, photoURL: getProfileAvatarUrl(data.avatar_url, current.user_metadata ?? {}, current.identities ?? []) }
        : current);
      setPreferences({
        theme: data.theme === 'light' ? 'light' : 'dark',
        defaultMode: data.default_mode === 'build' ? 'build' : 'plan',
        defaultReasoning: data.default_reasoning === 'low' || data.default_reasoning === 'high' ? data.default_reasoning : 'medium',
        autoPreview: Boolean(data.auto_preview),
      });
    })();
    return () => { cancelled = true; };
  }, [user]);

  const refreshProjects = useCallback(async () => {
    if (!authReady) return;
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const list = await listProjects(user?.uid ?? null);
      setProjects(list);
    } catch (err) {
      setProjectsError(err instanceof Error ? err.message : 'Could not load projects.');
    } finally {
      setProjectsLoading(false);
    }
  }, [authReady, user?.uid]);

  useEffect(() => {
    void refreshProjects();
  }, [refreshProjects]);

  const navigate = useCallback(
    (
      path: RoutePath,
      opts?: {
        projectId?: string | null;
        pendingPrompt?: string | null;
        pendingMode?: AiMode | null;
        pendingAttachments?: PromptAttachment[];
        connectorProviderId?: string | null;
      }
    ) => {
      const projectId = opts?.projectId ?? null;
      const params = new URLSearchParams();
      if (projectId) params.set('project', projectId);
      if (path === '/integrations' && opts?.connectorProviderId) {
        params.set('provider', opts.connectorProviderId);
      }
      const query = params.toString();
      const url = query ? path + '?' + query : path;
      if (window.location.pathname + window.location.search !== url) {
        window.history.pushState({}, '', url);
      }
      setRoute({
        path,
        projectId,
        pendingPrompt: opts?.pendingPrompt ?? null,
        pendingMode: opts?.pendingMode ?? null,
        pendingAttachments: opts?.pendingAttachments ?? [],
        connectorProviderId: path === '/integrations' ? opts?.connectorProviderId ?? null : null,
      });
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  const clearPendingPrompt = useCallback(() => {
    setRoute((prev) => ({ ...prev, pendingPrompt: null, pendingMode: null, pendingAttachments: [] }));
  }, []);

  const createNewProject = useCallback(
    async (input: {
      name: string;
      description?: string;
      templateId?: string;
      iconUrl?: string;
      projectType?: ProjectType;
      mode?: AiMode;
      files?: Array<{ path: string; content: string }>;
    }) => {
      const created = await createProjectStore(user?.uid ?? null, input);
      setProjects((prev) => [created.project, ...prev]);
      return created;
    },
    [user?.uid]
  );

  const createFromTemplate = useCallback(
    async (template: TemplateItem) => {
      const { project } = await createProjectStore(user?.uid ?? null, {
        name: template.name,
        description: template.description,
        templateId: template.id,
        mode: 'build',
        files: template.files,
      });
      setProjects((prev) => [project, ...prev]);
      return project;
    },
    [user?.uid]
  );

  const renameProject = useCallback(
    async (projectId: string, name: string) => {
      await updateProjectMeta(user?.uid ?? null, projectId, { name });
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, name, updatedAt: Date.now() } : p))
      );
    },
    [user?.uid]
  );

  const duplicateProject = useCallback(
    async (projectId: string) => {
      const source = projects.find((p) => p.id === projectId);
      if (!source) return null;
      const copy = await duplicateProjectRecord(user?.uid ?? null, source);
      setProjects((prev) => [copy, ...prev]);
      return copy;
    },
    [projects, user?.uid]
  );

  const togglePinProject = useCallback(
    async (projectId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const next = !target.pinned;
      await updateProjectMeta(user?.uid ?? null, projectId, { pinned: next });
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, pinned: next, updatedAt: Date.now() } : p))
      );
    },
    [projects, user?.uid]
  );

  const toggleArchiveProject = useCallback(
    async (projectId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      const next = !target.archived;
      await updateProjectMeta(user?.uid ?? null, projectId, {
        archived: next,
        pinned: next ? false : target.pinned,
      });
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? { ...p, archived: next, pinned: next ? false : p.pinned, updatedAt: Date.now() }
            : p
        )
      );
    },
    [projects, user?.uid]
  );

  const updateProjectScreenshot = useCallback(
    async (projectId: string, screenshotUrl: string) => {
      const safe = screenshotUrl.slice(0, 280000);
      await updateProjectMeta(user?.uid ?? null, projectId, { latestScreenshotUrl: safe });
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId ? { ...p, latestScreenshotUrl: safe, updatedAt: Date.now() } : p
        )
      );
    },
    [user?.uid]
  );

  const updateProjectIdentity = useCallback(
    async (projectId: string, patch: { iconUrl?: string; projectType?: ProjectType }) => {
      await updateProjectMeta(user?.uid ?? null, projectId, patch);
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, ...patch, updatedAt: Date.now() } : p))
      );
    },
    [user?.uid]
  );

  const removeProject = useCallback(
    async (projectId: string) => {
      await deleteProjectStore(user?.uid ?? null, projectId);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
    },
    [user?.uid]
  );

  const patchProjectLocal = useCallback((projectId: string, patch: Partial<Project>) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, ...patch, updatedAt: Date.now() } : p))
    );
  }, []);

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      const next = { ...DEFAULT_PREFS, ...preferences, ...patch };
      setPreferences(next);
      saveLocalPreferences(next);
      if (user && supabase) {
        const profilePatch: Record<string, unknown> = {};
        if ('theme' in patch) profilePatch.theme = patch.theme;
        if ('defaultMode' in patch) profilePatch.default_mode = patch.defaultMode;
        if ('defaultReasoning' in patch) profilePatch.default_reasoning = patch.defaultReasoning;
        if ('autoPreview' in patch) profilePatch.auto_preview = patch.autoPreview;
        if (Object.keys(profilePatch).length) {
          const { error } = await supabase.from('profiles').update(profilePatch).eq('id', user.id);
          if (error) throw error;
        }
      }
    },
    [preferences, user]
  );

  const updateAccountName = useCallback(
    async (newName: string) => {
      const clean = newName.trim().slice(0, 80);
      if (!user || !clean) return;
      if (!supabase) throw new Error('Account services are temporarily unavailable. Please try again shortly.');
      const { error } = await supabase.auth.updateUser({ data: { display_name: clean } });
      if (error) throw error;
      const { error: profileError } = await supabase.from('profiles')
        .update({ display_name: clean }).eq('id', user.id);
      if (profileError) throw profileError;
      setProfileName(clean);
    },
    [user]
  );

  const updateAccountAvatar = useCallback(async (file: File) => {
    if (!user) throw new Error('Sign in to update your profile photo.');
    if (!supabase) throw new Error('Supabase is not configured.');
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
    if (!allowedTypes.has(file.type)) {
      throw new Error('Choose a JPG, PNG, WEBP or AVIF image.');
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      throw new Error('Your profile photo must be 5 MB or smaller.');
    }

    const path = `${user.id}/avatar`;
    const { error: uploadError } = await supabase.storage.from('avatars').upload(path, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: true,
    });
    if (uploadError) throw new Error(uploadError.message);

    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    const avatarUrl = `${data.publicUrl}?v=${Date.now()}`;
    const { error: profileError } = await supabase
      .from('profiles')
      .update({ avatar_url: data.publicUrl })
      .eq('id', user.id);
    if (profileError) throw new Error(profileError.message);

    setUser((current) => current?.id === user.id
      ? { ...current, photoURL: avatarUrl }
      : current);
  }, [user]);

  const loginWithGoogle = useCallback(async () => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/dashboard', queryParams: { prompt: 'select_account' } },
    });
    if (error) throw error;
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  }, []);

  const signUpWithEmail = useCallback(async (name: string, email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const cleanName = name.trim().slice(0, 80);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { data: { display_name: cleanName }, emailRedirectTo: window.location.origin + '/login' },
    });
    if (error) throw error;
    setProfileName(cleanName);
    return { confirmationRequired: !data.session };
  }, []);

  const resendSignupEmail = useCallback(async (email: string) => {
    if (!supabase) throw new Error('Account services are temporarily unavailable. Please try again shortly.');
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin + '/login' },
    });
    if (error) throw error;
  }, []);

  const logout = useCallback(async () => {
    clearGoogleWorkspaceSession();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setRoute({ path: '/', projectId: null, pendingPrompt: null, pendingMode: null, pendingAttachments: [] });
    window.history.pushState({}, '', '/');
  }, []);

  const displayName = useMemo(() => {
    if (profileName) return profileName;
    if (user?.displayName) return user.displayName;
    if (user?.email) return user.email.split('@')[0];
    return 'Guest Builder';
  }, [profileName, user]);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      authReady,
      isPlatformOwner,
      displayName,
      preferences,
      projects,
      projectsLoading,
      projectsError,
      workspaces,
      activeWorkspaceId: activeWorkspace?.id ?? null,
      activeWorkspace,
      pendingInvites,
      setActiveWorkspaceId,
      refreshWorkspaces,
      route,
      navigate,
      clearPendingPrompt,
      refreshProjects,
      createNewProject,
      createFromTemplate,
      renameProject,
      duplicateProject,
      togglePinProject,
      toggleArchiveProject,
      updateProjectScreenshot,
      updateProjectIdentity,
      removeProject,
      patchProjectLocal,
      updatePreferences,
      updateAccountName,
      updateAccountAvatar,
      loginWithGoogle,
      loginWithEmail,
      signUpWithEmail,
      resendSignupEmail,
      logout,
    }),
    [
      user,
      authReady,
      isPlatformOwner,
      displayName,
      preferences,
      projects,
      projectsLoading,
      projectsError,
      workspaces,
      activeWorkspace,
      pendingInvites,
      setActiveWorkspaceId,
      refreshWorkspaces,
      route,
      navigate,
      clearPendingPrompt,
      refreshProjects,
      createNewProject,
      createFromTemplate,
      renameProject,
      duplicateProject,
      togglePinProject,
      toggleArchiveProject,
      updateProjectScreenshot,
      updateProjectIdentity,
      removeProject,
      patchProjectLocal,
      updatePreferences,
      updateAccountName,
      updateAccountAvatar,
      loginWithGoogle,
      loginWithEmail,
      signUpWithEmail,
      resendSignupEmail,
      logout,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
