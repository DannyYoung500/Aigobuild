import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  Code2,
  Download,
  Eye,
  Figma,
  FileCode2,
  FilePlus2,
  FolderOpen,
  HardDrive,
  History,
  Loader2,
  MessageSquare,
  Rocket,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { GuidedQuestionFlow } from '../components/GuidedQuestionFlow';
import { CodeEditor } from '../components/CodeEditor';
import { PreviewPane } from '../components/PreviewPane';
import { ProjectThumbnail } from '../components/ProjectThumbnail';
import { WorkspaceConnectorSelector } from '../components/WorkspaceConnectorSelector';
import {
  DrivePickerModal,
  FigmaImportModal,
  SnapshotsModal,
  SyncDeployModal,
} from '../components/WorkspaceModals';
import { useApp } from '../context/AppContext';
import {
  checkAiHealth,
  generateProjectTitle,
  streamAiChat,
  type ToolContextItem,
} from '../services/aiClient';
import {
  deleteProjectFile,
  listProjectFiles,
  listProjectMessages,
  saveProjectFiles,
  saveProjectMessage,
  updateProjectMeta,
} from '../services/storage';
import type { AiMode, ProjectFile, ProjectMessage, PromptAttachment, ReasoningLevel } from '../types';
import {
  analyzeProjectHealth,
  detectLanguage,
  encodeFileId,
  extractClarificationQuestions,
  mergeFilesIntoProject,
  parseAiBuildResponse,
  sanitizeFilePath,
} from '../utils/fileParser';
import {
  deleteProjectSnapshot,
  listProjectSnapshots,
  restoreFilesFromSnapshot,
  saveProjectSnapshot,
  type ProjectSnapshot,
} from '../utils/snapshots';

type RightTab = 'preview' | 'code' | 'files';
type MobilePane = 'chat' | 'code' | 'preview';

