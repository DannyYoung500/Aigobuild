import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Code2,
  Compass,
  FilePlus2,
  FolderKanban,
  LayoutTemplate,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { HeroPromptComposer } from '../components/HeroPromptComposer';
import { ProjectThumbnail } from '../components/ProjectThumbnail';
import { TemplateVisual } from '../components/TemplateVisual';
import { useApp } from '../context/AppContext';
import type { AiMode, PromptAttachment } from '../types';
import {
  DASHBOARD_QUICK_SUGGESTIONS,
  DASHBOARD_ROTATING_PROMPTS,
  deriveProjectName,
} from '../utils/heroPrompts';
import { formatRelativeDate, PROJECT_TYPE_LABELS, inferProjectType } from '../utils/projectIdentity';
import { TEMPLATES } from '../utils/templates';

export function DashboardPage() {
  const {
    preferences,
    projects,
    projectsLoading,
    navigate,
    createNewProject,
    createFromTemplate,
  } = useApp();

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Empty string = create a brand-new project; project id = continue existing project
  const [targetProjectId, setTargetProjectId] = useState<string>('');

  const handleComposerSubmit = async (payload: {
    prompt: string;
    mode: AiMode;
    attachments: PromptAttachment[];
  }) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      if (targetProjectId && projects.some((p) => p.id === targetProjectId)) {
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

  const handleCreateShortcut = async (mode: AiMode, name: string, description: string) => {
    setSubmitError(null);
    try {
      const { project } = await createNewProject({ name, description, mode });
      navigate('/workspace', { projectId: project.id });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not create project.');
    }
  };

  const sortedProjects = useMemo(
    () => [...projects].sort((a, b) => b.updatedAt - a.updatedAt),
    [projects]
  );
  const recentProjects = sortedProjects.slice(0, 4);
  const recentlyEditedApps = useMemo(
    () => sortedProjects.filter((p) => p.fileCount > 0).slice(0, 5),
    [sortedProjects]
  );
  const quickTemplates = TEMPLATES.slice(0, 3);

  const selectedTargetProject = targetProjectId
    ? projects.find((p) => p.id === targetProjectId) ?? null
    : null;

  return (
    <AppShell
      title="Home"
      actions={
        <button
          type="button"
          onClick={() => navigate('/templates')}
          className="h-9 px-3.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap"
        >
          Templates
        </button>
      }
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-10 pb-16 lg:pt-16 lg:pb-16 space-y-14">
        {/* Centered AI Prompt Composer */}
        <section className="relative space-y-6 overflow-x-clip">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-12 h-72 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_68%)] hidden dark:block"
          />

          <div className="relative z-10 text-center space-y-2.5 max-w-2xl mx-auto">
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-[-0.035em] leading-[1.08] text-balance">
              What would you like to build today?
            </h2>
            <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Describe your idea and let AI turn it into a working application.
            </p>
          </div>

          <div className="relative z-10">
            <HeroPromptComposer
              id="dashboard-prompt-composer"
              theme="adaptive"
              initialMode={preferences.defaultMode}
              prompts={DASHBOARD_ROTATING_PROMPTS}
              suggestions={DASHBOARD_QUICK_SUGGESTIONS}
              focusedPlaceholder={
                selectedTargetProject
                  ? `Describe updates to add to "${selectedTargetProject.name}"...`
                  : 'Describe the screens, features, data model, and interactions...'
              }
              showScreenshotControl
              submitting={submitting}
              externalError={submitError}
              headerSlot={
                projects.length > 0 ? (
                  <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-[#141417]/80 px-3 py-1 text-[11px]">
                    <span className="text-zinc-500">Target</span>
                    <select
                      aria-label="Target project"
                      value={targetProjectId}
                      onChange={(e) => setTargetProjectId(e.target.value)}
                      className="bg-transparent font-medium text-[#09090b] dark:text-[#fafafa] outline-none max-w-[200px] truncate"
                    >
                      <option value="" className="bg-white dark:bg-zinc-900">
                        + Create new project
                      </option>
                      {sortedProjects.slice(0, 15).map((p) => (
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

        {/* Recent Projects with Project Identity Thumbnails */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-lg font-semibold tracking-tight">Recent projects</h3>
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="text-xs text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] inline-flex items-center gap-1 transition-colors"
            >
              View all
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {projectsLoading ? (
            <div className="grid sm:grid-cols-2 gap-3.5">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-24 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 animate-pulse"
                />
              ))}
            </div>
          ) : recentProjects.length === 0 ? (
            <div className="border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <FolderKanban className="w-4 h-4 text-zinc-500" />
                  No projects yet
                </div>
                <p className="text-xs text-zinc-500">
                  Submit a prompt above or start from a template to create your first project.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/templates')}
                className="h-9 px-4 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium whitespace-nowrap"
              >
                Explore templates
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3.5">
              {recentProjects.map((project) => {
                const typeLabel = PROJECT_TYPE_LABELS[inferProjectType(project)];
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => navigate('/workspace', { projectId: project.id })}
                    className="text-left border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors flex items-center gap-3.5"
                  >
                    <ProjectThumbnail project={project} size="md" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold truncate">
                          {project.name}
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-zinc-400 shrink-0" />
                      </div>
                      <p className="text-xs text-zinc-500 truncate">
                        {project.description || typeLabel}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 tabular-nums">
                        <span>{typeLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{project.fileCount} files</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeDate(project.updatedAt)}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Start from a Template */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-lg font-semibold tracking-tight">Start from a template</h3>
            <button
              type="button"
              onClick={() => navigate('/templates')}
              className="text-xs text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] inline-flex items-center gap-1 transition-colors"
            >
              All templates
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            {quickTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="group border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden flex flex-col"
              >
                <TemplateVisual template={tpl} className="w-full aspect-[16/10]" />
                <div className="p-4 flex-1 flex flex-col gap-1.5">
                  <div className="text-[11px] text-zinc-500">
                    {tpl.category} · {tpl.files.length} files
                  </div>
                  <h4 className="font-display text-sm font-semibold">{tpl.name}</h4>
                  <button
                    type="button"
                    onClick={async () => {
                      const proj = await createFromTemplate(tpl);
                      navigate('/workspace', { projectId: proj.id });
                    }}
                    className="mt-auto pt-2 text-left text-xs font-medium text-[#09090b] dark:text-[#fafafa] hover:underline underline-offset-4"
                  >
                    Use template
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Recently Edited Applications */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-lg font-semibold tracking-tight">
              Recently edited applications
            </h3>
            {recentlyEditedApps.length > 0 && (
              <span className="text-xs text-zinc-500 tabular-nums">
                {recentlyEditedApps.length} {recentlyEditedApps.length === 1 ? 'app' : 'apps'}
              </span>
            )}
          </div>

          {projectsLoading ? (
            <div className="h-24 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 animate-pulse" />
          ) : recentlyEditedApps.length === 0 ? (
            <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-6 text-xs text-zinc-500">
              Applications with generated or edited source files will appear here so you can jump straight back into coding or previewing.
            </div>
          ) : (
            <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
              {recentlyEditedApps.map((app) => (
                <div
                  key={app.id}
                  className="px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ProjectThumbnail project={app} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-semibold truncate">{app.name}</span>
                        <span className="text-[11px] text-zinc-500 capitalize shrink-0">{app.mode}</span>
                      </div>
                      <p className="text-xs text-zinc-500 tabular-nums mt-0.5">
                        {app.fileCount} {app.fileCount === 1 ? 'file' : 'files'} · Updated{' '}
                        {formatRelativeDate(app.updatedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('/editor', { projectId: app.id })}
                      className="h-8 px-3 rounded-full border border-zinc-200 dark:border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      Edit code
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/workspace', { projectId: app.id })}
                      className="h-8 px-3.5 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1 hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      Open
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Project Creation Shortcuts */}
        <section className="space-y-4">
          <h3 className="font-display text-lg font-semibold tracking-tight">
            Project creation shortcuts
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() =>
                void handleCreateShortcut(
                  'build',
                  'Untitled Project',
                  'Blank workspace ready for source generation.'
                )
              }
              className="text-left border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors space-y-2"
            >
              <FilePlus2 className="w-4 h-4 text-zinc-500" />
              <div className="font-display text-sm font-semibold">Blank workspace</div>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Start fresh in Build mode with an empty file tree.
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                void handleCreateShortcut(
                  'plan',
                  'New Architecture Plan',
                  'Structured planning session before code generation.'
                )
              }
              className="text-left border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors space-y-2"
            >
              <Compass className="w-4 h-4 text-zinc-500" />
              <div className="font-display text-sm font-semibold">Start with a plan</div>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Clarify scope and architecture before generating files.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/templates')}
              className="text-left border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors space-y-2"
            >
              <LayoutTemplate className="w-4 h-4 text-zinc-500" />
              <div className="font-display text-sm font-semibold">Fork a template</div>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Clone a runnable starter and customize it with AI.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="text-left border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors space-y-2"
            >
              <FolderKanban className="w-4 h-4 text-zinc-500" />
              <div className="font-display text-sm font-semibold">All projects</div>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Search, organize, and manage existing applications.
              </p>
            </button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
