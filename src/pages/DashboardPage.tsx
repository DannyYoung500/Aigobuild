import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  ChevronsUpDown,
  Clapperboard,
  Coins,
  Copy,
  Crosshair,
  ExternalLink,
  Eye,
  Home,
  LayoutGrid,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Settings2,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { CustomerBillingResponse } from '../billingTypes';
import { AppShell } from '../components/AppShell';
import { BrandMark } from '../components/BrandMark';
import { DashboardHomeComposer } from '../components/DashboardHomeComposer';
import { OwnerTemplatesView } from '../components/owner/OwnerTemplatesView';
import { ProviderLogo } from '../components/ProviderLogo';
import { TemplatePreviewModal } from '../components/TemplatePreviewModal';
import { TemplateVisual } from '../components/TemplateVisual';
import { UserAvatar } from '../components/UserAvatar';
import { useApp } from '../context/AppContext';
import { fetchAiProviders, type AiProviderStatus } from '../services/aiClient';
import { apiRequest } from '../services/apiClient';
import { listPublishedTemplates } from '../services/templatesService';
import type {
  AiMode,
  Project,
  PromptAttachment,
  PublicConnector,
  RoutePath,
  TemplateItem,
} from '../types';
import { deriveProjectName } from '../utils/heroPrompts';
import { formatRelativeDate, isValidProjectIconUrl } from '../utils/projectIdentity';

interface EcosystemItem {
  id: string;
  label: string;
  route: RoutePath;
  providerKey?: string;
}

const STUDIO_ECOSYSTEM: { group: string; items: EcosystemItem[] }[] = [
  {
    group: 'AI',
    items: [
      { id: 'gemini', label: 'Gemini', route: '/workspace' },
      { id: 'openai', label: 'OpenAI', route: '/workspace' },
      { id: 'anthropic', label: 'Claude', route: '/workspace' },
    ],
  },
  {
    group: 'Data',
    items: [
      { id: 'supabase', label: 'Supabase', route: '/database', providerKey: 'supabase' },
      { id: 'postgresql', label: 'PostgreSQL', route: '/database', providerKey: 'postgres' },
      { id: 'firebase', label: 'Firebase', route: '/integrations', providerKey: 'firebase' },
    ],
  },
  {
    group: 'Ship',
    items: [
      { id: 'vercel', label: 'Vercel', route: '/deployments', providerKey: 'vercel' },
      { id: 'github', label: 'GitHub', route: '/deployments', providerKey: 'github' },
      { id: 'netlify', label: 'Netlify', route: '/integrations', providerKey: 'netlify' },
    ],
  },
  {
    group: 'Extend',
    items: [
      { id: 'figma', label: 'Figma', route: '/integrations', providerKey: 'figma' },
      { id: 'stripe', label: 'Stripe', route: '/billing', providerKey: 'stripe' },
      { id: 'paystack', label: 'Paystack', route: '/billing', providerKey: 'paystack' },
    ],
  },
];

const BUILT_WITH_STACK = [
  { id: 'react', label: 'React' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'tailwind', label: 'Tailwind CSS' },
  { id: 'vite', label: 'Vite' },
];

type HomeTab = 'my-apps' | 'gallery';

function getMonogram(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'AB';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function AppCardThumbnail({ project }: { project: Project }) {
  const [shotFailed, setShotFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);

  const safeShot =
    !shotFailed &&
    project.latestScreenshotUrl &&
    /^(https?:\/\/|data:image\/(?:png|jpeg|webp);base64,)/i.test(project.latestScreenshotUrl)
      ? project.latestScreenshotUrl
      : null;

  if (safeShot) {
    return (
      <img
        src={safeShot}
        alt={`${project.name} screenshot`}
        referrerPolicy="no-referrer"
        onError={() => setShotFailed(true)}
        className="w-full h-full object-cover object-top"
      />
    );
  }

  const safeIcon =
    !iconFailed && isValidProjectIconUrl(project.iconUrl) ? project.iconUrl! : null;
  if (safeIcon) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-zinc-100 dark:bg-[#141417]">
        <img
          src={safeIcon}
          alt={`${project.name} icon`}
          onError={() => setIconFailed(true)}
          className="w-12 h-12 rounded-xl object-cover border border-zinc-200 dark:border-zinc-800"
        />
      </div>
    );
  }

  return (
    <div className="w-full h-full flex items-center justify-center bg-zinc-100 dark:bg-[#141417]">
      <span className="font-display text-xl font-semibold tracking-tight text-zinc-700 dark:text-zinc-300 select-none">
        {getMonogram(project.name)}
      </span>
    </div>
  );
}

