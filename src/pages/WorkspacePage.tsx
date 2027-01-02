import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  ArrowDown,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Coins,
  Columns2,
  Copy,
  CreditCard,
  Database,
  Download,
  Eye,
  FileCode2,
  FilePlus2,
  FolderOpen,
  GitCompare,
  History,
  Home,
  Image as ImageIcon,
  Loader2,
  Menu,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Redo2,
  Rocket,
  RotateCcw,
  Settings,
  Stethoscope,
  Trash2,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import { SidebarNavBody } from '../components/AppShell';
import { BrandMark } from '../components/BrandMark';
import { CodeEditor } from '../components/CodeEditor';
import { DiffReviewModal } from '../components/DiffReviewModal';
import { PlanChecklistCard } from '../components/PlanChecklistCard';
import { PreviewPane } from '../components/PreviewPane';
import { ProjectThumbnail } from '../components/ProjectThumbnail';
import { RichSelect } from '../components/RichSelect';
import { ScreenshotViewerModal } from '../components/ScreenshotViewerModal';
import { VisualEditModal, type SelectedElementInfo } from '../components/VisualEditModal';
import { WorkspaceChatComposer } from '../components/WorkspaceChatComposer';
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
  type AiStreamMeta,
  type AiStreamActivity,
  type ToolContextItem,
} from '../services/aiClient';
import { ProviderLogo } from '../components/ProviderLogo';
import type {
  CreditEstimateResponse,
  CreditOperationType,
  CustomerBillingResponse,
} from '../billingTypes';
import { apiRequest } from '../services/apiClient';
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
import { isConversationalTurn, isResearchRequest } from '../utils/aiIntent';
import { getConnectorConnectionIntent, isConnectorCatalogRequest } from '../utils/connectorIntent';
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
import {
  createBuildVerificationReport,
  mergeRuntimeIssuesIntoReport,
  type BuildRuntimeIssue,
  type BuildVerificationReport,
} from '../utils/buildVerify';
import {
  applyElementEditToFiles,
  resetVisualEditRule,
  type VisualElementEdit,
} from '../utils/visualEdits';
import { buildChatFollowUpSuggestions } from '../utils/previewQuickActions';