export function WorkspacePage() {
  const {
    user,
    authReady,
    activeWorkspaceId,
    projects,
    preferences,
    route,
    navigate,
    clearPendingPrompt,
    createNewProject,
    renameProject,
    patchProjectLocal,
  } = useApp();

  const [activeProjectId, setActiveProjectId] = useState<string | null>(route.projectId);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [messages, setMessages] = useState<ProjectMessage[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [dirtyFileIds, setDirtyFileIds] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<AiMode>(route.pendingMode ?? preferences.defaultMode);
  const [reasoning, setReasoning] = useState<ReasoningLevel>(preferences.defaultReasoning);
  const [rightTab, setRightTab] = useState<RightTab>('preview');
  const [mobilePane, setMobilePane] = useState<MobilePane>('chat');
  const [composer, setComposer] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [addingFile, setAddingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [previewReloadToken, setPreviewReloadToken] = useState(0);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>([]);
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [showDrivePicker, setShowDrivePicker] = useState(false);
  const [showFigmaImport, setShowFigmaImport] = useState(false);
  const [showSyncDeploy, setShowSyncDeploy] = useState(false);
  const [queuedAttachments, setQueuedAttachments] = useState<PromptAttachment[]>([]);
  const [selectedConnectorIds, setSelectedConnectorIds] = useState<string[]>([]);
  const [queuedToolContext, setQueuedToolContext] = useState<ToolContextItem[]>([]);
  const [guidedQuestions, setGuidedQuestions] = useState<string[] | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const pendingSentRef = useRef(false);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  // Check server AI configuration status honestly
  useEffect(() => {
    void checkAiHealth()
      .then((res) => setAiConfigured(res.aiConfigured))
      .catch(() => setAiConfigured(null));
  }, []);

  // Sync activeProjectId from URL route
  useEffect(() => {
    if (route.projectId) {
      setActiveProjectId(route.projectId);
    } else if (!activeProjectId && projects.length > 0) {
      setActiveProjectId(projects[0].id);
    }
  }, [route.projectId, projects, activeProjectId]);

  // Sync mode from active project when switching projects without a pending dashboard launch
  useEffect(() => {
    if (!route.pendingMode && activeProject?.mode) {
      setMode(activeProject.mode);
    }
  }, [activeProject?.id, activeProject?.mode, route.pendingMode]);

  // Load files and messages when active project changes
  useEffect(() => {
    if (!authReady || !activeProjectId) {
      setFiles([]);
      setMessages([]);
      setSelectedFileId(null);
      return;
    }

    let cancelled = false;
    setLoadingProject(true);
    Promise.all([
      listProjectFiles(user?.uid ?? null, activeProjectId),
      listProjectMessages(user?.uid ?? null, activeProjectId),
    ])
      .then(([loadedFiles, loadedMsgs]) => {
        if (cancelled) return;
        setFiles(loadedFiles);
        setMessages(loadedMsgs);
        setDirtyFileIds(new Set());
        setSelectedFileId((prev) =>
          prev && loadedFiles.some((f) => f.id === prev)
            ? prev
            : loadedFiles[0]?.id ?? null
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setAiError(err instanceof Error ? err.message : 'Failed to load workspace data.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingProject(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, activeProjectId, user?.uid]);

  useEffect(() => {
    setSnapshots(activeProjectId ? listProjectSnapshots(activeProjectId) : []);
  }, [activeProjectId]);

  // Scroll chat to bottom during updates
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messages.length, streamingText]);

  const issues = useMemo(() => analyzeProjectHealth(files), [files]);
  const selectedFile = useMemo(
    () => files.find((f) => f.id === selectedFileId) ?? null,
    [files, selectedFileId]
  );

  const ensureProject = useCallback(async (): Promise<string> => {
    if (activeProjectId) return activeProjectId;
    const { project } = await createNewProject({
      name: 'Untitled Project',
      description: 'Created from workspace.',
      mode,
    });
    setActiveProjectId(project.id);
    window.history.replaceState({}, '', `/workspace?project=${encodeURIComponent(project.id)}`);
    return project.id;
  }, [activeProjectId, createNewProject, mode]);

  const sendPrompt = useCallback(
    async (
      rawPrompt: string,
      overrideMode?: AiMode,
      attachments: PromptAttachment[] = [],
      toolContext: ToolContextItem[] = []
    ) => {
      const text = rawPrompt.trim();
      if (!text || streaming) return;

      const targetMode = overrideMode ?? mode;
      if (overrideMode) setMode(overrideMode);

      setAiError(null);
      setComposer('');

      let projectId: string;
      try {
        projectId = await ensureProject();
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Could not initialize project.');
        return;
      }

      const contextNotes: string[] = [];
      if (attachments.length > 0) {
        contextNotes.push(`Attached: ${attachments.map((a) => a.name).join(', ')}`);
      }
      if (toolContext.length > 0) {
        contextNotes.push(`Tools: ${toolContext.map((t) => t.label).join(', ')}`);
      }
      const displayContent =
        contextNotes.length > 0 ? `${text}\n\n${contextNotes.join(' · ')}` : text;

      const userMsg = await saveProjectMessage(user?.uid ?? null, projectId, {
        role: 'user',
        mode: targetMode,
        content: displayContent,
        filePaths: [],
      });

      const history = [...messages, userMsg];
      setMessages(history);
      setStreaming(true);
      setStreamingText('');

      // Optionally generate a clean title on the very first message
      if (messages.length === 0 && activeProject?.name === 'Untitled Project') {
        void generateProjectTitle(text).then((generated) => {
          if (generated) {
            void renameProject(projectId, generated);
          }
        });
      }

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const rawResponse = await streamAiChat({
          mode: targetMode,
          reasoning,
          projectName: activeProject?.name ?? 'Untitled Project',
          projectId,
          workspaceId: activeWorkspaceId,
          selectedConnectorIds: selectedConnectorIds.length > 0 ? selectedConnectorIds : undefined,
          toolContext,
          messages: history.map((m) => ({ role: m.role, content: m.content })),
          files,
          attachments,
          signal: controller.signal,
          onDelta: (chunk) => {
            setStreamingText((prev) => prev + chunk);
          },
        });

        let savedPaths: string[] = [];
        let assistantContent = rawResponse.trim();

        if (targetMode === 'build') {
          const parsed = parseAiBuildResponse(rawResponse);
          assistantContent = parsed.summary || rawResponse.trim();
          if (parsed.files.length > 0) {
            if (files.length > 0) {
              setSnapshots(saveProjectSnapshot(projectId, 'Before AI build', files));
            }
            const merged = mergeFilesIntoProject(files, parsed.files);
            setFiles(merged);
            savedPaths = parsed.files.map((f) => f.path);
            await saveProjectFiles(user?.uid ?? null, projectId, merged);

            const health = analyzeProjectHealth(merged);
            const hasErrors = health.some((h) => h.severity === 'error');
            const nextStatus = hasErrors ? 'error' : 'ready';
            await updateProjectMeta(user?.uid ?? null, projectId, {
              fileCount: merged.length,
              mode: targetMode,
              status: nextStatus,
            });
            patchProjectLocal(projectId, {
              fileCount: merged.length,
              mode: targetMode,
              status: nextStatus,
            });

            const firstNew = merged.find((f) => f.path === savedPaths[0]);
            if (firstNew) setSelectedFileId(firstNew.id);
            if (preferences.autoPreview) {
              setRightTab('preview');
              setPreviewReloadToken((n) => n + 1);
            }
          }
        } else {
          await updateProjectMeta(user?.uid ?? null, projectId, { mode: targetMode });
          patchProjectLocal(projectId, { mode: targetMode });
        }

        const assistantMsg = await saveProjectMessage(user?.uid ?? null, projectId, {
          role: 'assistant',
          mode: targetMode,
          content: assistantContent || 'No response text was returned by the model.',
          filePaths: savedPaths,
        });
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        if (controller.signal.aborted) {
          const stoppedMsg = await saveProjectMessage(user?.uid ?? null, projectId, {
            role: 'assistant',
            mode: targetMode,
            content: 'Generation stopped before completion.',
            filePaths: [],
          });
          setMessages((prev) => [...prev, stoppedMsg]);
        } else {
          const message = err instanceof Error ? err.message : 'AI request failed.';
          setAiError(message);
          const errMsg = await saveProjectMessage(user?.uid ?? null, projectId, {
            role: 'assistant',
            mode: targetMode,
            content: message,
            filePaths: [],
            errorMessage: message,
          });
          setMessages((prev) => [...prev, errMsg]);
        }
      } finally {
        setStreaming(false);
        setStreamingText('');
        abortRef.current = null;
      }
    },
    [
      activeProject?.name,
      activeWorkspaceId,
      ensureProject,
      files,
      messages,
      mode,
      patchProjectLocal,
      preferences.autoPreview,
      reasoning,
      renameProject,
      selectedConnectorIds,
      streaming,
      user?.uid,
    ]
  );

  // Auto-dispatch prompt launched from Landing Hero or Dashboard composer
  useEffect(() => {
    if (route.pendingPrompt && !pendingSentRef.current && authReady && activeProjectId && !loadingProject) {
      pendingSentRef.current = true;
      const p = route.pendingPrompt;
      const m = route.pendingMode ?? mode;
      const atts = route.pendingAttachments ?? [];
      clearPendingPrompt();
      void sendPrompt(p, m, atts);
    }
  }, [
    route.pendingPrompt,
    route.pendingMode,
    route.pendingAttachments,
    authReady,
    activeProjectId,
    loadingProject,
    mode,
    clearPendingPrompt,
    sendPrompt,
  ]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const atts = queuedAttachments;
    const tools = queuedToolContext;
    setQueuedAttachments([]);
    setQueuedToolContext([]);
    void sendPrompt(composer, undefined, atts, tools);
  };

  const handleSaveSnapshot = (label: string) => {
    if (!activeProjectId || files.length === 0) return;
    setSnapshots(saveProjectSnapshot(activeProjectId, label, files));
  };

  const handleRestoreSnapshot = async (snapshot: ProjectSnapshot) => {
    if (!activeProjectId) return;
    if (files.length > 0) {
      saveProjectSnapshot(activeProjectId, 'Before rollback', files);
    }
    const restored = restoreFilesFromSnapshot(snapshot);
    setFiles(restored);
    setDirtyFileIds(new Set());
    setSelectedFileId(restored[0]?.id ?? null);
    await saveProjectFiles(user?.uid ?? null, activeProjectId, restored);
    await updateProjectMeta(user?.uid ?? null, activeProjectId, {
      fileCount: restored.length,
      status: restored.some((f) => f.path === 'index.html') ? 'ready' : 'draft',
    });
    patchProjectLocal(activeProjectId, { fileCount: restored.length });
    setSnapshots(listProjectSnapshots(activeProjectId));
    setPreviewReloadToken((n) => n + 1);
    setShowSnapshots(false);
  };

  const handleDeleteSnapshot = (snapshotId: string) => {
    if (!activeProjectId) return;
    setSnapshots(deleteProjectSnapshot(activeProjectId, snapshotId));
  };

  const handleFixPreviewErrors = (errorSummary: string) => {
    if (streaming || !errorSummary.trim()) return;
    const prompt = `Fix the following errors detected in the live preview and project files:\n\n${errorSummary}\n\nReturn the corrected complete files.`;
    setMobilePane('chat');
    void sendPrompt(prompt, 'build');
  };

  const handleFileChange = (nextContent: string) => {
    if (!selectedFile) return;
    setFiles((prev) =>
      prev.map((f) => (f.id === selectedFile.id ? { ...f, content: nextContent } : f))
    );
    setDirtyFileIds((prev) => {
      const next = new Set(prev);
      next.add(selectedFile.id);
      return next;
    });
  };

  const handleSaveFile = async () => {
    if (!activeProjectId || !selectedFile) return;
    await saveProjectFiles(user?.uid ?? null, activeProjectId, [selectedFile]);
    setDirtyFileIds((prev) => {
      const next = new Set(prev);
      next.delete(selectedFile.id);
      return next;
    });
    const health = analyzeProjectHealth(files);
    const nextStatus = health.some((h) => h.severity === 'error')
      ? 'error'
      : files.some((f) => f.path === 'index.html')
      ? 'ready'
      : 'draft';
    await updateProjectMeta(user?.uid ?? null, activeProjectId, {
      fileCount: files.length,
      status: nextStatus,
    });
    patchProjectLocal(activeProjectId, { fileCount: files.length, status: nextStatus });
    if (preferences.autoPreview) setPreviewReloadToken((n) => n + 1);
  };

  const handleCreateFile = async (e: FormEvent) => {
    e.preventDefault();
    const safe = sanitizeFilePath(newFilePath);
    if (!safe) {
      setFileError('Use a valid relative path such as styles.css or src/helper.js.');
      return;
    }
    if (files.some((f) => f.path === safe)) {
      setFileError('A file with that path already exists.');
      return;
    }
    const projectId = await ensureProject();
    const newFile: ProjectFile = {
      id: encodeFileId(safe),
      path: safe,
      language: detectLanguage(safe),
      content: '',
      updatedAt: Date.now(),
    };
    const nextFiles = [...files, newFile].sort((a, b) => a.path.localeCompare(b.path));
    setFiles(nextFiles);
    setSelectedFileId(newFile.id);
    setNewFilePath('');
    setAddingFile(false);
    setFileError(null);
    await saveProjectFiles(user?.uid ?? null, projectId, [newFile]);
    await updateProjectMeta(user?.uid ?? null, projectId, { fileCount: nextFiles.length });
    patchProjectLocal(projectId, { fileCount: nextFiles.length });
    setRightTab('code');
  };

  const handleDeleteFile = async (file: ProjectFile) => {
    if (!activeProjectId) return;
    await deleteProjectFile(user?.uid ?? null, activeProjectId, file.id);
    const nextFiles = files.filter((f) => f.id !== file.id);
    setFiles(nextFiles);
    if (selectedFileId === file.id) {
      setSelectedFileId(nextFiles[0]?.id ?? null);
    }
    await updateProjectMeta(user?.uid ?? null, activeProjectId, { fileCount: nextFiles.length });
    patchProjectLocal(activeProjectId, { fileCount: nextFiles.length });
  };

  const handleExportProject = () => {
    const payload = {
      name: activeProject?.name ?? 'Untitled Project',
      exportedAt: new Date().toISOString(),
      files: files.map((f) => ({ path: f.path, content: f.content })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activeProject?.name ?? 'aigobuild-project').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTitleSave = async () => {
    const clean = titleDraft.trim();
    setEditingTitle(false);
    if (!activeProjectId || !clean || clean === activeProject?.name) return;
    await renameProject(activeProjectId, clean);
  };

  const lastUserPrompt = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') return messages[i].content;
    }
    return null;
  }, [messages]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#fafafa] dark:bg-[#09090b] text-[#09090b] dark:text-[#fafafa]">
      {/* Full-screen Workspace Top Bar */}
      <header className="h-14 px-3 sm:px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            aria-label="Back to dashboard"
            className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <BrandMark size={16} />
          <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">/</span>
          {activeProject && <ProjectThumbnail project={activeProject} size="xs" />}
          {editingTitle ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleTitleSave();
              }}
            >
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void handleTitleSave()}
                autoFocus
                aria-label="Project title"
                className="h-7 px-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-medium w-40 sm:w-56"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTitleDraft(activeProject?.name ?? 'Untitled Project');
                setEditingTitle(true);
              }}
              className="text-sm font-medium truncate max-w-[140px] sm:max-w-[260px] hover:underline underline-offset-4"
            >
              {activeProject?.name ?? 'New Workspace'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Workspace mode"
            className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
          >
            {(['plan', 'build'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={`h-7 px-2.5 sm:px-3 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  mode === m
                    ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                    : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSnapshots(true)}
            disabled={!activeProjectId}
            aria-label="Version history and snapshots"
            className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 whitespace-nowrap"
          >
            <History className="w-3.5 h-3.5" />
            History
            {snapshots.length > 0 && (
              <span className="text-[10px] font-mono text-zinc-500">{snapshots.length}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowSyncDeploy(true)}
            disabled={files.length === 0}
            aria-label="Sync to GitHub or deploy to Vercel"
            className="hidden md:inline-flex h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 whitespace-nowrap"
          >
            <Rocket className="w-3.5 h-3.5" />
            Deploy
          </button>
          <button
            type="button"
            onClick={() => activeProjectId && navigate('/editor', { projectId: activeProjectId })}
            disabled={!activeProjectId}
            aria-label="Open full code editor"
            className="hidden lg:inline-flex h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" />
            Editor
          </button>
          <button
            type="button"
            onClick={handleExportProject}
            disabled={files.length === 0}
            aria-label="Export project files"
            className="hidden xl:inline-flex h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
        </div>
      </header>

      {/* Mobile Pane Switcher */}
      <div className="lg:hidden grid grid-cols-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] shrink-0">
        {([
          { id: 'chat', label: 'Chat', icon: MessageSquare },
          { id: 'code', label: 'Code', icon: Code2 },
          { id: 'preview', label: 'Preview', icon: Eye },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobilePane(tab.id)}
              className={`h-10 text-xs font-medium inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                mobilePane === tab.id
                  ? 'border-[#09090b] dark:border-[#fafafa] text-[#09090b] dark:text-[#fafafa]'
                  : 'border-transparent text-zinc-500'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Split-Pane Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT PANE: AI Chat */}
        <section
          aria-label="AI Assistant Chat"
          className={`w-full lg:w-[42%] lg:min-w-[360px] lg:max-w-[580px] border-r border-zinc-200 dark:border-zinc-800 flex flex-col bg-white dark:bg-[#0d0d10] ${
            mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {aiConfigured === false && (
            <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                GEMINI_API_KEY is not configured on the server yet. Add it in <strong>Settings &gt; Secrets</strong> to generate live responses. You can still edit templates and files directly.
              </span>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-5 space-y-5">
            {loadingProject ? (
              <div className="space-y-3">
                <div className="h-16 rounded-xl bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
                <div className="h-24 rounded-xl bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
              </div>
            ) : messages.length === 0 && !streaming ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto py-12 space-y-4">
                <BrandMark size={28} />
                <div className="space-y-1.5">
                  <h2 className="font-display text-lg font-semibold tracking-tight">
                    {mode === 'plan' ? 'Plan your application' : 'Build with Gemini'}
                  </h2>
                  <p className="text-xs text-zinc-500 leading-relaxed">
                    {mode === 'plan'
                      ? 'Describe your idea. AigoBuild will ask clarifying questions when needed and propose a clean file architecture.'
                      : 'Describe what to create or update. Generated source files write directly into your workspace and preview live.'}
                  </p>
                </div>
                <div className="w-full space-y-2 pt-2">
                  {[
                    'Plan a minimalist budget tracker with monthly categories',
                    'Build a working Pomodoro timer with session history',
                    'Build a monochrome pricing page with monthly/annual toggle',
                  ].map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => setComposer(example)}
                      className="w-full text-left text-xs px-3.5 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 text-zinc-600 dark:text-zinc-400 transition-colors"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const questions =
                  !isUser && msg.mode === 'plan' ? extractClarificationQuestions(msg.content) : [];
                const canApprovePlan =
                  !isUser && msg.mode === 'plan' && !msg.errorMessage && idx === messages.length - 1;

                return (
                  <article key={msg.id} className={isUser ? 'flex justify-end' : 'space-y-2'}>
                    {isUser ? (
                      <div className="max-w-[88%] rounded-2xl bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                          <span className="font-medium text-[#09090b] dark:text-zinc-200">AigoBuild</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{msg.mode} mode</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        {msg.errorMessage ? (
                          <div className="p-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs space-y-2">
                            <div className="flex items-start gap-2">
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span className="leading-relaxed break-words">{msg.errorMessage}</span>
                            </div>
                            {lastUserPrompt && (
                              <button
                                type="button"
                                onClick={() => void sendPrompt(lastUserPrompt, msg.mode)}
                                className="inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-4"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Retry request
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="aigo-prose text-zinc-800 dark:text-zinc-200">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                          </div>
                        )}

                        {msg.filePaths.length > 0 && (
                          <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-200 dark:divide-zinc-800 bg-zinc-50 dark:bg-[#111113]">
                            {msg.filePaths.map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() => {
                                  const match = files.find((f) => f.path === p);
                                  if (match) setSelectedFileId(match.id);
                                  setRightTab('code');
                                  setMobilePane('code');
                                }}
                                className="w-full px-3 py-2 flex items-center justify-between text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors"
                              >
                                <span className="inline-flex items-center gap-2 font-mono">
                                  <FileCode2 className="w-3.5 h-3.5 text-zinc-500" />
                                  {p}
                                </span>
                                <span className="text-zinc-500">Open</span>
                              </button>
                            ))}
                          </div>
                        )}

                        {questions.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setGuidedQuestions(questions)}
                            className="mt-2 inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-300 bg-zinc-100 px-4 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                          >
                            Answer {questions.length} question{questions.length === 1 ? '' : 's'}
                            <span aria-hidden="true">→</span>
                          </button>
                        )}

                        {canApprovePlan && (
                          <button
                            type="button"
                            onClick={() =>
                              void sendPrompt(
                                'Approved. Build the complete application now according to this plan.',
                                'build'
                              )
                            }
                            className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium hover:opacity-90 transition-opacity"
                          >
                            Approve plan &amp; build files
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}

            {streaming && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>{mode === 'build' ? 'Generating files...' : 'Thinking...'}</span>
                </div>
                {streamingText && (
                  <div className="aigo-prose text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap text-sm">
                    {mode === 'build' ? parseAiBuildResponse(streamingText).summary || 'Writing source files...' : streamingText}
                  </div>
                )}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Chat Composer */}
          <form
            onSubmit={handleSubmit}
            className="p-3 sm:p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] shrink-0 space-y-2"
          >
            {aiError && (
              <p role="alert" className="text-xs text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{aiError}</span>
              </p>
            )}
            <div className="border border-zinc-300 dark:border-zinc-700 rounded-xl bg-zinc-50 dark:bg-[#111113] p-2.5 flex flex-col gap-2">
              {(queuedAttachments.length > 0 || queuedToolContext.length > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {queuedAttachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 max-w-[200px]"
                    >
                      <span className="truncate">{att.name}</span>
                      <button
                        type="button"
                        onClick={() => setQueuedAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                        aria-label={`Remove ${att.name}`}
                        className="text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  {queuedToolContext.map((item, idx) => (
                    <span
                      key={`${item.provider}-${idx}`}
                      className="inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 max-w-[220px]"
                      title={item.summary}
                    >
                      <span className="truncate">{item.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setQueuedToolContext((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${item.label}`}
                        className="text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <label htmlFor="workspace-prompt" className="sr-only">
                Message AigoBuild
              </label>
              <textarea
                id="workspace-prompt"
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    const atts = queuedAttachments;
                    const tools = queuedToolContext;
                    setQueuedAttachments([]);
                    setQueuedToolContext([]);
                    void sendPrompt(composer, undefined, atts, tools);
                  }
                }}
                rows={2}
                placeholder={
                  mode === 'plan'
                    ? 'Ask questions or describe the architecture to plan...'
                    : 'Describe what to build or modify in the project files...'
                }
                className="w-full bg-transparent text-sm leading-relaxed resize-none outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-600"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <select
                    aria-label="Reasoning depth"
                    value={reasoning}
                    onChange={(e) => setReasoning(e.target.value as ReasoningLevel)}
                    className="h-8 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-700 dark:text-zinc-300"
                  >
                    <option value="low" className="bg-white dark:bg-zinc-900">Fast</option>
                    <option value="medium" className="bg-white dark:bg-zinc-900">Balanced</option>
                    <option value="high" className="bg-white dark:bg-zinc-900">Deep</option>
                  </select>
                  <WorkspaceConnectorSelector
                    workspaceId={activeWorkspaceId}
                    projectId={activeProjectId}
                    selectedConnectorIds={selectedConnectorIds}
                    onChangeSelectedIds={setSelectedConnectorIds}
                    onAttachToolContext={(item) =>
                      setQueuedToolContext((prev) => [...prev, item])
                    }
                    onOpenDrivePicker={() => setShowDrivePicker(true)}
                    onOpenIntegrations={() => navigate('/integrations')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowDrivePicker(true)}
                    title="Attach from Google Drive"
                    aria-label="Attach from Google Drive"
                    className="h-8 w-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 inline-flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFigmaImport(true)}
                    title="Import Figma reference"
                    aria-label="Import Figma reference"
                    className="h-8 w-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 inline-flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <Figma className="w-3.5 h-3.5" />
                  </button>
                </div>
                {streaming ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    aria-label="Stop generation"
                    className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!composer.trim()}
                    aria-label="Send message"
                    className="h-8 w-8 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] inline-flex items-center justify-center disabled:opacity-35 transition-opacity"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </form>
        </section>

        {/* RIGHT PANE: Preview / Code / Files Workbench */}
        <section
          aria-label="Code and preview workbench"
          className={`flex-1 min-w-0 flex flex-col ${
            mobilePane === 'chat' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Desktop tab bar */}
          <div className="hidden lg:flex h-10 px-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] items-center justify-between shrink-0">
            <div role="tablist" aria-label="Workbench view" className="flex items-center gap-1">
              {([
                { id: 'preview', label: 'Preview', icon: Eye },
                { id: 'code', label: 'Code', icon: Code2 },
                { id: 'files', label: `Files (${files.length})`, icon: FolderOpen },
              ] as const).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={rightTab === tab.id}
                    onClick={() => setRightTab(tab.id)}
                    className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      rightTab === tab.id
                        ? 'bg-zinc-200/80 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]'
                        : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              {files.length} {files.length === 1 ? 'file' : 'files'}
              {dirtyFileIds.size > 0 ? ` · ${dirtyFileIds.size} unsaved` : ''}
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            {/* Show preview when desktop tab is preview OR mobile pane is preview */}
            {(mobilePane === 'preview' || rightTab === 'preview') && (
              <div className={`h-full ${mobilePane === 'preview' ? 'block' : 'hidden lg:block'} ${rightTab === 'preview' ? 'lg:block' : 'lg:hidden'}`}>
                <PreviewPane
                  files={files}
                  entryFile={activeProject?.entryFile ?? 'index.html'}
                  issues={issues}
                  reloadToken={previewReloadToken}
                  onFixWithAi={handleFixPreviewErrors}
                  fixingBusy={streaming}
                />
              </div>
            )}

            {/* Show code editor */}
            {(mobilePane === 'code' || rightTab === 'code') && (
              <div className={`h-full flex ${mobilePane === 'code' ? 'flex' : 'hidden lg:flex'} ${rightTab === 'code' ? 'lg:flex' : 'lg:hidden'}`}>
                <div className="hidden sm:flex flex-col w-48 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] overflow-y-auto p-2 space-y-0.5">
                  {files.length === 0 ? (
                    <p className="text-[11px] text-zinc-500 p-2">No files yet.</p>
                  ) : (
                    files.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSelectedFileId(f.id)}
                        className={`w-full px-2 py-1.5 rounded text-left text-xs font-mono truncate transition-colors ${
                          selectedFileId === f.id
                            ? 'bg-zinc-200 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa] font-medium'
                            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                        }`}
                      >
                        {f.path}
                        {dirtyFileIds.has(f.id) ? ' *' : ''}
                      </button>
                    ))
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <CodeEditor
                    file={selectedFile}
                    isDirty={selectedFile ? dirtyFileIds.has(selectedFile.id) : false}
                    onChange={handleFileChange}
                    onSave={() => void handleSaveFile()}
                  />
                </div>
              </div>
            )}

            {/* Files explorer view */}
            {rightTab === 'files' && (
              <div className="hidden lg:flex flex-col h-full bg-white dark:bg-[#0b0b0d] p-6 overflow-y-auto space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-sm font-semibold">Project files</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">Create, inspect, or remove source files in this project.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddingFile((v) => !v)}
                    className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    New file
                  </button>
                </div>

                {addingFile && (
                  <form onSubmit={(e) => void handleCreateFile(e)} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={newFilePath}
                      onChange={(e) => {
                        setNewFilePath(e.target.value);
                        if (fileError) setFileError(null);
                      }}
                      placeholder="e.g. app.js or styles.css"
                      aria-label="New file path"
                      className="h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono flex-1 min-w-[200px]"
                    />
                    <button type="submit" className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium">
                      Add file
                    </button>
                    <button type="button" onClick={() => setAddingFile(false)} className="h-9 px-3 text-xs text-zinc-500">
                      Cancel
                    </button>
                    {fileError && <p className="w-full text-xs text-zinc-600 dark:text-zinc-300">{fileError}</p>}
                  </form>
                )}

                {files.length === 0 ? (
                  <div className="border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl p-10 text-center text-xs text-zinc-500">
                    No files in this project yet. Switch to Build mode or add a file manually.
                  </div>
                ) : (
                  <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-200 dark:divide-zinc-800">
                    {files.map((f) => (
                      <div key={f.id} className="px-4 py-3 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFileId(f.id);
                            setRightTab('code');
                          }}
                          className="min-w-0 flex items-center gap-2.5 text-left"
                        >
                          <FileCode2 className="w-4 h-4 text-zinc-400 shrink-0" />
                          <span className="font-mono text-xs font-medium truncate">{f.path}</span>
                          <span className="text-[11px] text-zinc-500 shrink-0">{f.language}</span>
                        </button>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[11px] text-zinc-500 tabular-nums">{f.content.length} chars</span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteFile(f)}
                            aria-label={`Delete ${f.path}`}
                            className="p-1.5 rounded text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {showSnapshots && (
        <SnapshotsModal
          snapshots={snapshots}
          hasFiles={files.length > 0}
          onSaveSnapshot={handleSaveSnapshot}
          onRestore={(snap) => void handleRestoreSnapshot(snap)}
          onDelete={handleDeleteSnapshot}
          onClose={() => setShowSnapshots(false)}
        />
      )}
      {showDrivePicker && (
        <DrivePickerModal
          onAttach={(att) => setQueuedAttachments((prev) => [...prev.filter((a) => a.id !== att.id), att])}
          onClose={() => setShowDrivePicker(false)}
        />
      )}
      {showFigmaImport && (
        <FigmaImportModal
          workspaceId={activeWorkspaceId}
          onAttach={(att) => setQueuedAttachments((prev) => [...prev.filter((a) => a.id !== att.id), att])}
          onOpenIntegrations={() => {
            setShowFigmaImport(false);
            navigate('/integrations');
          }}
          onClose={() => setShowFigmaImport(false)}
        />
      )}
      {showSyncDeploy && (
        <SyncDeployModal
          workspaceId={activeWorkspaceId}
          projectId={activeProjectId}
          projectName={activeProject?.name ?? 'Untitled Project'}
          files={files}
          onOpenIntegrations={() => {
            setShowSyncDeploy(false);
            navigate('/integrations');
          }}
          onClose={() => setShowSyncDeploy(false)}
        />
      )}
      {guidedQuestions && (
        <GuidedQuestionFlow
          questions={guidedQuestions}
          onClose={() => setGuidedQuestions(null)}
          onSubmit={(answers) => {
            setGuidedQuestions(null);
            const response = answers.map((answer, index) => `${index + 1}. ${answer}`).join('\n');
            void sendPrompt(`Here are my answers to your clarification questions. Continue with the project plan using these decisions:\n\n${response}`, 'plan');
          }}
        />
      )}
    </div>
  );
}