function TargetBadgeIcon({ project }: { project: Project | null }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [project?.id, project?.iconUrl]);

  if (!project) {
    return (
      <span className="w-5 h-5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#0d0d10] inline-flex items-center justify-center shrink-0 text-[#09090b] dark:text-[#fafafa]">
        <BrandMark size={12} />
      </span>
    );
  }

  const safeIcon = !failed && isValidProjectIconUrl(project.iconUrl) ? project.iconUrl! : null;
  if (safeIcon) {
    return (
      <img
        src={safeIcon}
        alt=""
        onError={() => setFailed(true)}
        className="w-5 h-5 rounded-md object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
      />
    );
  }

  return (
    <span className="w-5 h-5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 inline-flex items-center justify-center shrink-0 text-[9px] font-semibold tracking-tight text-zinc-700 dark:text-zinc-200 select-none">
      {getMonogram(project.name)}
    </span>
  );
}

export function DashboardPage() {
  const {
    user,
    activeWorkspaceId,
    preferences,
    projects,
    projectsLoading,
    isPlatformOwner,
    navigate,
    createNewProject,
    createFromTemplate,
    renameProject,
    duplicateProject,
    removeProject,
  } = useApp();

  const [activeTab, setActiveTab] = useState<HomeTab>('my-apps');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [targetProjectId, setTargetProjectId] = useState<string>('');
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [appQuery, setAppQuery] = useState('');

  // Live server-backed AI providers, credits, and workspace connections
  const [aiProviders, setAiProviders] = useState<AiProviderStatus[]>([]);
  const [billingInfo, setBillingInfo] = useState<CustomerBillingResponse | null>(null);
  const [connectors, setConnectors] = useState<PublicConnector[]>([]);

  // Published Gallery templates (strictly owner-published; zero fake seeds)
  const [galleryTemplates, setGalleryTemplates] = useState<TemplateItem[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<TemplateItem | null>(null);
  const [forkingId, setForkingId] = useState<string | null>(null);
  const [managerOpen, setManagerOpen] = useState(false);

  // Per-card actions menu & inline dialogs
  const [menuProjectId, setMenuProjectId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<Project | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const workspaceMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    void fetchAiProviders(activeWorkspaceId)
      .then((list) => {
        if (active) setAiProviders(list);
      })
      .catch(() => {
        if (active) setAiProviders([]);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (!user) {
      setBillingInfo(null);
      return;
    }
    let active = true;
    void apiRequest<CustomerBillingResponse>('/api/billing/me')
      .then((res) => {
        if (active) setBillingInfo(res);
      })
      .catch(() => {
        if (active) setBillingInfo(null);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user || !activeWorkspaceId) {
      setConnectors([]);
      return;
    }
    let active = true;
    void apiRequest<{ connectors: PublicConnector[] }>(
      `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/connectors`
    )
      .then((res) => {
        if (active) setConnectors(res.connectors ?? []);
      })
      .catch(() => {
        if (active) setConnectors([]);
      });
    return () => {
      active = false;
    };
  }, [user, activeWorkspaceId]);

  const loadGallery = useCallback(async () => {
    setGalleryLoading(true);
    setGalleryError(null);
    try {
      const res = await listPublishedTemplates();
      setGalleryTemplates(res.templates);
    } catch (err) {
      setGalleryError(err instanceof Error ? err.message : 'Unable to load gallery templates.');
      setGalleryTemplates([]);
    } finally {
      setGalleryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGallery();
  }, [loadGallery]);

  useEffect(() => {
    if (!menuProjectId && !workspaceMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuProjectId && menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuProjectId(null);
      }
      if (workspaceMenuOpen && workspaceMenuRef.current && !workspaceMenuRef.current.contains(e.target as Node)) {
        setWorkspaceMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuProjectId(null);
        setWorkspaceMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuProjectId, workspaceMenuOpen]);

  const myApps = useMemo(
    () =>
      projects
        .filter((p) => !p.archived)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [projects]
  );

  const filteredApps = useMemo(() => {
    const q = appQuery.trim().toLowerCase();
    if (!q) return myApps;
    return myApps.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [myApps, appQuery]);

  const selectedTargetProject = targetProjectId
    ? myApps.find((p) => p.id === targetProjectId) ?? null
    : null;

  const connectedProviders = useMemo(() => {
    const set = new Set<string>();
    for (const c of connectors) {
      if (c.status === 'connected') {
        set.add(c.provider.toLowerCase());
      }
    }
    for (const p of aiProviders) {
      if (p.configured) {
        set.add(p.id.toLowerCase());
      }
    }
    return set;
  }, [connectors, aiProviders]);

  const billingBal = billingInfo?.usageBalance ?? null;
  const activePlanName = billingInfo?.currentPlan?.name ?? null;
  const remainingCredits =
    billingBal && billingBal.monthlyAllowance !== null
      ? Math.max(0, (billingBal.monthlyAllowance ?? 0) + billingBal.bonusCredits - billingBal.creditsUsedPeriod)
      : billingBal && billingBal.bonusCredits > 0
      ? billingBal.bonusCredits
      : null;
  const lowBalance =
    billingBal !== null &&
    billingBal.monthlyAllowance !== null &&
    remainingCredits !== null &&
    remainingCredits <= 10;

  const handleComposerSubmit = async (payload: {
    prompt: string;
    mode: AiMode;
    attachments: PromptAttachment[];
  }) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      if (targetProjectId && myApps.some((p) => p.id === targetProjectId)) {
        navigate('/workspace', {
          projectId: targetProjectId,
          pendingPrompt: payload.prompt,
          pendingMode: payload.mode,
          pendingAttachments: payload.attachments,
        });
        return;
      }
      const { project } = await createNewProject({
        name: deriveProjectName(payload.prompt),
        description: payload.prompt.slice(0, 180),
        mode: payload.mode,
      });
      navigate('/workspace', {
        projectId: project.id,
        pendingPrompt: payload.prompt,
        pendingMode: payload.mode,
        pendingAttachments: payload.attachments,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Could not create project. Please try again.'
      );
      setSubmitting(false);
    }
  };

  const handleOpenRename = (project: Project) => {
    setMenuProjectId(null);
    setActionError(null);
    setRenameValue(project.name);
    setRenameTarget(project);
  };

  const handleConfirmRename = async (e: FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setActionError('App name cannot be empty.');
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      await renameProject(renameTarget.id, trimmed);
      setRenameTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not rename app.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDuplicate = async (project: Project) => {
    setMenuProjectId(null);
    setActionError(null);
    try {
      await duplicateProject(project.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not duplicate app.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await removeProject(deleteTarget.id);
      if (targetProjectId === deleteTarget.id) setTargetProjectId('');
      setDeleteTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete app.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUseTemplate = async (tpl: TemplateItem) => {
    setForkingId(tpl.id);
    try {
      const project = await createFromTemplate(tpl);
      setPreviewTemplate(null);
      navigate('/workspace', { projectId: project.id });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not copy template.');
    } finally {
      setForkingId(null);
    }
  };

  const firstName = useMemo(() => {
    const raw = (user?.displayName || '').trim();
    if (raw) return raw.split(/\s+/)[0];
    const emailName = (user?.email || '').split('@')[0] || '';
    if (emailName && !emailName.includes('+')) {
      return emailName.charAt(0).toUpperCase() + emailName.slice(1).split(/[._-]/)[0];
    }
    return '';
  }, [user?.displayName, user?.email]);

  const workspaceLabel = selectedTargetProject
    ? selectedTargetProject.name
    : firstName
    ? `${firstName}'s AigoBuild`
    : 'AigoBuild Studio';

  return (
    <AppShell title="Home">
      <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-4 pb-28 md:pb-16 lg:pt-8 space-y-10">
        {/* Lovable-Reference Hero Area with ambient glow, workspace pill, banner, composer & quick pills */}
        <section className="relative rounded-[28px] overflow-visible px-2 pt-3 pb-7 sm:px-6 sm:pt-5 sm:pb-9 space-y-7">
          {/* Atmospheric Aurora Glow (dark mode) clipped inside its own backdrop layer so popovers never clip */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden dark:block absolute inset-0 overflow-hidden rounded-[28px]"
          >
            <div className="absolute inset-x-[-20%] bottom-[-10%] h-[78%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(168,85,247,0.28)_0%,rgba(59,130,246,0.20)_42%,rgba(236,72,153,0.16)_68%,transparent_100%)] blur-3xl opacity-85" />
          </div>

          {/* Top Bar: Workspace / Project Switcher Pill + Profile Avatar */}
          <div className="relative z-30 flex items-center justify-between gap-3">
            <div ref={workspaceMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setWorkspaceMenuOpen((v) => !v)}
                aria-expanded={workspaceMenuOpen}
                aria-label="Switch workspace or project"
                className="inline-flex items-center gap-2.5 rounded-full border border-zinc-200 dark:border-white/[0.12] bg-white/90 dark:bg-[#1a1a22]/85 backdrop-blur-md pl-1.5 pr-3 py-1.5 shadow-sm hover:border-zinc-300 dark:hover:border-white/25 transition-colors max-w-[260px] sm:max-w-[320px]"
              >
                {selectedTargetProject ? (
                  <TargetBadgeIcon project={selectedTargetProject} />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center shrink-0">
                    {(firstName || 'A').charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="text-xs sm:text-sm font-medium text-[#09090b] dark:text-[#fafafa] truncate">
                  {workspaceLabel}
                </span>
                <ChevronsUpDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              </button>

              {workspaceMenuOpen && (
                <div
                  role="menu"
                  aria-label="Workspace and project picker"
                  className="absolute left-0 top-12 z-50 w-72 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141419] shadow-2xl p-2 space-y-1.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTargetProjectId('');
                      setWorkspaceMenuOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                      !selectedTargetProject
                        ? 'bg-zinc-100 dark:bg-white/[0.08] font-medium text-[#09090b] dark:text-[#fafafa]'
                        : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Plus className="w-3.5 h-3.5 text-blue-400" />
                      Create new app
                    </span>
                    {!selectedTargetProject && <Check className="w-3.5 h-3.5 text-blue-400" />}
                  </button>

                  {myApps.length > 0 && (
                    <>
                      <div className="px-2.5 pt-1 text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-500">
                        Continue existing app
                      </div>
                      <div className="max-h-48 overflow-y-auto space-y-0.5">
                        {myApps.slice(0, 12).map((p) => {
                          const active = targetProjectId === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setTargetProjectId(p.id);
                                setWorkspaceMenuOpen(false);
                              }}
                              className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                                active
                                  ? 'bg-violet-500/15 text-[#09090b] dark:text-[#fafafa] font-medium'
                                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                <TargetBadgeIcon project={p} />
                                <span className="truncate">{p.name}</span>
                              </span>
                              {active && <Check className="w-3.5 h-3.5 text-violet-400 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}

                  <div className="pt-1.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 px-2 py-1 text-[11px]">
                    {user ? (
                      <button
                        type="button"
                        onClick={() => {
                          setWorkspaceMenuOpen(false);
                          navigate('/billing');
                        }}
                        className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300 hover:text-[#fafafa] font-mono tabular-nums"
                      >
                        <Coins className="w-3 h-3 text-violet-400" />
                        {remainingCredits !== null
                          ? `${remainingCredits.toLocaleString()} cr${lowBalance ? ' · Low' : ''}`
                          : activePlanName || 'Billing'}
                      </button>
                    ) : (
                      <span className="text-zinc-500">AI Models</span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceMenuOpen(false);
                        navigate('/workspace');
                      }}
                      className="inline-flex items-center gap-1.5"
                      title="Open AI Workspace"
                    >
                      {(['gemini', 'openai', 'anthropic'] as const).map((pid) => (
                        <ProviderLogo key={pid} providerId={pid} size={12} bare />
                      ))}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {user && remainingCredits !== null && (
                <button
                  type="button"
                  onClick={() => navigate('/billing')}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/[0.12] bg-white/85 dark:bg-[#1a1a22]/80 px-3 py-1.5 text-[11px] font-mono tabular-nums text-zinc-700 dark:text-zinc-200 hover:border-violet-500/50 transition-colors"
                >
                  <Coins className="w-3 h-3 text-violet-400" />
                  {remainingCredits.toLocaleString()} cr
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate(user ? '/account' : '/login')}
                aria-label="Account profile"
                className="relative rounded-full ring-2 ring-zinc-200 dark:ring-white/[0.15] hover:ring-violet-400/60 transition-all"
              >
                <UserAvatar
                  photoUrl={user?.photoURL}
                  name={user?.displayName || firstName}
                  email={user?.email}
                  size={32}
                />
              </button>
            </div>
          </div>

          {/* Announcement Pill + Greeting Headline */}
          <div className="relative z-10 flex flex-col items-center text-center space-y-5 pt-2 sm:pt-4">
            <button
              type="button"
              onClick={() => navigate('/mobile')}
              className="group inline-flex items-center gap-2.5 rounded-full border border-zinc-200 dark:border-white/[0.12] bg-white/90 dark:bg-[#16161d]/85 backdrop-blur-md pl-1.5 pr-3.5 py-1.5 text-xs sm:text-[13px] font-medium text-[#09090b] dark:text-[#fafafa] hover:border-violet-400/45 transition-colors shadow-sm"
            >
              <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold leading-snug">
                New
              </span>
              <span>AigoBuild now builds mobile apps</span>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <h2 className="font-display text-[28px] sm:text-[40px] font-semibold tracking-[-0.03em] leading-[1.12] text-[#09090b] dark:text-[#fafafa] text-balance">
              {firstName ? `What should we build, ${firstName}?` : 'What should we build today?'}
            </h2>
          </div>

          {/* Lovable-Style Dark Glass Composer */}
          <div className="relative z-20 space-y-4">
            <DashboardHomeComposer
              id="dashboard-prompt-composer"
              initialMode={preferences.defaultMode}
              targetProject={selectedTargetProject}
              onClearTarget={() => setTargetProjectId('')}
              submitting={submitting}
              externalError={submitError}
              onSubmit={handleComposerSubmit}
            />

            {/* Two Clean Mode Shortcut Pills matching the photo reference */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/mobile')}
                className="inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-white/[0.14] bg-white/85 dark:bg-[#181820]/85 backdrop-blur-md px-4 py-2 text-xs sm:text-[13px] font-medium text-[#09090b] dark:text-[#fafafa] hover:border-violet-400/50 transition-colors shadow-sm"
              >
                <Smartphone className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-300" />
                <span>Mobile app</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate('/workspace', {
                    pendingPrompt: 'Design a creative image & video showcase studio app with gallery cards and generation controls.',
                    pendingMode: 'build',
                  })
                }
                className="inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-white/[0.14] bg-white/85 dark:bg-[#181820]/85 backdrop-blur-md px-4 py-2 text-xs sm:text-[13px] font-medium text-[#09090b] dark:text-[#fafafa] hover:border-violet-400/50 transition-colors shadow-sm"
              >
                <Clapperboard className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-300" />
                <span>Videos and images</span>
              </button>
            </div>
          </div>

          {/* Connected Studio Ecosystem Bar — Real Brand Logos Only */}
          <div className="relative z-10 max-w-[780px] mx-auto rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white/75 dark:bg-[#0d0d10]/75 backdrop-blur-md px-3.5 py-2.5 sm:px-4">
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              {STUDIO_ECOSYSTEM.map((group, gIdx) => (
                <div key={group.group} className="inline-flex items-center gap-1.5">
                  {gIdx > 0 && (
                    <span
                      aria-hidden="true"
                      className="hidden md:inline-block h-3.5 w-px bg-zinc-200 dark:bg-zinc-800 mr-2.5"
                    />
                  )}
                  <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mr-0.5">
                    {group.group}
                  </span>
                  {group.items.map((item) => {
                    const isConnected =
                      connectedProviders.has(item.id) ||
                      (item.providerKey ? connectedProviders.has(item.providerKey) : false);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.route)}
                        title={
                          isConnected
                            ? `${item.label} · Connected`
                            : `Open ${item.label}`
                        }
                        className="group inline-flex items-center gap-1.5 rounded-lg border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 hover:bg-zinc-100/80 dark:hover:bg-zinc-900 px-2 py-1 text-[11px] text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors whitespace-nowrap"
                      >
                        <span className="relative inline-flex items-center justify-center">
                          <ProviderLogo providerId={item.id} size={14} bare />
                          {isConnected && (
                            <span
                              aria-label="Connected"
                              className="w-1.5 h-1.5 rounded-full bg-emerald-500 ring-1 ring-white dark:ring-[#0d0d10] absolute -top-0.5 -right-0.5"
                            />
                          )}
                        </span>
                        <span className="hidden sm:inline">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* My Apps & Gallery Tabs */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800">
            <div role="tablist" aria-label="Apps and Gallery" className="flex items-center gap-1">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'my-apps'}
                onClick={() => setActiveTab('my-apps')}
                className={`relative px-3.5 py-2.5 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                  activeTab === 'my-apps'
                    ? 'text-[#09090b] dark:text-[#fafafa]'
                    : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                }`}
              >
                <span>My Apps</span>
                {myApps.length > 0 && (
                  <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                    {myApps.length}
                  </span>
                )}
                {activeTab === 'my-apps' && (
                  <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#09090b] dark:bg-[#fafafa]" />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'gallery'}
                onClick={() => setActiveTab('gallery')}
                className={`relative px-3.5 py-2.5 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                  activeTab === 'gallery'
                    ? 'text-[#09090b] dark:text-[#fafafa]'
                    : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                }`}
              >
                <span>Gallery</span>
                {galleryTemplates.length > 0 && (
                  <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                    {galleryTemplates.length}
                  </span>
                )}
                {activeTab === 'gallery' && (
                  <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#09090b] dark:bg-[#fafafa]" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5 pb-1">
              {activeTab === 'my-apps' && myApps.length > 4 && (
                <div className="relative hidden sm:flex items-center">
                  <Search className="w-3.5 h-3.5 text-zinc-400 pointer-events-none absolute left-2.5" />
                  <input
                    type="search"
                    value={appQuery}
                    onChange={(e) => setAppQuery(e.target.value)}
                    placeholder="Filter apps..."
                    aria-label="Filter apps"
                    className="h-8 w-44 pl-8 pr-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs outline-none focus:border-zinc-400 dark:focus:border-zinc-600 placeholder:text-zinc-400"
                  />
                </div>
              )}

              {activeTab === 'gallery' && isPlatformOwner && (
                <button
                  type="button"
                  onClick={() => setManagerOpen(true)}
                  className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  Manage
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  navigate(activeTab === 'my-apps' ? '/projects' : '/templates')
                }
                aria-label={activeTab === 'my-apps' ? 'View all my apps' : 'View full gallery'}
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {actionError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs flex items-center justify-between gap-2"
            >
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label="Dismiss error"
                className="text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* My Apps Tab Panel */}
          {activeTab === 'my-apps' && (
            <div role="tabpanel" aria-label="My Apps">
              {projectsLoading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/50 aspect-[4/4.2] animate-pulse"
                    />
                  ))}
                </div>
              ) : myApps.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 px-6 py-12 text-center space-y-4">
                  <div className="w-11 h-11 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] mx-auto flex items-center justify-center">
                    <BrandMark size={20} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">No apps yet</p>
                    <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                      Apps you create with the prompt composer above will appear here with real thumbnails and quick actions.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.querySelector<HTMLTextAreaElement>(
                        '#dashboard-prompt-composer textarea'
                      );
                      el?.focus();
                      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create your first app
                  </button>
                  <div className="pt-2 flex items-center justify-center gap-3 text-[10px] font-mono text-zinc-400">
                    <span>Built with</span>
                    <div className="inline-flex items-center gap-2.5">
                      {BUILT_WITH_STACK.map((s) => (
                        <span key={s.id} title={s.label} className="inline-flex items-center gap-1">
                          <ProviderLogo providerId={s.id} size={13} bare />
                          <span className="hidden sm:inline text-zinc-500">{s.label}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ) : filteredApps.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 px-6 py-10 text-center space-y-2">
                  <p className="text-sm font-medium">No apps match “{appQuery}”</p>
                  <button
                    type="button"
                    onClick={() => setAppQuery('')}
                    className="text-xs text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] underline underline-offset-4"
                  >
                    Clear filter
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
                  {filteredApps.slice(0, 12).map((project) => {
                    const menuOpen = menuProjectId === project.id;
                    const isTargeted = targetProjectId === project.id;
                    return (
                      <article
                        key={project.id}
                        className={`group relative rounded-2xl border bg-white dark:bg-[#111113] flex flex-row sm:flex-col items-center sm:items-stretch p-2.5 sm:p-0 gap-3 sm:gap-0 transition-colors ${
                          menuOpen ? 'z-30' : ''
                        } ${
                          isTargeted
                            ? 'border-violet-500/70 ring-1 ring-violet-500/20'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                        }`}
                      >
                        {isTargeted && (
                          <div className="hidden sm:inline-flex absolute top-2 left-2 z-10 items-center gap-1 rounded-md bg-violet-600/95 text-white px-1.5 py-0.5 text-[10px] font-medium shadow-sm">
                            <Crosshair className="w-2.5 h-2.5" />
                            Active
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate('/workspace', { projectId: project.id })}
                          className="w-full text-left flex-1 flex flex-row sm:flex-col items-center sm:items-stretch gap-3 sm:gap-0 min-w-0 focus:outline-none"
                        >
                          <div className="w-14 h-14 sm:w-full sm:h-auto sm:aspect-[4/3] rounded-xl sm:rounded-none sm:rounded-t-2xl border border-zinc-200 dark:border-zinc-800/80 sm:border-0 sm:border-b overflow-hidden bg-zinc-100 dark:bg-[#141417] shrink-0">
                            <AppCardThumbnail project={project} />
                          </div>
                          <div className="flex-1 sm:p-3 pr-9 space-y-0.5 sm:space-y-1 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="hidden sm:inline-flex">
                                <TargetBadgeIcon project={project} />
                              </span>
                              <h3 className="font-display text-sm font-semibold truncate text-[#09090b] dark:text-[#fafafa]">
                                {project.name}
                              </h3>
                            </div>
                            <p className="text-xs sm:text-[11px] text-zinc-500 truncate tabular-nums">
                              {project.fileCount} {project.fileCount === 1 ? 'file' : 'files'} ·{' '}
                              {formatRelativeDate(project.updatedAt)}
                            </p>
                          </div>
                        </button>

                        {/* Actions Trigger */}
                        <div
                          ref={menuOpen ? menuContainerRef : undefined}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 sm:top-auto sm:translate-y-0 sm:bottom-2.5 sm:right-2"
                        >
                          <button
                            type="button"
                            aria-label={`Actions for ${project.name}`}
                            aria-expanded={menuOpen}
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuProjectId(menuOpen ? null : project.id);
                            }}
                            className="h-8 w-8 sm:h-7 sm:w-7 rounded-full sm:rounded-lg border border-zinc-200 dark:border-zinc-800 sm:border-transparent inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <div
                              role="menu"
                              className="absolute right-0 top-10 sm:top-auto sm:bottom-8 z-40 w-44 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] shadow-xl p-1"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setMenuProjectId(null);
                                  setTargetProjectId(isTargeted ? '' : project.id);
                                  const el = document.querySelector<HTMLTextAreaElement>(
                                    '#dashboard-prompt-composer textarea'
                                  );
                                  if (!isTargeted) {
                                    el?.focus();
                                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                  }
                                }}
                                className="w-full h-8 px-2.5 rounded-lg text-xs flex items-center gap-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <Crosshair className="w-3.5 h-3.5 text-zinc-500" />
                                {isTargeted ? 'Clear target' : 'Target in composer'}
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setMenuProjectId(null);
                                  navigate('/workspace', { projectId: project.id });
                                }}
                                className="w-full h-8 px-2.5 rounded-lg text-xs flex items-center gap-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
                                Open in Builder
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => handleOpenRename(project)}
                                className="w-full h-8 px-2.5 rounded-lg text-xs flex items-center gap-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <Pencil className="w-3.5 h-3.5 text-zinc-500" />
                                Rename
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => void handleDuplicate(project)}
                                className="w-full h-8 px-2.5 rounded-lg text-xs flex items-center gap-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <Copy className="w-3.5 h-3.5 text-zinc-500" />
                                Duplicate
                              </button>
                              <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setMenuProjectId(null);
                                  setActionError(null);
                                  setDeleteTarget(project);
                                }}
                                className="w-full h-8 px-2.5 rounded-lg text-xs flex items-center gap-2 text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-zinc-500" />
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Gallery Tab Panel */}
          {activeTab === 'gallery' && (
            <div role="tabpanel" aria-label="Gallery">
              {galleryLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/50 h-56 animate-pulse"
                    />
                  ))}
                </div>
              ) : galleryError ? (
                <div className="rounded-2xl border border-zinc-300 dark:border-zinc-800 p-8 text-center space-y-2">
                  <p className="text-sm font-medium">Could not load gallery</p>
                  <p className="text-xs text-zinc-500">{galleryError}</p>
                  <button
                    type="button"
                    onClick={() => void loadGallery()}
                    className="h-8 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium"
                  >
                    Retry
                  </button>
                </div>
              ) : galleryTemplates.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 px-6 py-12 text-center space-y-3">
                  <div className="w-10 h-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] mx-auto flex items-center justify-center">
                    <BrandMark size={18} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">No templates published yet</p>
                    <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                      Only templates intentionally created and published for AigoBuild appear in the Gallery.
                    </p>
                  </div>
                  {isPlatformOwner && (
                    <button
                      type="button"
                      onClick={() => setManagerOpen(true)}
                      className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      Manage templates
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {galleryTemplates.map((tpl) => (
                    <article
                      key={tpl.id}
                      className="group rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden flex flex-col hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                    >
                      <TemplateVisual template={tpl} className="w-full aspect-[16/10]" />
                      <div className="p-4 flex-1 flex flex-col gap-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                          <span>{tpl.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {tpl.files.length} {tpl.files.length === 1 ? 'file' : 'files'}
                          </span>
                        </div>
                        <h3 className="font-display text-sm font-semibold truncate">{tpl.name}</h3>
                        {tpl.description && (
                          <p className="text-xs text-zinc-500 line-clamp-2 flex-1">
                            {tpl.description}
                          </p>
                        )}
                        <div className="flex items-center gap-2 pt-2.5">
                          <button
                            type="button"
                            disabled={forkingId === tpl.id}
                            onClick={() => void handleUseTemplate(tpl)}
                            className="h-8 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap disabled:opacity-50"
                          >
                            {forkingId === tpl.id ? 'Copying…' : 'Use template'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewTemplate(tpl)}
                            className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Preview
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Floating Mobile Bottom Pill Dock (Lovable phone reference) */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-4 inset-x-0 z-40 flex flex-col items-center gap-2.5 pointer-events-none px-4"
      >
        <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-zinc-200/90 dark:border-white/[0.12] bg-white/90 dark:bg-[#18181f]/90 backdrop-blur-xl p-1.5 shadow-[0_14px_40px_-10px_rgba(0,0,0,0.28)] dark:shadow-[0_14px_40px_-10px_rgba(0,0,0,0.75)]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('my-apps');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="Home"
            className="h-11 w-16 rounded-full bg-zinc-900 text-white dark:bg-white/[0.14] dark:text-white inline-flex items-center justify-center transition-colors"
          >
            <Home className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/projects')}
            aria-label="Projects"
            className="h-11 w-16 rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition-colors"
          >
            <LayoutGrid className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/workspace')}
            aria-label="AI Chat & Workspace"
            className="relative h-11 w-16 rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition-colors"
          >
            <MessageSquare className="w-5 h-5" />
            <span className="w-2 h-2 rounded-full bg-blue-500 absolute top-2.5 right-4" />
          </button>
        </div>
      </nav>

      {/* Rename Modal */}
      {renameTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rename app"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => !actionBusy && setRenameTarget(null)}
        >
          <form
            onSubmit={handleConfirmRename}
            className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold">Rename app</h3>
              <p className="text-xs text-zinc-500">Choose a new name for this project.</p>
            </div>
            <input
              type="text"
              autoFocus
              required
              maxLength={80}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              aria-label="App name"
              className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setRenameTarget(null)}
                className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-50"
              >
                {actionBusy ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete app"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => !actionBusy && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold">Delete app?</h3>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Permanently delete “{deleteTarget.name}” and its files. This action cannot be undone.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleConfirmDelete()}
                className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-50"
              >
                {actionBusy ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Template Preview Modal */}
      {previewTemplate && (
        <TemplatePreviewModal
          template={previewTemplate}
          forking={forkingId === previewTemplate.id}
          onUse={() => void handleUseTemplate(previewTemplate)}
          onClose={() => setPreviewTemplate(null)}
        />
      )}

      {/* Owner Template Manager Modal */}
      {managerOpen && isPlatformOwner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage Gallery Templates"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-6"
          onClick={() => setManagerOpen(false)}
        >
          <div
            className="w-full max-w-5xl max-h-[90vh] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
              <h3 className="font-display text-sm font-semibold">Template Management</h3>
              <button
                type="button"
                onClick={() => setManagerOpen(false)}
                aria-label="Close template manager"
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
              <OwnerTemplatesView onChanged={() => void loadGallery()} />
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
