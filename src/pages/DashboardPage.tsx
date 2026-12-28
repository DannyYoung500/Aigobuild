import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Copy,
  Eye,
  FolderOpen,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { BrandMark } from '../components/BrandMark';
import { HeroPromptComposer } from '../components/HeroPromptComposer';
import { OwnerTemplatesView } from '../components/owner/OwnerTemplatesView';
import { TemplatePreviewModal } from '../components/TemplatePreviewModal';
import { TemplateVisual } from '../components/TemplateVisual';
import { useApp } from '../context/AppContext';
import { listPublishedTemplates } from '../services/templatesService';
import type { AiMode, Project, PromptAttachment, TemplateItem } from '../types';
import {
  DASHBOARD_QUICK_SUGGESTIONS,
  DASHBOARD_ROTATING_PROMPTS,
  deriveProjectName,
} from '../utils/heroPrompts';
import { formatRelativeDate, isValidProjectIconUrl } from '../utils/projectIdentity';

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

export function DashboardPage() {
  const {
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
    if (!menuProjectId) return;
    const onDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuProjectId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuProjectId(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuProjectId]);

  const myApps = useMemo(
    () =>
      projects
        .filter((p) => !p.archived)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [projects]
  );

  const selectedTargetProject = targetProjectId
    ? myApps.find((p) => p.id === targetProjectId) ?? null
    : null;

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

  return (
    <AppShell title="Home">
      <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-8 pb-16 lg:pt-14 space-y-10">
        {/* Centered Composer Focal Area */}
        <section className="relative space-y-6 overflow-x-clip">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-12 h-64 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.05),transparent_68%)] hidden dark:block"
          />

          <div className="relative z-10 flex flex-col items-center text-center space-y-3 max-w-2xl mx-auto">
            <div className="w-11 h-11 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] flex items-center justify-center shadow-xs">
              <BrandMark size={22} />
            </div>
            <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-[-0.035em] leading-[1.1] text-balance">
              What do you want to build today?
            </h2>
          </div>

          <div className="relative z-20">
            <HeroPromptComposer
              id="dashboard-prompt-composer"
              theme="adaptive"
              initialMode={preferences.defaultMode}
              prompts={DASHBOARD_ROTATING_PROMPTS}
              suggestions={DASHBOARD_QUICK_SUGGESTIONS}
              focusedPlaceholder={
                selectedTargetProject
                  ? `Describe updates to add to "${selectedTargetProject.name}"...`
                  : 'Describe what you want to build...'
              }
              showScreenshotControl
              submitting={submitting}
              externalError={submitError}
              headerSlot={
                myApps.length > 0 ? (
                  <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-[#141417]/80 px-3 py-1 text-[11px]">
                    <span className="text-zinc-500">Target</span>
                    <select
                      aria-label="Target project"
                      value={targetProjectId}
                      onChange={(e) => setTargetProjectId(e.target.value)}
                      className="bg-transparent font-medium text-[#09090b] dark:text-[#fafafa] outline-none max-w-[190px] truncate"
                    >
                      <option value="" className="bg-white dark:bg-zinc-900">
                        + Create new app
                      </option>
                      {myApps.slice(0, 15).map((p) => (
                        <option key={p.id} value={p.id} className="bg-white dark:bg-zinc-900">
                          Continue: {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : undefined
              }
              onSubmit={handleComposerSubmit}
            />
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
                <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 px-6 py-12 text-center space-y-3">
                  <div className="w-10 h-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] mx-auto flex items-center justify-center">
                    <FolderOpen className="w-4 h-4 text-zinc-500" />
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
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {myApps.slice(0, 12).map((project) => {
                    const menuOpen = menuProjectId === project.id;
                    return (
                      <article
                        key={project.id}
                        className="group relative rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden flex flex-col hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => navigate('/workspace', { projectId: project.id })}
                          className="w-full text-left flex-1 flex flex-col focus:outline-none"
                        >
                          <div className="w-full aspect-[4/3] border-b border-zinc-200 dark:border-zinc-800/80 overflow-hidden bg-zinc-100 dark:bg-[#141417]">
                            <AppCardThumbnail project={project} />
                          </div>
                          <div className="p-3 pr-9 space-y-0.5 min-w-0">
                            <h3 className="font-display text-xs sm:text-sm font-semibold truncate text-[#09090b] dark:text-[#fafafa]">
                              {project.name}
                            </h3>
                            <p className="text-[11px] text-zinc-500 truncate tabular-nums">
                              {project.fileCount} {project.fileCount === 1 ? 'file' : 'files'} ·{' '}
                              {formatRelativeDate(project.updatedAt)}
                            </p>
                          </div>
                        </button>

                        {/* Actions Trigger */}
                        <div
                          ref={menuOpen ? menuContainerRef : undefined}
                          className="absolute bottom-2.5 right-2"
                        >
                          <button
                            type="button"
                            aria-label={`Actions for ${project.name}`}
                            aria-expanded={menuOpen}
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuProjectId(menuOpen ? null : project.id);
                            }}
                            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <div
                              role="menu"
                              className="absolute right-0 bottom-8 z-30 w-40 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] shadow-xl p-1"
                            >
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
                    <LayoutGrid className="w-4 h-4 text-zinc-500" />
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
