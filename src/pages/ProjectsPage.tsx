import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ChevronDown,
  Code2,
  FolderKanban,
  ImagePlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  TerminalSquare,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ProjectThumbnail } from '../components/ProjectThumbnail';
import { useApp } from '../context/AppContext';
import type { ProjectType } from '../types';
import {
  formatRelativeDate,
  inferProjectType,
  PROJECT_TYPE_LABELS,
} from '../utils/projectIdentity';
import { validateProjectName } from '../utils/validation';

const ALL_TYPES: Array<{ value: 'all' | ProjectType; label: string }> = [
  { value: 'all', label: 'All types' },
  { value: 'web', label: 'Websites' },
  { value: 'saas', label: 'SaaS Apps' },
  { value: 'dashboard', label: 'Dashboards' },
  { value: 'commerce', label: 'E-commerce' },
  { value: 'marketplace', label: 'Marketplaces' },
  { value: 'ai', label: 'AI Apps' },
  { value: 'tool', label: 'Dev Tools' },
  { value: 'portfolio', label: 'Portfolios' },
];

export function ProjectsPage() {
  const {
    displayName,
    activeWorkspace,
    projects,
    projectsLoading,
    projectsError,
    navigate,
    createNewProject,
    renameProject,
    updateProjectIdentity,
    removeProject,
  } = useApp();

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | ProjectType>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'name'>('updated');

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState<ProjectType>('web');
  const [nameError, setNameError] = useState<string | null>(null);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [iconError, setIconError] = useState<string | null>(null);
  const [iconTargetId, setIconTargetId] = useState<string | null>(null);

  const iconInputRef = useRef<HTMLInputElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const closeOnClick = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const closeOnEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', closeOnClick);
    document.addEventListener('keydown', closeOnEsc);
    return () => {
      document.removeEventListener('mousedown', closeOnClick);
      document.removeEventListener('keydown', closeOnEsc);
    };
  }, [openMenuId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (typeFilter !== 'all' && inferProjectType(p) !== typeFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          PROJECT_TYPE_LABELS[inferProjectType(p)].toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        sortBy === 'name' ? a.name.localeCompare(b.name) : b.updatedAt - a.updatedAt
      );
  }, [projects, query, sortBy, typeFilter]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const err = validateProjectName(newName);
    setNameError(err);
    if (err) return;
    const { project } = await createNewProject({
      name: newName.trim(),
      description: newDesc.trim(),
      projectType: newType,
    });
    setCreating(false);
    setNewName('');
    setNewDesc('');
    navigate('/workspace', { projectId: project.id });
  };

  const handleRenameSubmit = async (projectId: string) => {
    const err = validateProjectName(editName);
    if (err) return;
    await renameProject(projectId, editName.trim());
    setEditingId(null);
  };

  const triggerIconUpload = (projectId: string) => {
    setOpenMenuId(null);
    setIconError(null);
    setIconTargetId(projectId);
    iconInputRef.current?.click();
  };

  const handleIconFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = iconTargetId;
    setIconTargetId(null);
    if (!file || !targetId) return;

    if (!/^image\/(png|jpeg|webp|svg\+xml|gif)$/i.test(file.type)) {
      setIconError('Choose a PNG, JPEG, WebP, GIF, or SVG icon image.');
      return;
    }
    if (file.size > 180 * 1024) {
      setIconError('Project icon must be under 180 KB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await updateProjectIdentity(targetId, { iconUrl: String(reader.result || '') });
      } catch (err) {
        setIconError(err instanceof Error ? err.message : 'Could not update project icon.');
      }
    };
    reader.readAsDataURL(file);
  };

  const ownerLabel = activeWorkspace?.name || displayName;

  return (
    <AppShell
      title="Projects"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Toggle search"
            className={`h-9 w-9 rounded-full border inline-flex items-center justify-center transition-colors ${
              searchOpen || query
                ? 'border-zinc-500 bg-zinc-200 dark:bg-zinc-800'
                : 'border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#141417] hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            aria-label="Toggle filters"
            className={`h-9 w-9 rounded-full border inline-flex items-center justify-center transition-colors ${
              filterOpen || typeFilter !== 'all'
                ? 'border-zinc-500 bg-zinc-200 dark:bg-zinc-800'
                : 'border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#141417] hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="hidden sm:inline-flex h-9 px-4 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New project
          </button>
        </div>
      }
    >
      <input
        ref={iconInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
        onChange={(e) => void handleIconFileSelected(e)}
        className="sr-only"
        aria-hidden="true"
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-8 pt-6 pb-32 sm:py-8 space-y-5">
        {/* Heading + counts */}
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
              Projects
            </h2>
            <p className="text-xs text-zinc-500 mt-1 tabular-nums">
              {filtered.length} {filtered.length === 1 ? 'project' : 'projects'} · {ownerLabel}
            </p>
          </div>
          <div className="relative shrink-0">
            <select
              id="sort-projects"
              aria-label="Sort projects"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'updated' | 'name')}
              className="appearance-none h-9 pl-3.5 pr-8 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] text-xs font-medium cursor-pointer focus:outline-none focus:border-zinc-500"
            >
              <option value="updated">Recent</option>
              <option value="name">Name (A–Z)</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-500 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>

        {/* Expandable Search */}
        {(searchOpen || query) && (
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects by name, description, or type..."
              aria-label="Search projects"
              className="w-full h-11 pl-10 pr-10 rounded-2xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#141417] text-sm focus:outline-none focus:border-zinc-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Expandable Type Filter Chips */}
        {(filterOpen || typeFilter !== 'all') && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {ALL_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTypeFilter(t.value)}
                className={`h-8 px-3 rounded-full text-xs font-medium border transition-colors whitespace-nowrap ${
                  typeFilter === t.value
                    ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {iconError && (
          <div role="alert" className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs flex items-center justify-between gap-2">
            <span>{iconError}</span>
            <button type="button" onClick={() => setIconError(null)} aria-label="Dismiss error">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {creating && (
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#141417] rounded-2xl p-5 space-y-4"
          >
            <h3 className="font-display text-sm font-semibold">Create new project</h3>
            <div className="grid sm:grid-cols-3 gap-3.5">
              <div>
                <label htmlFor="new-proj-name" className="block text-xs font-medium mb-1">
                  Project name
                </label>
                <input
                  id="new-proj-name"
                  type="text"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Inventory Console"
                  className="w-full h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
                />
                {nameError && (
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">{nameError}</p>
                )}
              </div>
              <div>
                <label htmlFor="new-proj-type" className="block text-xs font-medium mb-1">
                  Project type
                </label>
                <select
                  id="new-proj-type"
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as ProjectType)}
                  className="w-full h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-sm"
                >
                  {ALL_TYPES.filter((t) => t.value !== 'all').map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-proj-desc" className="block text-xs font-medium mb-1">
                  Description
                </label>
                <input
                  id="new-proj-desc"
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Optional short summary"
                  className="w-full h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="h-9 px-4 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold"
              >
                Create &amp; open
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setNameError(null);
                }}
                className="h-9 px-4 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {projectsError && (
          <div role="alert" className="p-4 rounded-2xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-sm">
            {projectsError}
          </div>
        )}

        {projectsLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((n) => (
              <div key={n} className="h-20 rounded-2xl bg-zinc-100 dark:bg-zinc-900/70 animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl p-12 text-center space-y-3">
            <FolderKanban className="w-6 h-6 mx-auto text-zinc-400" />
            <h3 className="font-display text-base font-semibold">
              {query || typeFilter !== 'all' ? 'No matching projects' : 'No projects yet'}
            </h3>
            <p className="text-sm text-zinc-500 max-w-sm mx-auto">
              {query || typeFilter !== 'all'
                ? 'Try clearing your search or filter to see all applications.'
                : 'Create a new project or start from a template in the gallery.'}
            </p>
            <div className="pt-2 flex justify-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="h-9 px-4 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold"
              >
                Create project
              </button>
              <button
                type="button"
                onClick={() => navigate('/templates')}
                className="h-9 px-4 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs font-medium"
              >
                Browse templates
              </button>
            </div>
          </div>
        ) : (
          <div ref={menuContainerRef} className="space-y-1.5">
            {filtered.map((project) => {
              const pType = inferProjectType(project);
              const isMenuOpen = openMenuId === project.id;
              return (
                <div
                  key={project.id}
                  className="relative group flex items-center gap-3.5 sm:gap-4 p-2.5 sm:p-3 rounded-2xl hover:bg-zinc-100/80 dark:hover:bg-[#141417] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => navigate('/workspace', { projectId: project.id })}
                    className="flex items-center gap-3.5 sm:gap-4 flex-1 min-w-0 text-left"
                  >
                    <ProjectThumbnail project={project} size="md" />
                    <div className="min-w-0 flex-1 space-y-1">
                      {editingId === project.id ? (
                        <form
                          onClick={(e) => e.stopPropagation()}
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleRenameSubmit(project.id);
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            aria-label="Rename project"
                            className="h-8 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#09090b] text-sm w-44 sm:w-64"
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="h-8 px-3 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="h-8 px-2 text-xs text-zinc-500"
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <p className="font-display text-[15px] font-semibold tracking-tight truncate">
                          {project.name}
                        </p>
                      )}
                      <div className="flex items-center gap-1.5 text-xs text-zinc-500 truncate tabular-nums">
                        <span className="truncate">{ownerLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{formatRelativeDate(project.updatedAt)}</span>
                        <span className="hidden sm:inline" aria-hidden="true">·</span>
                        <span className="hidden sm:inline shrink-0">
                          {PROJECT_TYPE_LABELS[pType]}
                        </span>
                      </div>
                    </div>
                  </button>

                  {deletingId === project.id ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          void removeProject(project.id);
                          setDeletingId(null);
                        }}
                        className="h-8 px-3 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingId(null)}
                        className="h-8 px-2.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        aria-label={`Project options for ${project.name}`}
                        aria-expanded={isMenuOpen}
                        onClick={() => setOpenMenuId(isMenuOpen ? null : project.id)}
                        className="h-9 w-9 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 top-11 z-40 w-52 rounded-2xl border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-[#16161a] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.45)] p-1.5 text-xs"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              navigate('/workspace', { projectId: project.id });
                            }}
                            className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                          >
                            <TerminalSquare className="w-3.5 h-3.5 text-zinc-400" />
                            Open workspace
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              navigate('/editor', { projectId: project.id });
                            }}
                            className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                          >
                            <Code2 className="w-3.5 h-3.5 text-zinc-400" />
                            Edit code
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => triggerIconUpload(project.id)}
                            className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                          >
                            <ImagePlus className="w-3.5 h-3.5 text-zinc-400" />
                            Upload / change icon
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              setEditingId(project.id);
                              setEditName(project.name);
                            }}
                            className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                          >
                            <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                            Rename
                          </button>
                          <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              setDeletingId(project.id);
                            }}
                            className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-zinc-400" />
                            Delete project
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Mobile floating "+ New project" pill above bottom dock */}
      <button
        type="button"
        onClick={() => setCreating(true)}
        className="sm:hidden fixed bottom-20 left-1/2 -translate-x-1/2 z-30 h-11 px-5 rounded-full bg-[#141417]/92 dark:bg-[#1a1a1f]/92 border border-white/[0.14] text-[#fafafa] backdrop-blur-xl shadow-[0_14px_36px_-10px_rgba(0,0,0,0.65)] inline-flex items-center gap-2 text-xs font-semibold whitespace-nowrap"
      >
        <Plus className="w-4 h-4" />
        New project
      </button>
    </AppShell>
  );
}
