import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  ArrowUp,
  Check,
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  Figma,
  FileCode2,
  FilePlus2,
  FolderOpen,
  HardDrive,
  History,
  Loader2,
  Menu,
  MessageSquare,
  Paperclip,
  Pencil,
  Redo2,
  Rocket,
  RotateCcw,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { StudioNavDrawer } from '../components/AppShell';
import { BrandMark } from '../components/BrandMark';
import { CodeEditor } from '../components/CodeEditor';
import { DiffReviewModal } from '../components/DiffReviewModal';
import { GuidedQuestionsCard } from '../components/GuidedQuestionsCard';
import { PlanChecklistCard } from '../components/PlanChecklistCard';
import { PreviewPane } from '../components/PreviewPane';
import { ProjectThumbnail } from '../components/ProjectThumbnail';
import { ScreenshotViewerModal } from '../components/ScreenshotViewerModal';
import { VisualEditModal, type SelectedElementInfo } from '../components/VisualEditModal';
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
  fetchAiProviders,
  generateProjectTitle,
  streamAiChat,
  type AiProviderStatus,
  type ToolContextItem,
} from '../services/aiClient';
import { persistProjectScreenshot, triggerScreenshotDownload } from '../services/screenshotService';
import {
  deleteProjectFile,
  listProjectFiles,
  listProjectMessages,
  saveProjectFiles,
  saveProjectMessage,
  updateProjectMeta,
} from '../services/storage';
import type {
  AiMode,
  AiProvider,
  ProjectFile,
  ProjectMessage,
  PromptAttachment,
  ReasoningLevel,
  ScreenshotAttachment,
} from '../types';
import { buildScreenshotFilename, formatBytes, parseImageDataUrl } from '../utils/screenshotUtils';
import { appendAiTask, createAiTask, updateAiTask } from '../utils/aiTasks';
import {
  analyzeProjectHealth,
  detectLanguage,
  encodeFileId,
  mergeFilesIntoProject,
  parseAiBuildResponse,
  sanitizeFilePath,
  type ParsedFileBlock,
} from '../utils/fileParser';
import { parsePlanMessage } from '../utils/clarificationParser';
import { buildStepPrompt, extractPlanSteps } from '../utils/planParser';
import { downloadProjectZip } from '../utils/zipExporter';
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
    updateProjectScreenshot,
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
  const [aiProvider, setAiProvider] = useState<AiProvider>('gemini');
  const [aiProviders, setAiProviders] = useState<AiProviderStatus[]>([]);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [autoCaptureToken, setAutoCaptureToken] = useState(0);
  const [viewerState, setViewerState] = useState<{
    screenshot: ScreenshotAttachment;
    compareWith?: ScreenshotAttachment | null;
  } | null>(null);
  const [visualEditState, setVisualEditState] = useState<{
    screenshot: ScreenshotAttachment;
    element?: SelectedElementInfo | null;
  } | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [chatWidthPct, setChatWidthPct] = useState<number>(42);
  const [draggingSplit, setDraggingSplit] = useState(false);
  const [pendingDiff, setPendingDiff] = useState<{
    projectId: string;
    mode: AiMode;
    summary: string;
    proposedFiles: ParsedFileBlock[];
  } | null>(null);

  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!draggingSplit) return;
    const onMove = (e: MouseEvent) => {
      const box = splitContainerRef.current?.getBoundingClientRect();
      if (!box || box.width <= 0) return;
      const pct = ((e.clientX - box.left) / box.width) * 100;
      setChatWidthPct(Math.max(28, Math.min(62, pct)));
    };
    const onUp = () => setDraggingSplit(false);
    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingSplit]);
  const pendingSentRef = useRef(false);
  const historyPastRef = useRef<ProjectFile[][]>([]);
  const historyFutureRef = useRef<ProjectFile[][]>([]);

  const cloneFiles = (list: ProjectFile[]): ProjectFile[] => list.map((f) => ({ ...f }));
  const pushUndoState = useCallback((snapshot: ProjectFile[]) => {
    historyPastRef.current = [...historyPastRef.current.slice(-19), cloneFiles(snapshot)];
    historyFutureRef.current = [];
    setCanUndo(historyPastRef.current.length > 0);
    setCanRedo(false);
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  // Check server AI configuration and available providers (Gemini / OpenAI / Claude)
  useEffect(() => {
    void checkAiHealth()
      .then((res) => setAiConfigured(res.aiConfigured))
      .catch(() => setAiConfigured(null));
  }, []);

  useEffect(() => {
    void fetchAiProviders(activeWorkspaceId)
      .then((list) => setAiProviders(list))
      .catch(() => setAiProviders([]));
  }, [activeWorkspaceId]);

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
        historyPastRef.current = [];
        historyFutureRef.current = [];
        setCanUndo(false);
        setCanRedo(false);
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

  const projectScreenshots = useMemo(() => {
    const out: ScreenshotAttachment[] = [];
    for (const msg of messages) {
      if (msg.screenshots && msg.screenshots.length > 0) {
        out.push(...msg.screenshots);
      }
    }
    return out;
  }, [messages]);

  const queueScreenshotAsAttachment = useCallback((shot: ScreenshotAttachment) => {
    const parsed = parseImageDataUrl(shot.dataUrl);
    if (!parsed) {
      setAiError('This screenshot cannot be attached to the AI composer.');
      return;
    }
    const attachment: PromptAttachment = {
      id: `att_${shot.id}`,
      name: buildScreenshotFilename(
        activeProject?.name ?? 'project',
        shot.viewport,
        shot.createdAt,
        Boolean(shot.annotated)
      ),
      mimeType: parsed.mimeType,
      kind: 'image',
      data: parsed.base64,
      size: parsed.approxBytes,
      previewUrl: shot.dataUrl,
    };
    setQueuedAttachments((prev) => [...prev.filter((a) => a.id !== attachment.id), attachment]);
    setMobilePane('chat');
  }, [activeProject?.name]);

  const applyProposedFiles = useCallback(
    async (projectId: string, targetMode: AiMode, selectedFiles: ParsedFileBlock[]) => {
      if (selectedFiles.length === 0) return;
      if (files.length > 0) {
        pushUndoState(files);
        setSnapshots(saveProjectSnapshot(projectId, 'Before AI build', files));
      }
      const merged = mergeFilesIntoProject(files, selectedFiles);
      setFiles(merged);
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

      const firstNew = merged.find((f) => f.path === selectedFiles[0].path);
      if (firstNew) setSelectedFileId(firstNew.id);
      if (preferences.autoPreview) {
        setRightTab('preview');
        setPreviewReloadToken((n) => n + 1);
        setAutoCaptureToken((n) => n + 1);
      }
    },
    [files, patchProjectLocal, preferences.autoPreview, pushUndoState, user?.uid]
  );

  const handleUndoFiles = useCallback(async () => {
    if (!activeProjectId || historyPastRef.current.length === 0) return;
    const previous = historyPastRef.current.pop()!;
    historyFutureRef.current = [...historyFutureRef.current.slice(-19), cloneFiles(files)];
    setCanUndo(historyPastRef.current.length > 0);
    setCanRedo(historyFutureRef.current.length > 0);
    setFiles(previous);
    setDirtyFileIds(new Set());
    await saveProjectFiles(user?.uid ?? null, activeProjectId, previous);
    await updateProjectMeta(user?.uid ?? null, activeProjectId, { fileCount: previous.length });
    patchProjectLocal(activeProjectId, { fileCount: previous.length });
    setPreviewReloadToken((n) => n + 1);
  }, [activeProjectId, files, patchProjectLocal, user?.uid]);

  const handleRedoFiles = useCallback(async () => {
    if (!activeProjectId || historyFutureRef.current.length === 0) return;
    const next = historyFutureRef.current.pop()!;
    historyPastRef.current = [...historyPastRef.current.slice(-19), cloneFiles(files)];
    setCanUndo(historyPastRef.current.length > 0);
    setCanRedo(historyFutureRef.current.length > 0);
    setFiles(next);
    setDirtyFileIds(new Set());
    await saveProjectFiles(user?.uid ?? null, activeProjectId, next);
    await updateProjectMeta(user?.uid ?? null, activeProjectId, { fileCount: next.length });
    patchProjectLocal(activeProjectId, { fileCount: next.length });
    setPreviewReloadToken((n) => n + 1);
  }, [activeProjectId, files, patchProjectLocal, user?.uid]);

  const handleCaptureComplete = useCallback(
    async (rawShot: ScreenshotAttachment) => {
      if (!activeProjectId) return;
      const result = await persistProjectScreenshot(activeProjectId, rawShot);
      const storedShot = result.screenshot;
      const shotMsg = await saveProjectMessage(user?.uid ?? null, activeProjectId, {
        role: 'assistant',
        mode,
        content: `Captured live ${storedShot.viewport} preview (${storedShot.width}×${storedShot.height}).`,
        filePaths: [],
        screenshots: [storedShot],
      });
      setMessages((prev) => [...prev, shotMsg]);
      // Persist compact thumbnail URL on project metadata so Projects gallery displays real screenshot
      if (storedShot.dataUrl && storedShot.dataUrl.length <= 220000) {
        void updateProjectScreenshot(activeProjectId, storedShot.dataUrl);
      } else if (storedShot.dataUrl.startsWith('http')) {
        void updateProjectScreenshot(activeProjectId, storedShot.dataUrl);
      }
      setMobilePane('chat');
    },
    [activeProjectId, mode, updateProjectScreenshot, user?.uid]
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
      toolContext: ToolContextItem[] = [],
      messageScreenshots: ScreenshotAttachment[] = []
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
        screenshots: messageScreenshots.length > 0 ? messageScreenshots : undefined,
      });

      const history = [...messages, userMsg];
      setMessages(history);
      setStreaming(true);
      setStreamingText('');

      const aiTask = createAiTask({
        projectId,
        projectName: activeProject?.name ?? 'Untitled Project',
        title: text.slice(0, 80),
        mode: targetMode,
        prompt: text,
        initialStatus: 'running',
      });
      appendAiTask(aiTask);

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
          provider: aiProvider,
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
            savedPaths = parsed.files.map((f) => f.path);
            const hasExistingOverwrite = parsed.files.some((incoming) =>
              files.some((existing) => existing.path === incoming.path && existing.content !== incoming.content)
            );
            if (hasExistingOverwrite) {
              // Require diff review before overwriting existing workspace files
              setPendingDiff({
                projectId,
                mode: targetMode,
                summary: assistantContent,
                proposedFiles: parsed.files,
              });
            } else {
              await applyProposedFiles(projectId, targetMode, parsed.files);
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
        updateAiTask(
          aiTask.id,
          { status: 'completed', progress: 100, finishedAt: Date.now() },
          {
            at: Date.now(),
            level: 'info',
            message:
              savedPaths.length > 0
                ? `Completed with ${savedPaths.length} updated file(s).`
                : 'Response completed.',
          }
        );
      } catch (err) {
        if (controller.signal.aborted) {
          const stoppedMsg = await saveProjectMessage(user?.uid ?? null, projectId, {
            role: 'assistant',
            mode: targetMode,
            content: 'Generation stopped before completion.',
            filePaths: [],
          });
          setMessages((prev) => [...prev, stoppedMsg]);
          updateAiTask(
            aiTask.id,
            { status: 'cancelled', finishedAt: Date.now() },
            { at: Date.now(), level: 'warn', message: 'Generation stopped by user.' }
          );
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
          updateAiTask(
            aiTask.id,
            { status: 'failed', errorMessage: message, finishedAt: Date.now() },
            { at: Date.now(), level: 'error', message }
          );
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
      aiProvider,
      applyProposedFiles,
      ensureProject,
      files,
      messages,
      mode,
      patchProjectLocal,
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
    downloadProjectZip(
      activeProject?.name ?? 'aigobuild-project',
      files.map((f) => ({ path: f.path, content: f.content }))
    );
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
            onClick={() => setNavDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="h-8 w-8 rounded-lg text-zinc-600 dark:text-zinc-300 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            aria-label="AigoBuild Home"
            className="inline-flex items-center shrink-0 hover:opacity-80 transition-opacity"
          >
            <BrandMark size={16} />
          </button>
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

          <div className="hidden sm:inline-flex items-center gap-0.5 border border-zinc-200 dark:border-zinc-800 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => void handleUndoFiles()}
              disabled={!canUndo}
              aria-label="Undo file change"
              title="Undo"
              className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-30"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleRedoFiles()}
              disabled={!canRedo}
              aria-label="Redo file change"
              title="Redo"
              className="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-30"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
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
      <div ref={splitContainerRef} className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT PANE: AI Chat */}
        <section
          aria-label="AI Assistant Chat"
          data-chat-pane
          style={{ ['--chat-w' as string]: `${chatWidthPct}%` }}
          className={`w-full lg:w-[var(--chat-w)] lg:min-w-[320px] lg:max-w-[740px] border-r border-zinc-200 dark:border-zinc-800 lg:border-r-0 flex flex-col bg-white dark:bg-[#0d0d10] ${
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
                    {mode === 'plan' ? 'Plan your application' : 'Build with AI'}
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
                const parsedPlan =
                  !isUser && msg.mode === 'plan' && !msg.errorMessage
                    ? parsePlanMessage(msg.content)
                    : null;
                const displayMarkdown = parsedPlan ? parsedPlan.cleanText : msg.content;
                const hasFollowupUserMessage = messages
                  .slice(idx + 1)
                  .some((m) => m.role === 'user');
                const hasActiveQuestions = Boolean(parsedPlan?.flow && !hasFollowupUserMessage);
                const canApprovePlan =
                  !isUser &&
                  msg.mode === 'plan' &&
                  !msg.errorMessage &&
                  idx === messages.length - 1 &&
                  !hasActiveQuestions;

                return (
                  <article key={msg.id} className={isUser ? 'flex justify-end' : 'space-y-2'}>
                    {isUser ? (
                      <div className="max-w-[88%] space-y-2">
                        <div className="rounded-2xl bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                          {msg.content}
                        </div>
                        {msg.screenshots && msg.screenshots.length > 0 && (
                          <div className="flex flex-col items-end gap-2">
                            {msg.screenshots.map((shot) => (
                              <button
                                key={shot.id}
                                type="button"
                                onClick={() => setViewerState({ screenshot: shot })}
                                className="w-56 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950 text-left hover:border-zinc-400 transition-colors"
                              >
                                <img
                                  src={shot.dataUrl}
                                  alt={shot.label}
                                  className="w-full h-32 object-cover object-top"
                                />
                                <p className="px-2.5 py-1.5 text-[10px] text-zinc-400 truncate bg-[#111113]">
                                  {shot.label}
                                </p>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-[#09090b] dark:text-zinc-200">AigoBuild</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{msg.mode} mode</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          {!msg.errorMessage && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard.writeText(msg.content);
                                  setCopiedMsgId(msg.id);
                                  window.setTimeout(() => setCopiedMsgId(null), 1600);
                                }}
                                aria-label="Copy response"
                                title="Copy response"
                                className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                              >
                                {copiedMsgId === msg.id ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                              {lastUserPrompt && idx === messages.length - 1 && !streaming && (
                                <button
                                  type="button"
                                  onClick={() => void sendPrompt(lastUserPrompt, msg.mode)}
                                  aria-label="Regenerate response"
                                  title="Regenerate"
                                  className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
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
                        ) : displayMarkdown ? (
                          <div className="aigo-prose text-zinc-800 dark:text-zinc-200">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{displayMarkdown}</ReactMarkdown>
                          </div>
                        ) : null}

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

                        {msg.screenshots && msg.screenshots.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            {msg.screenshots.map((shot) => {
                              const prevShot = projectScreenshots
                                .filter((s) => s.id !== shot.id && s.createdAt <= shot.createdAt)
                                .slice(-1)[0];
                              return (
                                <div
                                  key={shot.id}
                                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] overflow-hidden"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setViewerState({ screenshot: shot })}
                                    className="block w-full bg-zinc-950 overflow-hidden"
                                    aria-label={`Open full-size screenshot: ${shot.label}`}
                                  >
                                    <img
                                      src={shot.dataUrl}
                                      alt={shot.label}
                                      className="w-full h-36 object-cover object-top hover:opacity-95 transition-opacity"
                                    />
                                  </button>
                                  <div className="p-2.5 space-y-2">
                                    <div className="min-w-0">
                                      <p className="text-[11px] font-medium truncate text-[#09090b] dark:text-zinc-100">
                                        {shot.label}
                                      </p>
                                      <p className="text-[10px] text-zinc-500 tabular-nums">
                                        {shot.width}×{shot.height} · {formatBytes(shot.sizeBytes)}
                                        {shot.storageBackend === 'supabase' ? ' · Cloud' : ''}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-1 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => setViewerState({ screenshot: shot })}
                                        className="h-6 px-2 rounded-md border border-zinc-200 dark:border-zinc-700 text-[10px] font-medium hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                      >
                                        View
                                      </button>
                                      {prevShot && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setViewerState({ screenshot: shot, compareWith: prevShot })
                                          }
                                          className="h-6 px-2 rounded-md border border-zinc-200 dark:border-zinc-700 text-[10px] font-medium inline-flex items-center gap-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                        >
                                          <Columns2 className="w-2.5 h-2.5" />
                                          Compare
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setVisualEditState({ screenshot: shot })}
                                        className="h-6 px-2 rounded-md border border-zinc-200 dark:border-zinc-700 text-[10px] font-medium inline-flex items-center gap-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                      >
                                        <Pencil className="w-2.5 h-2.5" />
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => queueScreenshotAsAttachment(shot)}
                                        className="h-6 px-2 rounded-md border border-zinc-200 dark:border-zinc-700 text-[10px] font-medium inline-flex items-center gap-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                      >
                                        <Paperclip className="w-2.5 h-2.5" />
                                        Attach
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          triggerScreenshotDownload(
                                            shot.dataUrl,
                                            buildScreenshotFilename(
                                              activeProject?.name ?? 'project',
                                              shot.viewport,
                                              shot.createdAt,
                                              Boolean(shot.annotated)
                                            )
                                          )
                                        }
                                        aria-label="Download screenshot PNG"
                                        className="h-6 w-6 rounded-md border border-zinc-200 dark:border-zinc-700 inline-flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                      >
                                        <Download className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {parsedPlan?.flow && (
                          <GuidedQuestionsCard
                            flow={parsedPlan.flow}
                            busy={streaming}
                            submitted={hasFollowupUserMessage}
                            onSubmitAnswers={(summary, intent) => {
                              void sendPrompt(summary, intent);
                            }}
                          />
                        )}

                        {!isUser && msg.mode === 'plan' && !msg.errorMessage && (() => {
                          const planSteps = extractPlanSteps(msg.content);
                          if (planSteps.length === 0) return null;
                          return (
                            <PlanChecklistCard
                              steps={planSteps}
                              busy={streaming}
                              onRunStep={(step, completed, total) =>
                                void sendPrompt(buildStepPrompt(step, completed, total), 'build')
                              }
                              onRunAll={(remaining) =>
                                void sendPrompt(
                                  `Implement these remaining plan steps cleanly:\n${remaining
                                    .map((s, i) => `${i + 1}. ${s.title}`)
                                    .join('\n')}\n\nReturn complete working file blocks.`,
                                  'build'
                                )
                              }
                            />
                          );
                        })()}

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
                {streamingText && (() => {
                  if (mode === 'build') {
                    return (
                      <div className="aigo-prose text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap text-sm">
                        {parseAiBuildResponse(streamingText).summary || 'Writing source files...'}
                      </div>
                    );
                  }
                  const parsedStream = parsePlanMessage(streamingText);
                  return (
                    <div className="space-y-2">
                      {parsedStream.cleanText && (
                        <div className="aigo-prose text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap text-sm">
                          {parsedStream.cleanText}
                        </div>
                      )}
                      {parsedStream.hasIncompleteBlock && (
                        <p className="text-xs text-zinc-500 inline-flex items-center gap-1.5">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Preparing guided questions...
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Chat Composer */}
          <form
            data-composer-root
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
                    aria-label="AI provider"
                    value={aiProvider}
                    onChange={(e) => setAiProvider(e.target.value as AiProvider)}
                    className="h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-700 dark:text-zinc-300"
                  >
                    {(['gemini', 'openai', 'anthropic'] as AiProvider[]).map((pid) => {
                      const info = aiProviders.find((p) => p.id === pid);
                      const label =
                        pid === 'gemini' ? 'Gemini' : pid === 'openai' ? 'OpenAI' : 'Claude';
                      const suffix = info && !info.configured ? ' (connect)' : '';
                      return (
                        <option key={pid} value={pid} className="bg-white dark:bg-zinc-900">
                          {label}{suffix}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    aria-label="Reasoning depth"
                    value={reasoning}
                    onChange={(e) => setReasoning(e.target.value as ReasoningLevel)}
                    className="h-8 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-700 dark:text-zinc-300"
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

        {/* Desktop Resizable Split Handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize chat and preview panels"
          onMouseDown={() => setDraggingSplit(true)}
          className={`hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center border-r border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-800/70 transition-colors ${
            draggingSplit ? 'bg-zinc-300 dark:bg-zinc-700' : 'bg-transparent'
          }`}
        >
          <span className="h-8 w-0.5 rounded-full bg-zinc-400/60 dark:bg-zinc-600/80" />
        </div>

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
                  onCaptureScreenshot={(shot) => void handleCaptureComplete(shot)}
                  onElementSelected={(element, shot) =>
                    setVisualEditState({ screenshot: shot, element })
                  }
                  autoCaptureToken={autoCaptureToken}
                  projectName={activeProject?.name ?? 'Application'}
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
      {pendingDiff && (
        <DiffReviewModal
          existingFiles={files}
          proposedFiles={pendingDiff.proposedFiles}
          summary={pendingDiff.summary}
          onAccept={(selected) => {
            const { projectId, mode: diffMode } = pendingDiff;
            setPendingDiff(null);
            void applyProposedFiles(projectId, diffMode, selected);
          }}
          onDiscard={() => setPendingDiff(null)}
        />
      )}
      {viewerState && (
        <ScreenshotViewerModal
          screenshot={viewerState.screenshot}
          compareWith={viewerState.compareWith}
          allScreenshots={projectScreenshots}
          projectName={activeProject?.name ?? 'project'}
          onAttachToChat={queueScreenshotAsAttachment}
          onClose={() => setViewerState(null)}
        />
      )}
      {visualEditState && (
        <VisualEditModal
          screenshot={visualEditState.screenshot}
          selectedElement={visualEditState.element}
          onClose={() => setVisualEditState(null)}
          onSendEdit={({ prompt, annotatedScreenshot }) => {
            setVisualEditState(null);
            setMobilePane('chat');
            const parsed = parseImageDataUrl(annotatedScreenshot.dataUrl);
            const attachments: PromptAttachment[] = parsed
              ? [
                  {
                    id: `att_${annotatedScreenshot.id}`,
                    name: buildScreenshotFilename(
                      activeProject?.name ?? 'project',
                      annotatedScreenshot.viewport,
                      annotatedScreenshot.createdAt,
                      true
                    ),
                    mimeType: parsed.mimeType,
                    kind: 'image',
                    data: parsed.base64,
                    size: parsed.approxBytes,
                    previewUrl: annotatedScreenshot.dataUrl,
                  },
                ]
              : [];
            void (async () => {
              const targetId = activeProjectId;
              const stored = targetId
                ? (await persistProjectScreenshot(targetId, annotatedScreenshot)).screenshot
                : annotatedScreenshot;
              await sendPrompt(prompt, 'build', attachments, [], [stored]);
            })();
          }}
        />
      )}
      <StudioNavDrawer open={navDrawerOpen} onClose={() => setNavDrawerOpen(false)} />
    </div>
  );
}