type RightTab = 'preview' | 'code' | 'files' | 'gallery';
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
  const [activeStreamOperationType, setActiveStreamOperationType] = useState<'build' | 'edit' | 'chat' | 'fix_error'>('chat');
  const [streamActivities, setStreamActivities] = useState<AiStreamActivity[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [addingFile, setAddingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [previewReloadToken, setPreviewReloadToken] = useState(0);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>([]);
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [showDrivePicker, setShowDrivePicker] = useState(false);
  const [showFigmaImport, setShowFigmaImport] = useState(false);
  const [showSyncDeploy, setShowSyncDeploy] = useState(false);
  const [queuedAttachments, setQueuedAttachments] = useState<PromptAttachment[]>([]);
  const [selectedConnectorIds, setSelectedConnectorIds] = useState<string[]>([]);
  const [queuedToolContext, setQueuedToolContext] = useState<ToolContextItem[]>([]);
  const [aiProvider, setAiProviderState] = useState<AiProvider>(() => {
    try {
      const saved = window.localStorage.getItem('aigobuild.preferred.provider');
      if (saved === 'auto' || saved === 'gemini' || saved === 'openai' || saved === 'anthropic') {
        return saved;
      }
    } catch {
      // ignore storage failures
    }
    return 'auto';
  });
  const [activeRoutedMeta, setActiveRoutedMeta] = useState<AiStreamMeta | null>(null);
  const setAiProvider = useCallback((next: AiProvider) => {
    setAiProviderState(next);
    setActiveRoutedMeta(null);
    try {
      window.localStorage.setItem('aigobuild.preferred.provider', next);
    } catch {
      // ignore storage failures
    }
  }, []);
  const [aiProviders, setAiProviders] = useState<AiProviderStatus[]>([]);
  const [billingInfo, setBillingInfo] = useState<CustomerBillingResponse | null>(null);
  const [buildComplexity, setBuildComplexity] = useState<string>('standard');
  const [chatComplexity, setChatComplexity] = useState<string>('simple');
  const [creditEstimate, setCreditEstimate] = useState<CreditEstimateResponse | null>(null);
  const [pendingCreditApproval, setPendingCreditApproval] = useState<{
    prompt: string;
    mode: AiMode;
    attachments: PromptAttachment[];
    toolContext: ToolContextItem[];
    screenshots: ScreenshotAttachment[];
    operationType: CreditOperationType;
    complexity: string;
    estimate: CreditEstimateResponse;
  } | null>(null);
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
  const [buildReport, setBuildReport] = useState<BuildVerificationReport | null>(null);
  const [visualEditNotice, setVisualEditNotice] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [workspaceViewMode, setWorkspaceViewMode] = useState<'simple' | 'full'>(() => {
    try {
      return localStorage.getItem('aigobuild.workspaceViewMode') === 'simple' ? 'simple' : 'full';
    } catch {
      return 'full';
    }
  });
  const [previewUndoToast, setPreviewUndoToast] = useState<{ message: string } | null>(null);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [expandedBuildIds, setExpandedBuildIds] = useState<Set<string>>(new Set());
  const [stepsExpanded, setStepsExpanded] = useState(false);
  const [latestDeployment, setLatestDeployment] = useState<{
    url: string | null;
    status: 'draft' | 'deploying' | 'ready' | 'error';
  }>({ url: null, status: 'draft' });

  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const pendingQuickLabelRef = useRef<string | null>(null);
  const projectMenuRef = useRef<HTMLDivElement | null>(null);

  const setViewMode = useCallback((next: 'simple' | 'full') => {
    setWorkspaceViewMode(next);
    if (next === 'simple') {
      setRightTab('preview');
      setMobilePane((prev) => (prev === 'code' ? 'preview' : prev));
    }
    try {
      localStorage.setItem('aigobuild.workspaceViewMode', next);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!previewUndoToast) return;
    const t = window.setTimeout(() => setPreviewUndoToast(null), 12000);
    return () => window.clearTimeout(t);
  }, [previewUndoToast]);

  useEffect(() => {
    if (!navDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navDrawerOpen]);

  useEffect(() => {
    if (!projectMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProjectMenuOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (projectMenuRef.current && !projectMenuRef.current.contains(e.target as Node)) {
        setProjectMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [projectMenuOpen]);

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

  const refreshBillingInfo = useCallback(() => {
    if (!user) {
      setBillingInfo(null);
      return;
    }
    void apiRequest<CustomerBillingResponse>('/api/billing/me')
      .then((res) => setBillingInfo(res))
      .catch(() => setBillingInfo(null));
  }, [user]);

  const activeOperationType: 'build' | 'chat' = mode === 'build' ? 'build' : 'chat';
  const activeComplexity = mode === 'build' ? buildComplexity : chatComplexity;
  const activeModelId = useMemo(() => {
    if (aiProvider === 'auto') return 'auto';
    return aiProviders.find((p) => p.id === aiProvider)?.model || 'gemini-helium';
  }, [aiProviders, aiProvider]);

  useEffect(() => {
    if (!user || aiProvider === 'auto') {
      setCreditEstimate(null);
      return;
    }
    let cancelled = false;
    void apiRequest<CreditEstimateResponse>('/api/billing/estimate', {
      method: 'POST',
      body: {
        operationType: activeOperationType,
        complexity: activeComplexity,
        model: activeModelId,
      },
    })
      .then((res) => {
        if (!cancelled) setCreditEstimate(res);
      })
      .catch(() => {
        if (!cancelled) setCreditEstimate(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user, aiProvider, activeOperationType, activeComplexity, activeModelId, billingInfo?.usageBalance?.updatedAt]);

  useEffect(() => {
    refreshBillingInfo();
  }, [refreshBillingInfo]);

  const refreshDeploymentStatus = useCallback(() => {
    if (!user || !activeWorkspaceId || !activeProjectId) {
      setLatestDeployment({ url: null, status: 'draft' });
      return;
    }
    void apiRequest<{
      recorded?: Array<{
        projectId?: string;
        projectName?: string;
        url?: string | null;
        status?: string;
        createdAt?: number;
      }>;
      vercelDeployments?: Array<{
        name?: string;
        url?: string | null;
        state?: string;
        createdAt?: number;
      }>;
    }>(`/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments`)
      .then((res) => {
        const recMatch = (res.recorded ?? [])
          .filter((d) => d.projectId === activeProjectId)
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))[0];
        if (recMatch) {
          const raw = (recMatch.status || '').toLowerCase();
          const status =
            raw === 'ready' || raw === 'success' || raw === 'live'
              ? 'ready'
              : raw === 'building' || raw === 'queued' || raw === 'deploying'
              ? 'deploying'
              : raw === 'error' || raw === 'failed'
              ? 'error'
              : 'draft';
          setLatestDeployment({ url: recMatch.url ?? null, status });
          return;
        }
        const slug = (activeProject?.name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const vercelMatch = slug
          ? (res.vercelDeployments ?? [])
              .filter((d) => (d.name ?? '').toLowerCase() === slug)
              .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))[0]
          : undefined;
        if (vercelMatch) {
          const state = (vercelMatch.state || '').toUpperCase();
          const status =
            state === 'READY'
              ? 'ready'
              : state === 'BUILDING' || state === 'QUEUED' || state === 'INITIALIZING'
              ? 'deploying'
              : state === 'ERROR' || state === 'CANCELED'
              ? 'error'
              : 'draft';
          setLatestDeployment({ url: vercelMatch.url ?? null, status });
          return;
        }
        setLatestDeployment({ url: null, status: 'draft' });
      })
      .catch(() => setLatestDeployment({ url: null, status: 'draft' }));
  }, [user, activeWorkspaceId, activeProjectId, activeProject?.name]);

  useEffect(() => {
    refreshDeploymentStatus();
  }, [refreshDeploymentStatus]);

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

  // Keep chat scrolled strictly inside its own container so mobile header tabs never shift
  const lastMsgCountRef = useRef(messages.length);
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const isNewMessage = messages.length > lastMsgCountRef.current;
    lastMsgCountRef.current = messages.length;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (isNewMessage || distanceFromBottom < 180) {
      el.scrollTop = el.scrollHeight;
    }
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

  const lastBuildMsgId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.role === 'assistant' && m.filePaths.length > 0) return m.id;
    }
    return null;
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
      // Run automatic build checks right after applying AI build changes
      setBuildReport(createBuildVerificationReport(merged));
      setVisualEditNotice(null);
      if (pendingQuickLabelRef.current) {
        setPreviewUndoToast({ message: `Applied "${pendingQuickLabelRef.current}"` });
        pendingQuickLabelRef.current = null;
      }
      if (preferences.autoPreview) {
        setRightTab('preview');
        setPreviewReloadToken((n) => n + 1);
        setAutoCaptureToken((n) => n + 1);
      }
    },
    [files, patchProjectLocal, preferences.autoPreview, pushUndoState, user?.uid]
  );

  const handleApplyDirectEdit = useCallback(
    async (edit: VisualElementEdit) => {
      if (!activeProjectId) return;
      const entryFile = activeProject?.entryFile ?? 'index.html';
      const result = applyElementEditToFiles(files, entryFile, edit);
      if (!result.updatedPath) {
        setVisualEditNotice(result.warning ?? 'No visual changes were applied.');
        return;
      }
      pushUndoState(files);
      setFiles(result.files);
      await saveProjectFiles(user?.uid ?? null, activeProjectId, result.files);
      setBuildReport(createBuildVerificationReport(result.files));
      setPreviewReloadToken((n) => n + 1);
      const parts: string[] = [];
      if (result.textUpdated) parts.push('text');
      if (result.imageUpdated) parts.push('image');
      if (result.stylesUpdated) parts.push('styles');
      setVisualEditNotice(
        result.warning ||
          `Saved ${parts.join(' and ')} directly to ${result.updatedPath} (0 AI calls).`
      );
    },
    [activeProject?.entryFile, activeProjectId, files, pushUndoState, user?.uid]
  );

  const handleResetVisualOverride = useCallback(
    async (selector: string) => {
      if (!activeProjectId) return;
      const entryFile = activeProject?.entryFile ?? 'index.html';
      const next = resetVisualEditRule(files, entryFile, selector);
      if (next === files) return;
      pushUndoState(files);
      setFiles(next);
      await saveProjectFiles(user?.uid ?? null, activeProjectId, next);
      setPreviewReloadToken((n) => n + 1);
      setVisualEditNotice(`Reset visual overrides for ${selector}.`);
    },
    [activeProject?.entryFile, activeProjectId, files, pushUndoState, user?.uid]
  );

  const handlePreviewRuntimeErrors = useCallback(
    (runtimeIssues: BuildRuntimeIssue[]) => {
      if (runtimeIssues.length === 0) return;
      setBuildReport((prev) => mergeRuntimeIssuesIntoReport(prev, files, runtimeIssues));
    },
    [files]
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
      messageScreenshots: ScreenshotAttachment[] = [],
      approvedOverride?: number,
      overrideOperationType?: 'build' | 'edit' | 'chat' | 'fix_error',
      overrideComplexity?: string
    ) => {
      const text = rawPrompt.trim();
      if (!text || streaming) return;

      // Connector requests are navigation actions, not AI generation requests.
      // Open the exact provider connection screen without consuming AI credits.
      if (isConnectorCatalogRequest(text)) {
        setComposer('');
        setAiError(null);
        navigate('/integrations');
        return;
      }

      const connectorProviderId = getConnectorConnectionIntent(text);
      if (connectorProviderId) {
        setComposer('');
        setAiError(null);
        navigate('/integrations', { connectorProviderId });
        return;
      }

      const targetMode = overrideMode ?? mode;
      if (overrideMode) setMode(overrideMode);
      const opType: 'build' | 'edit' | 'chat' | 'fix_error' =
        overrideOperationType ?? (isConversationalTurn(text) ? 'chat' : targetMode === 'build' ? 'build' : 'chat');
      const complexity =
        overrideComplexity ?? (opType === 'build' ? buildComplexity : chatComplexity);

      // Pause for explicit approval when the server-backed estimate requires approval
      if (
        user &&
        typeof approvedOverride !== 'number' &&
        creditEstimate &&
        creditEstimate.operationType === opType &&
        creditEstimate.complexity === complexity &&
        creditEstimate.requiresApproval
      ) {
        setPendingCreditApproval({
          prompt: text,
          mode: targetMode,
          attachments,
          toolContext,
          screenshots: messageScreenshots,
          operationType: opType,
          complexity,
          estimate: creditEstimate,
        });
        return;
      }

      setAiError(null);
      setComposer('');
      setPendingCreditApproval(null);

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
      setActiveStreamOperationType(opType);
      setStreamingText('');
      setStreamActivities([]);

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

      const idempotencyKey = `ai_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const approvedCredits =
        typeof approvedOverride === 'number'
          ? approvedOverride
          : creditEstimate?.operationType === opType && creditEstimate?.complexity === complexity
          ? creditEstimate.estimatedCredits
          : undefined;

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
          operationType: opType,
          complexity,
          idempotencyKey,
          approvedCredits,
          signal: controller.signal,
          onMeta: (meta) => {
            setActiveRoutedMeta(meta);
          },
          onActivity: (activity: AiStreamActivity) => {
            setStreamActivities((current) => {
              if (current[current.length - 1]?.message === activity.message) return current;
              return [...current.slice(-7), activity];
            });
            updateAiTask(aiTask.id, {}, {
              at: Date.now(),
              level: 'info',
              message: activity.category === 'tool'
                ? `Tool activity: ${activity.message}`
                : activity.message,
            });
          },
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
        refreshBillingInfo();
      }
    },
    [
      activeProject?.name,
      activeWorkspaceId,
      aiProvider,
      applyProposedFiles,
      buildComplexity,
      chatComplexity,
      creditEstimate,
      ensureProject,
      files,
      messages,
      mode,
      navigate,
      patchProjectLocal,
      reasoning,
      renameProject,
      selectedConnectorIds,
      streaming,
      user,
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

  const handleStartNewProject = async () => {
    setProjectMenuOpen(false);
    try {
      const created = await createNewProject({
        name: 'Untitled Project',
        mode,
      });
      setActiveProjectId(created.project.id);
      setFiles([]);
      setMessages([]);
      setSelectedFileId(null);
      setExpandedBuildIds(new Set());
      navigate('/workspace', { projectId: created.project.id });
    } catch {
      navigate('/workspace');
    }
  };

  const toggleBuildExpanded = (msgId: string) => {
    setExpandedBuildIds((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  };

  const lastUserPrompt = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') return messages[i].content;
    }
    return null;
  }, [messages]);

  const parsedStreamingBuild = useMemo(
    () => (streaming && mode === 'build' && streamingText ? parseAiBuildResponse(streamingText) : null),
    [mode, streaming, streamingText]
  );

  const previewAiStatusText = useMemo(() => {
    if (!streaming) return null;
    if (activeStreamOperationType === 'chat') return 'Responding to your message...';
    if (mode !== 'build') return 'Preparing your plan...';
    const count = parsedStreamingBuild?.files.length ?? 0;
    if (count > 0) {
      const latest = parsedStreamingBuild!.files[count - 1]?.path;
      return latest ? `Writing ${latest} (${count})...` : `Writing ${count} files...`;
    }
    return 'Generating updated files...';
  }, [activeStreamOperationType, mode, parsedStreamingBuild, streaming]);

  const chatFollowUps = useMemo(() => {
    if (messages.length === 0) return [];
    const last = messages[messages.length - 1];
    if (last.role !== 'assistant' || last.errorMessage) return [];
    return buildChatFollowUpSuggestions({
      hasFiles: files.length > 0,
      hasErrors: issues.some((i) => i.severity === 'error'),
      lastMode: last.mode,
      streaming,
    });
  }, [files.length, issues, messages, streaming]);

  const handleChatScroll = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 180);
  };

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full overflow-hidden flex flex-col bg-[#fafafa] dark:bg-[#09090b] text-[#09090b] dark:text-[#fafafa]">
      {/* Slide-in navigation drawer (no app list inside) */}
      {navDrawerOpen && (
        <div
          data-mobile-drawer
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-[70] flex"
        >
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px] aigo-fade-in"
            onClick={() => setNavDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[280px] max-w-[84vw] h-full bg-white dark:bg-[#0d0d10] border-r border-zinc-200 dark:border-zinc-800/80 shadow-2xl aigo-drawer-in">
            <SidebarNavBody
              showCloseButton
              onCloseDrawer={() => setNavDrawerOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Full-screen Workspace Top Bar — minimal on mobile, full toolbar on desktop */}
      <header className="h-12 lg:h-14 px-3 sm:px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090b] lg:dark:bg-[#0d0d10] flex items-center justify-between gap-2 shrink-0">
        {/* Left group */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 lg:flex-initial">
          <button
            type="button"
            onClick={() => setNavDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="hidden lg:inline-flex h-8 w-8 rounded-lg items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            aria-label="Back to Home"
            className="lg:hidden h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <Home className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            aria-label="Back to Home"
            className="hidden lg:inline-flex h-8 px-1.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 items-center gap-1.5 transition-colors shrink-0"
          >
            <BrandMark size={16} />
          </button>
          <span className="hidden lg:inline text-zinc-300 dark:text-zinc-700" aria-hidden="true">/</span>
          <span className="hidden lg:inline-flex">
            {activeProject && <ProjectThumbnail project={activeProject} size="xs" />}
          </span>
          {editingTitle ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleTitleSave();
              }}
              className="hidden lg:block"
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
            <div ref={projectMenuRef} className="relative flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => setProjectMenuOpen((v) => !v)}
                aria-expanded={projectMenuOpen}
                aria-haspopup="menu"
                className="hidden lg:inline-flex h-8 px-2 rounded-lg items-center gap-1.5 text-sm font-medium max-w-[270px] hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors min-w-0"
              >
                <span className="truncate">{activeProject?.name ?? 'New Workspace'}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-zinc-500 shrink-0 transition-transform ${projectMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {projectMenuOpen && (() => {
                const bal = billingInfo?.usageBalance ?? null;
                const activePlan = billingInfo?.currentPlan ?? null;
                const monthlyLimit = bal?.monthlyAllowance ?? null;
                const totalAvailable = monthlyLimit !== null && bal ? monthlyLimit + bal.bonusCredits : null;
                const creditsRemaining =
                  totalAvailable !== null && bal
                    ? Math.max(0, totalAvailable - bal.creditsUsedPeriod)
                    : null;
                const creditsPct =
                  totalAvailable && totalAvailable > 0 && bal
                    ? Math.min(100, Math.round((creditsRemaining! / totalAvailable) * 100))
                    : 100;
                const dailyLimit = activePlan?.entitlements.dailyAiLimit ?? null;
                const dailyUsed = bal?.dailyRequestsUsed ?? 0;
                const dailyRemaining = dailyLimit !== null ? Math.max(0, dailyLimit - dailyUsed) : null;
                const dailyPct =
                  dailyLimit && dailyLimit > 0
                    ? Math.min(100, Math.round((dailyRemaining! / dailyLimit) * 100))
                    : 100;
                const resetLabel = bal?.nextResetAt
                  ? new Date(bal.nextResetAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                  : null;

                return (
                  <div
                    role="menu"
                    aria-label="Project and credits menu"
                    className="absolute left-0 top-10 z-50 w-72 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] shadow-2xl p-3 space-y-3"
                  >
                    <div className="flex items-center gap-2.5 px-1">
                      {activeProject ? (
                        <ProjectThumbnail project={activeProject} size="xs" />
                      ) : (
                        <span className="h-7 w-7 rounded-lg bg-violet-600/15 border border-violet-500/30 inline-flex items-center justify-center shrink-0">
                          <BrandMark size={14} />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate text-[#09090b] dark:text-[#fafafa]">
                          {activeProject?.name ?? 'New Workspace'}
                        </p>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {activePlan?.name ?? (user ? 'Free' : 'Guest')} plan · {files.length} {files.length === 1 ? 'file' : 'files'}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0e0e12] p-3 space-y-2.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-500">Chat allowance</span>
                          <span className="font-mono tabular-nums text-[#09090b] dark:text-zinc-200">
                            {dailyLimit !== null ? `${dailyRemaining} / ${dailyLimit}` : user ? 'Unlimited' : 'Sign in'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-violet-500 transition-all"
                            style={{ width: `${user ? dailyPct : 0}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-500">Build credits</span>
                          <span className="font-mono tabular-nums text-[#09090b] dark:text-zinc-200">
                            {creditsRemaining !== null
                              ? `${creditsRemaining.toLocaleString()} left`
                              : bal && bal.bonusCredits > 0
                              ? `${bal.bonusCredits.toLocaleString()} bonus`
                              : user
                              ? 'Active'
                              : 'Sign in'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-violet-600 transition-all"
                            style={{ width: `${user ? creditsPct : 0}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-0.5 text-[10px] text-zinc-500">
                        <span>{resetLabel ? `Resets ${resetLabel}` : 'Server-tracked usage'}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setProjectMenuOpen(false);
                            navigate('/billing');
                          }}
                          className="text-violet-600 dark:text-violet-400 font-medium hover:underline"
                        >
                          Manage credits
                        </button>
                      </div>
                    </div>

                    <div className="space-y-0.5 text-xs">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProjectMenuOpen(false);
                          setTitleDraft(activeProject?.name ?? 'Untitled Project');
                          setEditingTitle(true);
                        }}
                        className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                        Rename project
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleStartNewProject()}
                        className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5 text-zinc-400" />
                        New conversation
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={!activeProjectId}
                        onClick={() => {
                          setProjectMenuOpen(false);
                          setShowSnapshots(true);
                        }}
                        className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors"
                      >
                        <History className="w-3.5 h-3.5 text-zinc-400" />
                        Version history
                        {snapshots.length > 0 && (
                          <span className="ml-auto text-[10px] font-mono text-zinc-500">{snapshots.length}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={files.length === 0}
                        onClick={() => {
                          setProjectMenuOpen(false);
                          setShowSyncDeploy(true);
                        }}
                        className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors"
                      >
                        <Rocket className="w-3.5 h-3.5 text-violet-400" />
                        Deploy &amp; Domains
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProjectMenuOpen(false);
                          navigate('/settings');
                        }}
                        className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <Settings className="w-3.5 h-3.5 text-zinc-400" />
                        Workspace settings
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProjectMenuOpen(false);
                          navigate('/billing');
                        }}
                        className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <CreditCard className="w-3.5 h-3.5 text-zinc-400" />
                        Plans &amp; billing
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={files.length === 0}
                        onClick={() => {
                          setProjectMenuOpen(false);
                          handleExportProject();
                        }}
                        className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5 text-zinc-400" />
                        Export ZIP
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* Mobile centered project title dropdown */}
        <div className="lg:hidden flex-1 min-w-0 flex items-center justify-center">
          {editingTitle ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleTitleSave();
              }}
              className="w-full max-w-[210px]"
            >
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void handleTitleSave()}
                autoFocus
                aria-label="Project title"
                className="h-7 px-2 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-medium w-full text-center"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setProjectMenuOpen((v) => !v)}
              aria-expanded={projectMenuOpen}
              aria-haspopup="menu"
              className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-sm font-medium max-w-[220px] hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors min-w-0"
            >
              <span className="truncate text-[#09090b] dark:text-[#fafafa]">
                {activeProject?.name ?? 'New Workspace'}
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-zinc-500 shrink-0 transition-transform ${projectMenuOpen ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Workspace settings"
            className="lg:hidden h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>
          <div
            role="group"
            aria-label="Workspace mode"
            className="hidden lg:inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
          >
            {(['plan', 'build'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={`h-7 px-2.5 sm:px-3 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  mode === m
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Interface complexity"
            className="hidden sm:inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
          >
            {(['simple', 'full'] as const).map((vm) => (
              <button
                key={vm}
                type="button"
                onClick={() => setViewMode(vm)}
                aria-pressed={workspaceViewMode === vm}
                className={`h-7 px-2.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  workspaceViewMode === vm
                    ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                    : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                }`}
              >
                {vm}
              </button>
            ))}
          </div>

          {workspaceViewMode === 'full' && (
            <>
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
            </>
          )}
          <button
            type="button"
            onClick={() => setShowSyncDeploy(true)}
            disabled={files.length === 0}
            aria-label="Publish or deploy project"
            className="hidden md:inline-flex h-8 px-3 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium items-center gap-1.5 disabled:opacity-40 whitespace-nowrap transition-colors"
          >
            <Rocket className="w-3.5 h-3.5" />
            Deploy
          </button>
          {workspaceViewMode === 'full' && (
            <>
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
            </>
          )}
        </div>
      </header>

      {/* Main Split-Pane Workspace */}
      <div ref={splitContainerRef} className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT PANE: AI Chat */}
        <section
          aria-label="AI Assistant Chat"
          data-chat-pane
          style={{ ['--chat-w' as string]: `${chatWidthPct}%` }}
          className={`relative w-full lg:w-[var(--chat-w)] lg:min-w-[320px] lg:max-w-[740px] border-r border-zinc-200 dark:border-zinc-800 lg:border-r-0 flex flex-col bg-white dark:bg-[#0d0d10] ${
            mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Persistent AI Provider & Server-Backed Credit Bar */}
          {(() => {
            const bal = billingInfo?.usageBalance ?? null;
            const activePlan = billingInfo?.currentPlan ?? null;
            const hasLimit = Boolean(bal && bal.monthlyAllowance !== null);
            const remaining =
              hasLimit && bal
                ? Math.max(0, (bal.monthlyAllowance ?? 0) + bal.bonusCredits - bal.creditsUsedPeriod)
                : null;
            const estCost = activePlan
              ? mode === 'build'
                ? activePlan.entitlements.creditsPerBuild
                : activePlan.entitlements.creditsPerChat
              : null;
            const lowBalance = remaining !== null && remaining <= 10;
            return (
              <div className="px-3 sm:px-4 h-10 lg:h-9 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#09090b] lg:dark:bg-[#0b0b0d] flex items-center justify-between gap-2 text-xs shrink-0">
                <div className="inline-flex items-center gap-2 min-w-0 text-zinc-600 dark:text-zinc-400">
                  <ProviderLogo
                    providerId={
                      aiProvider === 'auto'
                        ? activeRoutedMeta?.provider || 'auto'
                        : aiProvider
                    }
                    size={15}
                    bare
                  />
                  <span className="font-medium text-[#09090b] dark:text-[#fafafa] shrink-0 truncate max-w-[140px] sm:max-w-[190px]">
                    {aiProvider === 'auto'
                      ? activeRoutedMeta?.label
                        ? `Auto · ${activeRoutedMeta.label}`
                        : 'Auto (Groq)'
                      : aiProvider === 'anthropic'
                      ? 'Claude'
                      : aiProvider === 'openai'
                      ? 'OpenAI'
                      : 'Gemini'}
                  </span>
                  {estCost !== null && (
                    <span className="text-[11px] text-zinc-500 font-mono tabular-nums whitespace-nowrap">
                      · {estCost} cr
                    </span>
                  )}
                  <span className="hidden lg:inline text-zinc-400">·</span>
                  <span className="hidden lg:inline capitalize text-[11px] truncate">{mode} mode</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <div
                    role="group"
                    aria-label="Mobile workspace mode"
                    className="lg:hidden inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                  >
                    {(['plan', 'build'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        aria-pressed={mode === m}
                        className={`h-6 px-2 rounded-md text-[11px] font-medium capitalize transition-colors whitespace-nowrap ${
                          mode === m
                            ? 'bg-violet-600 text-white'
                            : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleStartNewProject()}
                    aria-label="New conversation"
                    title="New conversation"
                    className="lg:hidden h-7 w-7 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectMenuOpen((v) => !v)}
                    className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                      lowBalance
                        ? 'border-violet-500/60 text-violet-600 dark:text-violet-300 bg-violet-500/10'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-violet-500/40 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                    }`}
                    title="View plan, credits, and project actions"
                  >
                    <Coins className={`w-3 h-3 shrink-0 ${lowBalance ? 'text-violet-400' : 'text-zinc-500'}`} />
                    {remaining !== null
                      ? `${remaining.toLocaleString()} credits${lowBalance ? ' · Low' : ''}`
                      : bal && bal.bonusCredits > 0
                      ? `${bal.bonusCredits.toLocaleString()} credits`
                      : user
                      ? 'Billing & credits'
                      : 'Sign in for credits'}
                  </button>
                </div>
              </div>
            );
          })()}

          {aiConfigured === false && (
            <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-xs text-zinc-700 dark:text-zinc-300 flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                AI generation is not configured on the server yet. Add your AI credentials in <strong>Settings</strong> to generate live responses. You can still edit templates and files directly.
              </span>
            </div>
          )}

          <div className="relative flex-1 min-h-0 flex flex-col">
            <div
              ref={chatScrollRef}
              onScroll={handleChatScroll}
              className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-5 space-y-5"
            >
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
                const precedingUserMessage = messages
                  .slice(0, idx)
                  .reverse()
                  .find((item) => item.role === 'user')?.content ?? '';
                const researchReply = !isUser && isResearchRequest(precedingUserMessage);
                const parsedPlan =
                  !isUser && msg.mode === 'plan' && !msg.errorMessage && !researchReply
                    ? parsePlanMessage(msg.content)
                    : null;
                const isLegacyResearchPlan =
                  researchReply &&
                  /^(?:goal|core scope(?: & user flows)?|implementation checklist)\b/im.test(msg.content);
                const displayMarkdown = isLegacyResearchPlan
                  ? 'This earlier reply was incorrectly formatted as a build plan. Your message history is preserved; resend the research request to get a proper research answer.'
                  : parsedPlan
                    ? parsedPlan.cleanText
                    : msg.content;
                const hasFollowupUserMessage = messages
                  .slice(idx + 1)
                  .some((m) => m.role === 'user');
                const hasActiveQuestions = Boolean(parsedPlan?.flow && !hasFollowupUserMessage);
                const canApprovePlan =
                  !isUser &&
                  !researchReply &&
                  msg.mode === 'plan' &&
                  !msg.errorMessage &&
                  idx === messages.length - 1 &&
                  !hasActiveQuestions;

                return (
                  <article key={msg.id} className={isUser ? 'flex justify-end' : 'space-y-2'}>
                    {isUser ? (
                      <div className="max-w-[88%] space-y-2">
                        <div className="rounded-2xl bg-violet-600 text-white px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap shadow-sm">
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
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                table: ({ children }) => (
                                  <div
                                    role="region"
                                    aria-label="Scrollable table"
                                    tabIndex={0}
                                    className="my-4 max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-zinc-200 dark:border-zinc-800"
                                  >
                                    <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                                      {children}
                                    </table>
                                  </div>
                                ),
                                th: ({ children }) => (
                                  <th className="border-b border-zinc-200 bg-zinc-100/80 px-3 py-2.5 font-semibold dark:border-zinc-800 dark:bg-zinc-900/80">
                                    {children}
                                  </th>
                                ),
                                td: ({ children }) => (
                                  <td className="border-b border-zinc-100 px-3 py-2.5 align-top dark:border-zinc-800/70">
                                    {children}
                                  </td>
                                ),
                              }}
                            >
                              {displayMarkdown}
                            </ReactMarkdown>
                          </div>
                        ) : null}

                        {msg.filePaths.length > 0 && (() => {
                          const isLatestBuild = msg.id === lastBuildMsgId;
                          const isExpanded = expandedBuildIds.has(msg.id);
                          const errCount = isLatestBuild
                            ? issues.filter((i) => i.severity === 'error').length
                            : 0;
                          const warnCount = isLatestBuild
                            ? issues.filter((i) => i.severity === 'warning').length
                            : 0;
                          const healthLabel =
                            errCount > 0
                              ? `${errCount} ${errCount === 1 ? 'error' : 'errors'}`
                              : warnCount > 0
                              ? `${warnCount} ${warnCount === 1 ? 'warning' : 'warnings'}`
                              : 'Healthy';
                          return (
                            <div className="border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden bg-zinc-50 dark:bg-[#141418] shadow-sm">
                              <button
                                type="button"
                                onClick={() => toggleBuildExpanded(msg.id)}
                                className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-zinc-100/80 dark:hover:bg-zinc-800/40 transition-colors"
                              >
                                <span className="h-9 w-9 rounded-xl bg-violet-600/15 border border-violet-500/30 inline-flex items-center justify-center shrink-0">
                                  {activeProject ? (
                                    <ProjectThumbnail project={activeProject} size="xs" />
                                  ) : (
                                    <BrandMark size={16} />
                                  )}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-sm font-semibold text-[#09090b] dark:text-[#fafafa] truncate">
                                      {activeProject?.name ?? 'Build update'}
                                    </span>
                                    {isLatestBuild && (
                                      <span
                                        className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md border shrink-0 ${
                                          errCount > 0
                                            ? 'border-rose-500/40 bg-rose-500/10 text-rose-500 dark:text-rose-300'
                                            : warnCount > 0
                                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                                        }`}
                                      >
                                        {errCount > 0 ? (
                                          <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                                        ) : (
                                          <Check className="w-2.5 h-2.5 shrink-0" />
                                        )}
                                        {healthLabel}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-zinc-500 tabular-nums mt-0.5 truncate">
                                    Updated {msg.filePaths.length} {msg.filePaths.length === 1 ? 'file' : 'files'} · Ready to preview
                                  </p>
                                </div>
                                <ChevronRight
                                  className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
                                    isExpanded ? 'rotate-90' : ''
                                  }`}
                                />
                              </button>

                              <div className="px-3.5 pb-3 pt-1 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => toggleBuildExpanded(msg.id)}
                                  className="h-8 flex-1 min-w-[96px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#1c1c22] text-xs font-medium text-[#09090b] dark:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                >
                                  {isExpanded ? 'Hide details' : 'Details'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRightTab('preview');
                                    setMobilePane('preview');
                                  }}
                                  className="h-8 flex-1 min-w-[96px] px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Preview
                                </button>
                                {isLatestBuild && canUndo && (
                                  <button
                                    type="button"
                                    onClick={() => void handleUndoFiles()}
                                    className="h-8 px-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                  >
                                    <Undo2 className="w-3.5 h-3.5" />
                                    Undo
                                  </button>
                                )}
                                {isLatestBuild && (errCount > 0 || warnCount > 0) && (
                                  <button
                                    type="button"
                                    onClick={() => navigate('/doctor')}
                                    className="h-8 px-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                                  >
                                    <Stethoscope className="w-3.5 h-3.5" />
                                    Doctor
                                  </button>
                                )}
                              </div>

                              {isExpanded && (
                                <div className="border-t border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800 bg-white/60 dark:bg-[#0e0e12]">
                                  {msg.filePaths.map((p) => (
                                    <button
                                      key={p}
                                      type="button"
                                      onClick={() => {
                                        const match = files.find((f) => f.path === p);
                                        if (match) setSelectedFileId(match.id);
                                        if (workspaceViewMode === 'simple') setViewMode('full');
                                        setRightTab('code');
                                        setMobilePane('code');
                                      }}
                                      className="w-full px-3.5 py-2 flex items-center justify-between text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors"
                                    >
                                      <span className="inline-flex items-center gap-2 font-mono truncate">
                                        <FileCode2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                                        <span className="truncate">{p}</span>
                                      </span>
                                      <span className="text-zinc-500 shrink-0">Open</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}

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

                        {!isUser && msg.mode === 'plan' && !msg.errorMessage && !researchReply && (() => {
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

            {!streaming && chatFollowUps.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Suggested next steps">
                {chatFollowUps.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      if (chip.action === 'preview') {
                        setRightTab('preview');
                        setMobilePane('preview');
                        return;
                      }
                      if (chip.action === 'capture') {
                        setRightTab('preview');
                        setMobilePane('preview');
                        setAutoCaptureToken((n) => n + 1);
                        return;
                      }
                      if (chip.prompt) {
                        void sendPrompt(chip.prompt, chip.mode ?? mode);
                      }
                    }}
                    className="h-7 px-3 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#141417] text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}

            {streaming && (() => {
              const liveFiles = mode === 'build' ? parsedStreamingBuild?.files ?? [] : [];
              const liveSummary = mode === 'build' ? parsedStreamingBuild?.summary : '';
              const parsedStream = mode !== 'build' && streamingText ? parsePlanMessage(streamingText) : null;
              const activeProviderLabel =
                aiProvider === 'auto'
                  ? activeRoutedMeta?.label || 'Auto (Groq)'
                  : aiProvider === 'anthropic'
                  ? 'Claude'
                  : aiProvider === 'openai'
                  ? 'OpenAI'
                  : 'Gemini';


              return (
                <div className="space-y-2.5">
                  {activeStreamOperationType === 'chat' ? (
                    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400" role="status" aria-live="polite">
                      <span className="relative flex h-2 w-2 shrink-0">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-40" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-violet-500" />
                      </span>
                      <span>{previewAiStatusText || 'Replying...'}</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">{activeProviderLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{previewAiStatusText || (mode === 'build' ? 'Building your app...' : 'Preparing your plan...')}</span>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-violet-200/80 bg-violet-50 px-2 py-1 text-[10px] font-medium text-violet-700 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-300">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-500" />
                        IN PROGRESS
                      </span>
                    </div>
                  )}

                  {activeStreamOperationType !== 'chat' && streamActivities.length > 0 && (
                    <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm dark:border-zinc-800 dark:bg-[#101014]" aria-label="AI task activity">
                      <button
                        type="button"
                        onClick={() => setStepsExpanded((value) => !value)}
                        aria-expanded={stepsExpanded}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/70"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                            <Wrench className="h-4 w-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100">AI activity</span>
                            <span className="mt-0.5 block text-[11px] text-zinc-500 dark:text-zinc-400">
                              {streamActivities.length} real {streamActivities.length === 1 ? 'update' : 'updates'} from this task
                            </span>
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="rounded-full bg-zinc-100 px-2 py-1 text-[10px] font-medium tabular-nums text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">{streamActivities.length}</span>
                          <ChevronDown className={`h-4 w-4 text-zinc-400 transition-transform duration-200 ${stepsExpanded ? 'rotate-180' : ''}`} />
                        </span>
                      </button>
                      {stepsExpanded && (
                        <div className="border-t border-zinc-100 px-3.5 py-3 dark:border-zinc-800/80">
                          <ol className="space-y-3">
                            {streamActivities.map((activity, idx) => (
                              <li key={`${activity.category}-${activity.message}-${idx}`} className="flex items-start gap-3">
                                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${activity.category === 'tool' ? 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300' : 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300'}`}>
                                  {activity.category === 'tool' ? <Wrench className="h-3.5 w-3.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                                </span>
                                <span className="min-w-0 flex-1 pt-0.5 text-xs leading-5 text-zinc-600 dark:text-zinc-300">{activity.message}</span>
                              </li>
                            ))}
                          </ol>
                          <p className="mt-3 border-t border-zinc-100 pt-2.5 text-[10px] text-zinc-400 dark:border-zinc-800/80 dark:text-zinc-500">
                            Activity reflects events reported by the AI provider and connected tools.
                          </p>
                        </div>
                      )}
                    </section>
                  )}

                  {mode === 'build' && liveSummary && (
                    <div className="aigo-prose text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap text-xs sm:text-sm px-1">
                      {liveSummary}
                    </div>
                  )}
                  {mode !== 'build' && parsedStream?.cleanText && (
                    <div className="aigo-prose text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap text-sm px-1">
                      {parsedStream.cleanText}
                    </div>
                  )}
                </div>
              );
            })()}
            <div ref={bottomRef} />
            </div>

            {showScrollBottom && (
              <button
                type="button"
                onClick={() => {
                  const el = chatScrollRef.current;
                  if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
                }}
                aria-label="Scroll to latest message"
                className="absolute right-4 bottom-3 h-8 w-8 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white/95 dark:bg-[#16161a]/95 text-[#09090b] dark:text-[#fafafa] shadow-lg inline-flex items-center justify-center hover:scale-105 transition-transform z-20"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Server-backed Credit Estimate & Approval Strip */}
          {user && (creditEstimate || pendingCreditApproval) && (
            <div className="px-3 py-2 border-t border-zinc-800/80 bg-[#0d0d10] space-y-2 shrink-0">
              {pendingCreditApproval ? (
                <div className="rounded-xl border border-violet-500/45 bg-violet-500/10 p-3 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#fafafa]">
                        Approval required · {pendingCreditApproval.estimate.label}
                      </p>
                      <p className="text-zinc-300 mt-0.5">
                        Estimated cost:{' '}
                        <span className="font-mono font-semibold text-violet-300">
                          {pendingCreditApproval.estimate.estimatedCredits} cr
                        </span>
                        {pendingCreditApproval.estimate.includedRetries > 0
                          ? ` · ${pendingCreditApproval.estimate.includedRetries} free retry`
                          : ''}
                        {' · '}
                        <span className="uppercase text-[10px] tracking-[0.1em] text-zinc-400">
                          {pendingCreditApproval.estimate.pricingStatus}
                        </span>
                      </p>
                      {pendingCreditApproval.estimate.chargeOnFailedAiAttempt && (
                        <p className="text-[11px] text-amber-300/90 mt-1">
                          Approved credits are charged if the AI runs and fails after retries. Platform errors before AI runs are released.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingCreditApproval(null)}
                      className="h-7 px-3 rounded-lg border border-zinc-700 text-zinc-300 hover:border-zinc-500 text-[11px]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const p = pendingCreditApproval;
                        setPendingCreditApproval(null);
                        void sendPrompt(
                          p.prompt,
                          p.mode,
                          p.attachments,
                          p.toolContext,
                          p.screenshots,
                          Math.max(p.estimate.estimatedCredits, 1),
                          p.operationType === 'build' || p.operationType === 'chat' || p.operationType === 'edit' || p.operationType === 'fix_error'
                            ? p.operationType
                            : 'chat',
                          p.complexity
                        );
                      }}
                      className="h-7 px-3.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-medium text-[11px]"
                    >
                      Approve &amp; Run
                    </button>
                  </div>
                </div>
              ) : (
                creditEstimate && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <Coins className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <RichSelect
                        ariaLabel={mode === 'build' ? 'Build complexity tier' : 'Chat complexity tier'}
                        value={activeComplexity}
                        onChange={(val) => {
                          if (mode === 'build') setBuildComplexity(val);
                          else setChatComplexity(val);
                        }}
                        direction="up"
                        size="xs"
                        triggerClassName="border-zinc-800 bg-[#141418] text-zinc-200"
                        menuClassName="min-w-[230px]"
                        options={
                          mode === 'build'
                            ? [
                                { value: 'simple', label: 'Simple build', description: 'Single-page update or landing view' },
                                { value: 'standard', label: 'Standard build', description: 'Typical app or business site' },
                                { value: 'complex', label: 'Complex build', description: 'Multi-workflow app or backend' },
                                { value: 'major_rebuild', label: 'Major rebuild', description: 'Full redesign or restructure' },
                              ]
                            : [
                                { value: 'simple', label: 'Simple chat', description: 'Quick answer per response' },
                                { value: 'technical', label: 'Technical', description: 'Architecture & debugging help' },
                                { value: 'code_explanation', label: 'Code explanation', description: 'Line-by-line walkthrough' },
                                { value: 'complex_code', label: 'Complex code', description: 'Deeper code generation' },
                                { value: 'large_analysis', label: 'Large analysis', description: 'Multi-file project review' },
                                { value: 'agent_task', label: 'Agent task', description: 'Estimated & approved first', badge: 'Approval' },
                              ]
                        }
                      />
                      <span className="font-mono tabular-nums text-zinc-200">
                        {creditEstimate.requiresApproval
                          ? 'Approval req.'
                          : `${creditEstimate.estimatedCredits} cr`}
                      </span>
                      <span className="hidden sm:inline text-[10px] uppercase tracking-[0.1em] text-zinc-500">
                        {creditEstimate.pricingStatus}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-[10px] font-mono tabular-nums text-zinc-400">
                      <span>
                        Sub {creditEstimate.wallet.subscriptionCredits} · Pack {creditEstimate.wallet.purchasedCredits}
                        {creditEstimate.wallet.reservedCredits > 0 ? ` · Hold ${creditEstimate.wallet.reservedCredits}` : ''}
                      </span>
                      {!creditEstimate.modelAllowed && (
                        <span className="text-amber-300 font-sans">Plan upgrade needed</span>
                      )}
                      {creditEstimate.modelAllowed && !creditEstimate.sufficientCredits && (
                        <button
                          type="button"
                          onClick={() => navigate('/billing')}
                          className="text-violet-300 underline font-sans"
                        >
                          Top up
                        </button>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>
          )}

          <WorkspaceChatComposer
            mode={mode}
            onChangeMode={setMode}
            value={composer}
            onChangeValue={setComposer}
            streaming={streaming}
            aiError={aiError}
            aiProvider={aiProvider}
            aiProviders={aiProviders}
            onChangeProvider={setAiProvider}
            reasoning={reasoning}
            onChangeReasoning={setReasoning}
            workspaceId={activeWorkspaceId}
            projectId={activeProjectId}
            selectedConnectorIds={selectedConnectorIds}
            onChangeSelectedConnectorIds={setSelectedConnectorIds}
            queuedAttachments={queuedAttachments}
            onChangeQueuedAttachments={setQueuedAttachments}
            queuedToolContext={queuedToolContext}
            onChangeQueuedToolContext={setQueuedToolContext}
            onOpenDrivePicker={() => setShowDrivePicker(true)}
            onOpenFigmaImport={() => setShowFigmaImport(true)}
            onOpenIntegrations={() => navigate('/integrations')}
            onUpgradeClick={() => navigate('/billing')}
            onSubmit={() => {
              const atts = queuedAttachments;
              const tools = queuedToolContext;
              setQueuedAttachments([]);
              setQueuedToolContext([]);
              void sendPrompt(composer, undefined, atts, tools);
            }}
            onStop={() => abortRef.current?.abort()}
          />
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
            {workspaceViewMode === 'simple' ? (
              <div className="flex items-center justify-between w-full gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#09090b] dark:text-[#fafafa]">
                  <Eye className="w-3.5 h-3.5 text-zinc-500" />
                  Live Preview
                </span>
                <button
                  type="button"
                  onClick={() => setViewMode('full')}
                  className="h-6 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Switch to Full view
                </button>
              </div>
            ) : (
              <>
                <div role="tablist" aria-label="Workbench view" className="flex items-center gap-1">
                  {([
                    { id: 'preview', label: 'Preview', icon: Eye },
                    { id: 'code', label: 'Code', icon: Code2 },
                    { id: 'files', label: `Files (${files.length})`, icon: FolderOpen },
                    { id: 'gallery', label: `Shots (${projectScreenshots.length})`, icon: ImageIcon },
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
              </>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            {/* Keep PreviewPane persistently mounted so switching tabs never destroys or reloads the live iframe */}
            <div className={`h-full flex-col ${mobilePane === 'preview' ? 'flex' : 'hidden'} ${rightTab === 'preview' ? 'lg:flex' : 'lg:hidden'}`}>
                {visualEditNotice && (
                  <div className="px-3.5 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] text-[11px] text-zinc-700 dark:text-zinc-200 flex items-center justify-between gap-2 shrink-0">
                    <span className="truncate">{visualEditNotice}</span>
                    <button
                      type="button"
                      onClick={() => setVisualEditNotice(null)}
                      aria-label="Dismiss visual edit notice"
                      className="p-0.5 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {buildReport && (
                  <div
                    role="status"
                    className={`px-3.5 py-2 border-b text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0 ${
                      buildReport.status === 'failed'
                        ? 'border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-900 text-[#09090b] dark:text-[#fafafa]'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {buildReport.status === 'passed' ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate font-medium">Auto-check: {buildReport.summary}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {buildReport.fixPrompt && (
                        <button
                          type="button"
                          disabled={streaming}
                          onClick={() => {
                            const prompt = buildReport.fixPrompt;
                            setBuildReport(null);
                            setMobilePane('chat');
                            void sendPrompt(prompt, 'build');
                          }}
                          className="h-6 px-2.5 rounded-md bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-[10px] font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                        >
                          <Wrench className="w-3 h-3" />
                          Fix with AI
                        </button>
                      )}
                      {canUndo && buildReport.status === 'failed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setBuildReport(null);
                            void handleUndoFiles();
                          }}
                          className="h-6 px-2 rounded-md border border-zinc-300 dark:border-zinc-700 text-[10px] font-medium inline-flex items-center gap-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                        >
                          <Undo2 className="w-3 h-3" />
                          Undo build
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate('/testing')}
                        className="h-6 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 text-[10px] hover:bg-zinc-100 dark:hover:bg-zinc-900"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setBuildReport(null)}
                        aria-label="Dismiss auto-check summary"
                        className="p-0.5 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
                <div className="flex-1 min-h-0">
                  <PreviewPane
                    projectId={activeProjectId}
                    files={files}
                    entryFile={activeProject?.entryFile ?? 'index.html'}
                    issues={issues}
                    reloadToken={previewReloadToken}
                    onFixWithAi={handleFixPreviewErrors}
                    fixingBusy={streaming}
                    onQuickPrompt={(prompt, nextMode, atts, quickLabel) => {
                      pendingQuickLabelRef.current = quickLabel ?? null;
                      void sendPrompt(prompt, nextMode ?? 'build', atts ?? []);
                    }}
                    undoToast={
                      previewUndoToast
                        ? {
                            message: previewUndoToast.message,
                            canUndo,
                            onUndo: () => {
                              setPreviewUndoToast(null);
                              void handleUndoFiles();
                            },
                            onDismiss: () => setPreviewUndoToast(null),
                          }
                        : null
                    }
                    onOpenDoctor={() => navigate('/doctor')}
                    onOpenHistory={() => setShowSnapshots(true)}
                    onStopAi={() => abortRef.current?.abort()}
                    aiStatusText={previewAiStatusText}
                    onBackToChat={() => setMobilePane('chat')}
                    onPublish={() => setShowSyncDeploy(true)}
                    onCaptureScreenshot={(shot) => void handleCaptureComplete(shot)}
                    onElementSelected={(element, shot) =>
                      setVisualEditState({ screenshot: shot, element })
                    }
                    onApplyDirectEdit={(edit) => void handleApplyDirectEdit(edit)}
                    onResetVisualOverride={(selector) => void handleResetVisualOverride(selector)}
                    onRuntimeErrorsChange={handlePreviewRuntimeErrors}
                    autoCaptureToken={autoCaptureToken}
                    projectName={activeProject?.name ?? 'Application'}
                    deploymentUrl={latestDeployment.url}
                    deploymentStatus={latestDeployment.status}
                    commentAuthor={user?.displayName || user?.email?.split('@')[0] || 'You'}
                  />
                </div>
              </div>

            {/* Show code editor */}
            {((mobilePane === 'code' && rightTab === 'code') || rightTab === 'code') && (
              <div className={`h-full flex-col ${mobilePane === 'code' && rightTab === 'code' ? 'flex' : 'hidden'} ${rightTab === 'code' ? 'lg:flex' : 'lg:hidden'}`}>
                <div className="lg:hidden px-3 h-10 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRightTab('files')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    All files
                  </button>
                  <span className="text-xs font-mono text-zinc-500 truncate max-w-[180px]">
                    {selectedFile?.path ?? 'Code'}
                  </span>
                </div>
                <div className="flex-1 min-h-0 flex">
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
              </div>
            )}

            {/* Files explorer view */}
            {((mobilePane === 'code' && rightTab === 'files') || rightTab === 'files') && (
              <div className={`flex-col h-full bg-white dark:bg-[#0b0b0d] p-4 sm:p-6 overflow-y-auto space-y-5 ${mobilePane === 'code' && rightTab === 'files' ? 'flex' : 'hidden'} ${rightTab === 'files' ? 'lg:flex' : 'lg:hidden'}`}>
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

            {/* Screenshot gallery view */}
            {rightTab === 'gallery' && (
              <div className="hidden lg:flex flex-col h-full bg-white dark:bg-[#0b0b0d] p-6 overflow-y-auto space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-sm font-semibold">Screenshot gallery</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Real rendered captures from Live Preview. Compare before/after, annotate, or attach to follow-up prompts.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRightTab('preview');
                      setAutoCaptureToken((n) => n + 1);
                    }}
                    disabled={files.length === 0}
                    className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Capture preview
                  </button>
                </div>

                {projectScreenshots.length === 0 ? (
                  <div className="border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl p-10 text-center space-y-2">
                    <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">No screenshots captured yet</p>
                    <p className="text-xs text-zinc-500">
                      Run a Build or click Capture in the Live Preview toolbar to save real rendered snapshots.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {projectScreenshots.map((shot, idx) => {
                      const prevShot = idx > 0 ? projectScreenshots[idx - 1] : null;
                      return (
                        <div
                          key={shot.id}
                          className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-zinc-50/40 dark:bg-[#111113] flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => setViewerState({ screenshot: shot, compareWith: prevShot })}
                            className="aspect-video w-full bg-zinc-950 overflow-hidden text-left hover:opacity-95 transition-opacity"
                          >
                            <img
                              src={shot.dataUrl}
                              alt={shot.label}
                              className="w-full h-full object-cover object-top"
                            />
                          </button>
                          <div className="p-3 space-y-2.5 border-t border-zinc-200 dark:border-zinc-800">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-medium truncate">{shot.label}</p>
                                <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
                                  {shot.viewport} · {shot.width}×{shot.height} · {formatBytes(shot.sizeBytes)}
                                </p>
                              </div>
                              <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                                {new Date(shot.createdAt).toLocaleTimeString()}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewerState({ screenshot: shot, compareWith: null })}
                                className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                              >
                                <Eye className="w-3 h-3" /> View
                              </button>
                              {prevShot && (
                                <button
                                  type="button"
                                  onClick={() => setViewerState({ screenshot: shot, compareWith: prevShot })}
                                  className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                                >
                                  <GitCompare className="w-3 h-3" /> Compare
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setVisualEditState({ screenshot: shot })}
                                className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                              >
                                <Pencil className="w-3 h-3" /> Annotate
                              </button>
                              <button
                                type="button"
                                onClick={() => queueScreenshotAsAttachment(shot)}
                                className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                              >
                                <Paperclip className="w-3 h-3" /> Attach
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  triggerScreenshotDownload(
                                    shot.dataUrl,
                                    buildScreenshotFilename(
                                      activeProject?.name ?? 'aigobuild-project',
                                      shot.viewport,
                                      shot.createdAt,
                                      Boolean(shot.annotated)
                                    )
                                  )
                                }
                                className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                              >
                                <Download className="w-3 h-3" /> PNG
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Sleek 5-icon Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Workspace mobile navigation"
        className="lg:hidden shrink-0 border-t border-zinc-200 dark:border-zinc-800/90 bg-white/95 dark:bg-[#09090b]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-13">
          <button
            type="button"
            onClick={() => setMobilePane('chat')}
            aria-label="Chat"
            aria-current={mobilePane === 'chat' ? 'page' : undefined}
            className={`relative flex items-center justify-center transition-colors ${
              mobilePane === 'chat'
                ? 'text-violet-600 dark:text-violet-400'
                : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-zinc-200'
            }`}
          >
            {mobilePane === 'chat' && (
              <span className="absolute top-0 left-3 right-3 h-[2px] rounded-full bg-violet-600 dark:bg-violet-400" />
            )}
            <MessageSquare className="w-5 h-5" strokeWidth={mobilePane === 'chat' ? 2.1 : 1.7} />
            {streaming && mobilePane !== 'chat' && (
              <span className="absolute top-2.5 right-[28%] w-1.5 h-1.5 rounded-full bg-violet-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobilePane('preview');
              setRightTab('preview');
            }}
            aria-label="Preview"
            aria-current={mobilePane === 'preview' ? 'page' : undefined}
            className={`relative flex items-center justify-center transition-colors ${
              mobilePane === 'preview'
                ? 'text-violet-600 dark:text-violet-400'
                : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-zinc-200'
            }`}
          >
            {mobilePane === 'preview' && (
              <span className="absolute top-0 left-3 right-3 h-[2px] rounded-full bg-violet-600 dark:bg-violet-400" />
            )}
            <Eye className="w-5 h-5" strokeWidth={mobilePane === 'preview' ? 2.1 : 1.7} />
          </button>

          <button
            type="button"
            onClick={() => {
              if (workspaceViewMode === 'simple') setViewMode('full');
              setMobilePane('code');
              setRightTab((prev) => (prev === 'code' ? 'code' : 'files'));
            }}
            aria-label="Files"
            aria-current={mobilePane === 'code' ? 'page' : undefined}
            className={`relative flex items-center justify-center transition-colors ${
              mobilePane === 'code'
                ? 'text-violet-600 dark:text-violet-400'
                : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-zinc-200'
            }`}
          >
            {mobilePane === 'code' && (
              <span className="absolute top-0 left-3 right-3 h-[2px] rounded-full bg-violet-600 dark:bg-violet-400" />
            )}
            <FolderOpen className="w-5 h-5" strokeWidth={mobilePane === 'code' ? 2.1 : 1.7} />
          </button>

          <button
            type="button"
            onClick={() => navigate('/database')}
            aria-label="Database"
            className="relative flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-zinc-200 transition-colors"
          >
            <Database className="w-5 h-5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => setShowSyncDeploy(true)}
            aria-label="Deploy"
            className="relative flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-zinc-200 transition-colors"
          >
            <Rocket className="w-5 h-5" strokeWidth={1.7} />
            {files.length > 0 && latestDeployment.status === 'ready' && (
              <span className="absolute top-2.5 right-[28%] w-1.5 h-1.5 rounded-full bg-emerald-500" />
            )}
          </button>
        </div>
      </nav>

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
          onClose={() => {
            setShowSyncDeploy(false);
            refreshDeploymentStatus();
          }}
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
              const el = visualEditState.element;
              const elementContext = el
                ? [
                    `Selected element context:`,
                    `- Tag: <${el.tag}>`,
                    `- Selector: ${el.selector}`,
                    el.id ? `- ID: #${el.id}` : '',
                    el.className ? `- Classes: ${el.className}` : '',
                    el.src ? `- Image src: ${el.src}` : '',
                    el.text ? `- Text: "${el.text}"` : '',
                    `- Computed styles: color=${el.styles.color}, bg=${el.styles.backgroundColor}, fontSize=${el.styles.fontSize}, padding=${el.styles.padding}, display=${el.styles.display || 'auto'}`,
                    `Modify the actual source code targeting this specific element.`,
                  ]
                    .filter(Boolean)
                    .join('\n')
                : '';
              const finalPrompt = elementContext ? `${prompt}\n\n${elementContext}` : prompt;
              await sendPrompt(finalPrompt, 'build', attachments, [], [stored]);
            })();
          }}
        />
      )}
    </div>
  );
}
