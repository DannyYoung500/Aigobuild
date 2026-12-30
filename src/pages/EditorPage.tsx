import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus2,
  Search,
  TerminalSquare,
  Trash2,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { CodeEditor } from '../components/CodeEditor';
import { PreviewPane } from '../components/PreviewPane';
import { ProviderLogo } from '../components/ProviderLogo';
import { useApp } from '../context/AppContext';
import {
  deleteProjectFile,
  listProjectFiles,
  saveProjectFiles,
  updateProjectMeta,
} from '../services/storage';
import type { ProjectFile } from '../types';
import { searchAcrossFiles } from '../utils/codeSearch';
import {
  analyzeProjectHealth,
  detectLanguage,
  encodeFileId,
  sanitizeFilePath,
} from '../utils/fileParser';
import { downloadProjectZip } from '../utils/zipExporter';

export function EditorPage() {
  const { user, authReady, projects, route, navigate, patchProjectLocal } = useApp();
  const projectId = route.projectId ?? projects[0]?.id ?? null;
  const project = projects.find((p) => p.id === projectId) ?? null;

  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const [showPreview, setShowPreview] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newPath, setNewPath] = useState('');
  const [pathError, setPathError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [sidebarMode, setSidebarMode] = useState<'files' | 'search'>('files');
  const [searchQuery, setSearchQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);

  useEffect(() => {
    if (!authReady || !projectId) return;
    let cancelled = false;
    void listProjectFiles(user?.uid ?? null, projectId).then((loaded) => {
      if (cancelled) return;
      setFiles(loaded);
      if (loaded[0]) {
        setActiveId(loaded[0].id);
        setOpenIds([loaded[0].id]);
      } else {
        setActiveId(null);
        setOpenIds([]);
      }
      setDirtyIds(new Set());
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, projectId, user?.uid]);

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeId) ?? null,
    [files, activeId]
  );
  const issues = useMemo(() => analyzeProjectHealth(files), [files]);

  const searchResults = useMemo(
    () => searchAcrossFiles(files, searchQuery, { caseSensitive }),
    [files, searchQuery, caseSensitive]
  );

  const openFile = (id: string) => {
    setActiveId(id);
    setOpenIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleChange = (content: string) => {
    if (!activeFile) return;
    setFiles((prev) => prev.map((f) => (f.id === activeFile.id ? { ...f, content } : f)));
    setDirtyIds((prev) => new Set(prev).add(activeFile.id));
  };

  const handleSave = async () => {
    if (!projectId || !activeFile) return;
    await saveProjectFiles(user?.uid ?? null, projectId, [activeFile]);
    setDirtyIds((prev) => {
      const next = new Set(prev);
      next.delete(activeFile.id);
      return next;
    });
    setReloadToken((n) => n + 1);
  };

  const handleAddFile = async (e: FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    const safe = sanitizeFilePath(newPath);
    if (!safe) {
      setPathError('Enter a valid relative file path.');
      return;
    }
    if (files.some((f) => f.path === safe)) {
      setPathError('File already exists.');
      return;
    }
    const created: ProjectFile = {
      id: encodeFileId(safe),
      path: safe,
      language: detectLanguage(safe),
      content: '',
      updatedAt: Date.now(),
    };
    const next = [...files, created].sort((a, b) => a.path.localeCompare(b.path));
    setFiles(next);
    openFile(created.id);
    setNewPath('');
    setAdding(false);
    setPathError(null);
    await saveProjectFiles(user?.uid ?? null, projectId, [created]);
    await updateProjectMeta(user?.uid ?? null, projectId, { fileCount: next.length });
    patchProjectLocal(projectId, { fileCount: next.length });
  };

  const handleDelete = async (file: ProjectFile) => {
    if (!projectId) return;
    await deleteProjectFile(user?.uid ?? null, projectId, file.id);
    const next = files.filter((f) => f.id !== file.id);
    setFiles(next);
    setOpenIds((prev) => prev.filter((id) => id !== file.id));
    if (activeId === file.id) setActiveId(next[0]?.id ?? null);
    await updateProjectMeta(user?.uid ?? null, projectId, { fileCount: next.length });
    patchProjectLocal(projectId, { fileCount: next.length });
  };

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full overflow-hidden flex flex-col bg-[#fafafa] dark:bg-[#09090b] text-[#09090b] dark:text-[#fafafa]">
      <header className="h-14 px-3 sm:px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/projects')}
            aria-label="Back to projects"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <BrandMark size={16} />
          <span className="text-sm font-medium truncate">{project?.name ?? 'Code Editor'}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={files.length === 0}
            onClick={() =>
              downloadProjectZip(
                project?.name ?? 'aigobuild-project',
                files.map((f) => ({ path: f.path, content: f.content }))
              )
            }
            aria-label="Download project ZIP"
            className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            ZIP
          </button>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="h-8 px-2.5 sm:px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap"
          >
            {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{showPreview ? 'Hide preview' : 'Show preview'}</span>
          </button>
          {projectId && (
            <button
              type="button"
              onClick={() => navigate('/workspace', { projectId })}
              className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <TerminalSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">AI Workspace</span>
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Sidebar: Explorer + Multi-file Search */}
        <aside className="w-60 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] hidden md:flex flex-col">
          <div className="h-10 px-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-zinc-200/70 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setSidebarMode('files')}
                aria-pressed={sidebarMode === 'files'}
                className={`h-6 px-2 rounded text-[11px] font-medium ${
                  sidebarMode === 'files'
                    ? 'bg-white dark:bg-zinc-700 text-[#09090b] dark:text-[#fafafa]'
                    : 'text-zinc-500'
                }`}
              >
                Files
              </button>
              <button
                type="button"
                onClick={() => setSidebarMode('search')}
                aria-pressed={sidebarMode === 'search'}
                className={`h-6 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 ${
                  sidebarMode === 'search'
                    ? 'bg-white dark:bg-zinc-700 text-[#09090b] dark:text-[#fafafa]'
                    : 'text-zinc-500'
                }`}
              >
                <Search className="w-3 h-3" />
                Search
              </button>
            </div>
            {sidebarMode === 'files' && (
              <button
                type="button"
                onClick={() => setAdding((v) => !v)}
                aria-label="New file"
                className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {sidebarMode === 'files' ? (
            <>
              {adding && (
                <form
                  onSubmit={(e) => void handleAddFile(e)}
                  className="p-2 border-b border-zinc-200 dark:border-zinc-800 space-y-1.5"
                >
                  <input
                    type="text"
                    value={newPath}
                    onChange={(e) => {
                      setNewPath(e.target.value);
                      setPathError(null);
                    }}
                    placeholder="path/file.js"
                    aria-label="New file path"
                    className="w-full h-8 px-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                    autoFocus
                  />
                  {pathError && <p className="text-[11px] text-zinc-500">{pathError}</p>}
                  <div className="flex gap-1">
                    <button
                      type="submit"
                      className="h-7 px-2.5 rounded bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-[11px]"
                    >
                      Create
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdding(false)}
                      className="h-7 px-2 text-[11px] text-zinc-500"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                {files.length === 0 ? (
                  <p className="text-xs text-zinc-500 p-2">No files yet.</p>
                ) : (
                  files.map((f) => (
                    <div
                      key={f.id}
                      className={`group flex items-center justify-between gap-1 rounded px-2 py-1.5 text-xs ${
                        activeId === f.id
                          ? 'bg-zinc-200 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa] font-medium'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openFile(f.id)}
                        className="min-w-0 flex-1 inline-flex items-center gap-2 font-mono truncate text-left"
                      >
                        {(() => {
                          const p = f.path.toLowerCase();
                          const logoId =
                            p.endsWith('.tsx') || p.endsWith('.jsx')
                              ? 'react'
                              : p.endsWith('.ts')
                              ? 'typescript'
                              : p.endsWith('.css')
                              ? 'tailwind'
                              : p.endsWith('.sql')
                              ? 'postgresql'
                              : p.endsWith('.mjs') || p.endsWith('.cjs') || p.endsWith('.js')
                              ? 'nodejs'
                              : null;
                          return logoId ? (
                            <ProviderLogo providerId={logoId} size={13} bare />
                          ) : (
                            <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-60" />
                          );
                        })()}
                        <span className="truncate">{f.path}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(f)}
                        aria-label={`Delete ${f.path}`}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-zinc-300/60 dark:hover:bg-zinc-700"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="p-2 border-b border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Find across files…"
                    aria-label="Search across project files"
                    className="w-full h-8 pl-8 pr-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-xs"
                    autoFocus
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-zinc-500 px-0.5">
                  <button
                    type="button"
                    onClick={() => setCaseSensitive((v) => !v)}
                    aria-pressed={caseSensitive}
                    className={`px-1.5 py-0.5 rounded border font-mono ${
                      caseSensitive
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-200 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    Aa
                  </button>
                  <span className="tabular-nums">
                    {searchQuery.trim()
                      ? `${searchResults.totalMatches} match${searchResults.totalMatches === 1 ? '' : 'es'}`
                      : `${files.length} files`}
                  </span>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {searchQuery.trim() && searchResults.results.length === 0 && (
                  <p className="text-xs text-zinc-500 p-2">No matches found.</p>
                )}
                {searchResults.results.map((res) => (
                  <div key={res.fileId} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => openFile(res.fileId)}
                      className="w-full text-left font-mono text-[11px] font-medium px-1.5 py-0.5 truncate hover:underline"
                    >
                      {res.path}
                    </button>
                    {res.matches.map((m, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => openFile(res.fileId)}
                        className="w-full text-left px-2 py-1 rounded hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-[10px] font-mono flex items-start gap-2"
                      >
                        <span className="text-zinc-400 shrink-0 tabular-nums">L{m.line}</span>
                        <span className="text-zinc-600 dark:text-zinc-300 truncate">{m.preview}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Editor Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {openIds.length > 0 && (
            <div className="h-9 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] flex items-center overflow-x-auto shrink-0">
              {openIds.map((id) => {
                const file = files.find((f) => f.id === id);
                if (!file) return null;
                return (
                  <div
                    key={id}
                    className={`h-full flex items-center border-r border-zinc-200 dark:border-zinc-800 ${
                      activeId === id
                        ? 'bg-white dark:bg-[#0b0b0d] text-[#09090b] dark:text-[#fafafa]'
                        : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveId(id)}
                      className="h-full pl-3 pr-1.5 text-xs font-mono whitespace-nowrap"
                    >
                      {file.path.split('/').pop()}
                      {dirtyIds.has(id) ? ' *' : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenIds((prev) => prev.filter((x) => x !== id));
                        if (activeId === id) {
                          setActiveId(openIds.find((x) => x !== id) ?? null);
                        }
                      }}
                      aria-label={`Close ${file.path}`}
                      className="pr-2 pl-0.5 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex-1 min-h-0">
            <CodeEditor
              file={activeFile}
              isDirty={activeFile ? dirtyIds.has(activeFile.id) : false}
              onChange={handleChange}
              onSave={() => void handleSave()}
            />
          </div>
        </div>

        {/* Inline Live Preview (responsive desktop & mobile toggle) */}
        {showPreview && (
          <div className="fixed inset-0 top-14 z-30 lg:static lg:z-auto w-full lg:w-[42%] border-l border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#09090b]">
            <PreviewPane files={files} issues={issues} reloadToken={reloadToken} />
          </div>
        )}
      </div>
    </div>
  );
}
