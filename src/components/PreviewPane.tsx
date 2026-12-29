import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import html2canvas from 'html2canvas';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Filter,
  Globe,
  History,
  LayoutTemplate,
  Loader2,
  Maximize2,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MoreHorizontal,
  MousePointer2,
  Palette,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Square,
  Stethoscope,
  Tablet,
  Terminal,
  Trash2,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AiMode,
  BuildCheckIssue,
  ProjectFile,
  PromptAttachment,
  ScreenshotAttachment,
} from '../types';
import { BrandMark } from './BrandMark';
import { PromptLibraryModal } from './PromptLibraryModal';
import type { SelectedElementInfo } from './VisualEditModal';
import { VisualEditPanel } from './VisualEditPanel';
import { readFileAsAttachment } from '../utils/attachmentReader';
import { validateAttachmentFile } from '../utils/heroPrompts';
import { buildPreviewDocument } from '../utils/previewBuilder';
import { buildPreviewQuickActions, type PreviewQuickAction } from '../utils/previewQuickActions';
import { parseImageDataUrl, sanitizeSnapshotHtml } from '../utils/screenshotUtils';
import {
  applySlashCommand,
  extractSlashQuery,
  filterSlashCommands,
  type SlashCommand,
} from '../utils/slashCommands';
import {
  extractVisualEditRules,
  type ElementStylePatch,
  type VisualElementEdit,
} from '../utils/visualEdits';

type ViewportSize = 'desktop' | 'tablet' | 'mobile';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type WindowWithSpeech = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

interface RuntimeError {
  kind: 'runtime' | 'console';
  message: string;
  line: number | null;
  time: number;
}

interface PreviewComment {
  id: string;
  text: string;
  author: string;
  resolved: boolean;
  createdAt: number;
}

function readPreviewComments(projectId: string | null | undefined): PreviewComment[] {
  if (!projectId) return [];
  try {
    const raw = localStorage.getItem(`aigobuild.preview.comments.${projectId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePreviewComments(projectId: string | null | undefined, items: PreviewComment[]): void {
  if (!projectId) return;
  try {
    localStorage.setItem(`aigobuild.preview.comments.${projectId}`, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

interface DomSnapshotPayload {
  html: string;
  backgroundColor: string;
  viewportWidth: number;
  viewportHeight: number;
  scrollHeight: number;
  scrollY: number;
}

const VIEWPORT_META: Record<
  ViewportSize,
  { label: string; widthText: string; widthClass: string; fallbackWidth: number }
> = {
  desktop: {
    label: 'Desktop preview',
    widthText: '100%',
    widthClass: 'w-full',
    fallbackWidth: 1280,
  },
  tablet: {
    label: 'Tablet preview',
    widthText: '768px',
    widthClass: 'w-[768px] max-w-full border-x border-zinc-200 dark:border-zinc-800 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.45)] lg:my-4 lg:rounded-2xl lg:overflow-hidden lg:border lg:h-[calc(100%-2rem)]',
    fallbackWidth: 768,
  },
  mobile: {
    label: 'Mobile preview',
    widthText: '390px',
    widthClass: 'w-[390px] max-w-full border-x border-zinc-200 dark:border-zinc-800 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.55)] lg:my-4 lg:rounded-[28px] lg:overflow-hidden lg:border-4 lg:border-zinc-800 lg:h-[calc(100%-2rem)]',
    fallbackWidth: 390,
  },
};

const MAX_PNG_BYTES_BEFORE_JPEG = 1.5 * 1024 * 1024;

function renderQuickActionIcon(key: PreviewQuickAction['iconKey']) {
  switch (key) {
    case 'wrench':
      return <Wrench className="w-3.5 h-3.5 shrink-0" />;
    case 'palette':
      return <Palette className="w-3.5 h-3.5 shrink-0" />;
    case 'cart':
      return <ShoppingBag className="w-3.5 h-3.5 shrink-0" />;
    case 'sparkles':
      return <Sparkles className="w-3.5 h-3.5 shrink-0" />;
    case 'pointer':
      return <MousePointer2 className="w-3.5 h-3.5 shrink-0" />;
    case 'layout':
      return <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />;
    case 'camera':
      return <Camera className="w-3.5 h-3.5 shrink-0" />;
    case 'smartphone':
      return <Smartphone className="w-3.5 h-3.5 shrink-0" />;
    case 'filter':
      return <Filter className="w-3.5 h-3.5 shrink-0" />;
    case 'shield':
      return <ShieldCheck className="w-3.5 h-3.5 shrink-0" />;
  }
}

async function rasterizeDomSnapshot(
  snapshot: DomSnapshotPayload,
  fallbackWidth: number
): Promise<{
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  sizeBytes: number;
}> {
  const safeHtml = sanitizeSnapshotHtml(snapshot.html);
  const parser = new DOMParser();
  const parsedDoc = parser.parseFromString(safeHtml, 'text/html');

  const renderWidth = Math.max(320, Math.min(1600, Math.round(snapshot.viewportWidth || fallbackWidth)));
  const renderHeight = Math.max(480, Math.min(960, Math.round(snapshot.viewportHeight || 720)));

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '-100000px';
  host.style.top = '0';
  host.style.width = `${renderWidth}px`;
  host.style.height = `${renderHeight}px`;
  host.style.overflow = 'hidden';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';
  host.style.backgroundColor = snapshot.backgroundColor || '#ffffff';

  const stage = document.createElement('div');
  stage.style.width = `${renderWidth}px`;
  stage.style.minHeight = `${renderHeight}px`;
  stage.style.backgroundColor = snapshot.backgroundColor || '#ffffff';
  stage.style.transform = snapshot.scrollY > 0 ? `translateY(-${snapshot.scrollY}px)` : '';

  const styleNodes = parsedDoc.head.querySelectorAll('style');
  styleNodes.forEach((node) => {
    const styleEl = document.createElement('style');
    styleEl.textContent = (node.textContent || '').replace(
      /\b(html|body)\b/g,
      '.aigo-snap-root'
    );
    host.appendChild(styleEl);
  });

  const snapBody = parsedDoc.body;
  stage.className = `aigo-snap-root ${snapBody.className || ''}`.trim();
  const inlineBodyStyle = snapBody.getAttribute('style');
  if (inlineBodyStyle) {
    stage.setAttribute(
      'style',
      `${stage.getAttribute('style') || ''};${inlineBodyStyle}`
    );
  }
  stage.innerHTML = snapBody.innerHTML;
  stage.querySelectorAll('script,iframe,object,embed').forEach((el) => el.remove());

  host.appendChild(stage);
  document.body.appendChild(host);

  try {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

    const canvas = await html2canvas(host, {
      backgroundColor: snapshot.backgroundColor || '#ffffff',
      scale: 1,
      useCORS: true,
      allowTaint: false,
      logging: false,
      width: renderWidth,
      height: renderHeight,
      windowWidth: renderWidth,
      windowHeight: renderHeight,
    });

    let dataUrl = canvas.toDataURL('image/png');
    let parsed = parseImageDataUrl(dataUrl);
    let mimeType: 'image/png' | 'image/jpeg' = 'image/png';

    if (!parsed || parsed.approxBytes > MAX_PNG_BYTES_BEFORE_JPEG) {
      const jpegUrl = canvas.toDataURL('image/jpeg', 0.86);
      const jpegParsed = parseImageDataUrl(jpegUrl);
      if (jpegParsed) {
        dataUrl = jpegUrl;
        parsed = jpegParsed;
        mimeType = 'image/jpeg';
      }
    }

    return {
      dataUrl,
      mimeType,
      width: canvas.width || renderWidth,
      height: canvas.height || renderHeight,
      sizeBytes: parsed?.approxBytes ?? Math.round((dataUrl.length * 3) / 4),
    };
  } finally {
    host.remove();
  }
}

export function PreviewPane({
  files,
  entryFile = 'index.html',
  issues,
  reloadToken,
  onFixWithAi,
  fixingBusy = false,
  onQuickPrompt,
  onStopAi,
  aiStatusText,
  undoToast,
  onOpenDoctor,
  onBackToChat,
  onPublish,
  onCaptureScreenshot,
  onElementSelected,
  onApplyDirectEdit,
  onResetVisualOverride,
  onRuntimeErrorsChange,
  onPreviewReady,
  autoCaptureToken = 0,
  projectId,
  projectName = 'Application',
  deploymentUrl,
  deploymentStatus = 'draft',
  onOpenHistory,
  commentAuthor = 'You',
}: {
  files: ProjectFile[];
  entryFile?: string;
  issues: BuildCheckIssue[];
  reloadToken?: number;
  onFixWithAi?: (errorSummary: string) => void;
  fixingBusy?: boolean;
  onQuickPrompt?: (
    prompt: string,
    mode?: AiMode,
    attachments?: PromptAttachment[],
    quickActionLabel?: string
  ) => void;
  onStopAi?: () => void;
  aiStatusText?: string | null;
  undoToast?: {
    message: string;
    canUndo: boolean;
    onUndo: () => void;
    onDismiss: () => void;
  } | null;
  onOpenDoctor?: () => void;
  onBackToChat?: () => void;
  onPublish?: () => void;
  onCaptureScreenshot?: (shot: ScreenshotAttachment) => void;
  onElementSelected?: (el: SelectedElementInfo, shot: ScreenshotAttachment) => void;
  onApplyDirectEdit?: (edit: VisualElementEdit) => void;
  onResetVisualOverride?: (selector: string) => void;
  onRuntimeErrorsChange?: (errors: Array<{ kind: 'runtime' | 'console'; message: string; line: number | null }>) => void;
  onPreviewReady?: () => void;
  autoCaptureToken?: number;
  projectId?: string | null;
  projectName?: string;
  deploymentUrl?: string | null;
  deploymentStatus?: 'draft' | 'deploying' | 'ready' | 'error';
  onOpenHistory?: () => void;
  commentAuthor?: string;
}) {
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [nonce, setNonce] = useState(0);
  const [frameLoading, setFrameLoading] = useState(true);
  const [errorToastDismissed, setErrorToastDismissed] = useState(false);
  const [runtimeErrors, setRuntimeErrors] = useState<RuntimeError[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [inspectMode, setInspectMode] = useState(false);
  const [selectedEl, setSelectedEl] = useState<SelectedElementInfo | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [urlCopied, setUrlCopied] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [publishSheetOpen, setPublishSheetOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<PreviewComment[]>(() => readPreviewComments(projectId));
  const [commentQuery, setCommentQuery] = useState('');
  const [commentDraft, setCommentDraft] = useState('');

  // Floating AI Bar state
  const [aiBarCollapsed, setAiBarCollapsed] = useState(false);
  const [inlinePrompt, setInlinePrompt] = useState('');
  const [inlineAttachments, setInlineAttachments] = useState<PromptAttachment[]>([]);
  const [inlineMenuOpen, setInlineMenuOpen] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inlineFocused, setInlineFocused] = useState(false);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [listening, setListening] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const inlineFileInputRef = useRef<HTMLInputElement | null>(null);
  const inlineMenuRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const pendingCapturesRef = useRef<
    Map<
      string,
      {
        resolve: (snap: DomSnapshotPayload) => void;
        reject: (err: Error) => void;
        timer: number;
      }
    >
  >(new Map());
  const handledAutoCaptureRef = useRef<number>(0);
  const pendingAutoCaptureRef = useRef<boolean>(false);

  const built = useMemo(() => buildPreviewDocument(files, entryFile), [files, entryFile]);

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as WindowWithSpeech;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  useEffect(() => {
    if (!inlineMenuOpen) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (inlineMenuRef.current && !inlineMenuRef.current.contains(ev.target as Node)) {
        setInlineMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [inlineMenuOpen]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // noop
      }
    };
  }, []);

  const openInNewTab = useCallback(() => {
    if (!built.hasEntry) return;
    const blob = new Blob([built.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }, [built.hasEntry, built.html]);

  const prevKey = `${built.html.length}-${nonce}-${reloadToken ?? 0}`;
  const [lastKey, setLastKey] = useState(prevKey);
  if (lastKey !== prevKey) {
    setLastKey(prevKey);
    if (runtimeErrors.length > 0) setRuntimeErrors([]);
    if (inspectMode) setInspectMode(false);
    if (selectedEl) setSelectedEl(null);
    setFrameLoading(built.hasEntry);
    setErrorToastDismissed(false);
  }

  useEffect(() => {
    setComments(readPreviewComments(projectId));
  }, [projectId]);

  useEffect(() => {
    if (!frameLoading || !built.hasEntry) return;
    const t = window.setTimeout(() => setFrameLoading(false), 3500);
    return () => window.clearTimeout(t);
  }, [frameLoading, built.hasEntry, prevKey]);

  const previewSlug = useMemo(() => {
    const base = projectName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return base || 'app';
  }, [projectName]);

  const displayUrl = deploymentUrl || `https://${previewSlug}.aigobuild.app`;

  const copyDisplayUrl = useCallback(() => {
    void navigator.clipboard.writeText(displayUrl);
    setUrlCopied(true);
    window.setTimeout(() => setUrlCopied(false), 1600);
  }, [displayUrl]);

  const handleAddComment = (e: FormEvent) => {
    e.preventDefault();
    const clean = commentDraft.trim();
    if (!clean) return;
    const next: PreviewComment[] = [
      {
        id: `cmt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        text: clean,
        author: commentAuthor,
        resolved: false,
        createdAt: Date.now(),
      },
      ...comments,
    ];
    setComments(next);
    writePreviewComments(projectId, next);
    setCommentDraft('');
  };

  const toggleCommentResolved = (id: string) => {
    const next = comments.map((c) => (c.id === id ? { ...c, resolved: !c.resolved } : c));
    setComments(next);
    writePreviewComments(projectId, next);
  };

  const deleteComment = (id: string) => {
    const next = comments.filter((c) => c.id !== id);
    setComments(next);
    writePreviewComments(projectId, next);
  };

  const filteredComments = useMemo(() => {
    const q = commentQuery.trim().toLowerCase();
    if (!q) return comments;
    return comments.filter(
      (c) => c.text.toLowerCase().includes(q) || c.author.toLowerCase().includes(q)
    );
  }, [comments, commentQuery]);

  const openCommentsCount = useMemo(
    () => comments.filter((c) => !c.resolved).length,
    [comments]
  );

  useEffect(() => {
    onRuntimeErrorsChange?.(
      runtimeErrors.map((e) => ({ kind: e.kind, message: e.message, line: e.line }))
    );
  }, [onRuntimeErrorsChange, runtimeErrors]);

  const savedOverrides = useMemo(() => {
    const entry = files.find((f) => f.path === entryFile) || files.find((f) => f.path.endsWith('.html'));
    return entry ? extractVisualEditRules(entry.content) : {};
  }, [entryFile, files]);

  useEffect(() => {
    if (autoCaptureToken > 0 && autoCaptureToken !== handledAutoCaptureRef.current) {
      pendingAutoCaptureRef.current = true;
    }
  }, [autoCaptureToken]);

  const requestDomSnapshot = useCallback((): Promise<DomSnapshotPayload> => {
    const win = iframeRef.current?.contentWindow;
    if (!win) {
      return Promise.reject(new Error('Preview frame is not ready yet.'));
    }
    const requestId = `cap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    return new Promise<DomSnapshotPayload>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        pendingCapturesRef.current.delete(requestId);
        reject(new Error('Screenshot capture timed out. Try reloading the preview.'));
      }, 6000);

      pendingCapturesRef.current.set(requestId, { resolve, reject, timer });
      win.postMessage(
        { target: 'aigobuild-preview-bridge', type: 'capture-request', requestId },
        '*'
      );
    });
  }, []);

  const captureScreenshot = useCallback(
    async (labelOverride?: string, silent = false): Promise<ScreenshotAttachment | null> => {
      if (!built.hasEntry) {
        if (!silent) setCaptureError('Build or open an HTML entry file before capturing a screenshot.');
        return null;
      }
      if (!silent) {
        setCapturing(true);
        setCaptureError(null);
      }
      try {
        const snapshot = await requestDomSnapshot();
        const raster = await rasterizeDomSnapshot(snapshot, VIEWPORT_META[viewport].fallbackWidth);
        const vpLabel = viewport.charAt(0).toUpperCase() + viewport.slice(1);
        const shot: ScreenshotAttachment = {
          id: `shot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          label: labelOverride || `${projectName} · ${vpLabel} preview`,
          viewport,
          width: raster.width,
          height: raster.height,
          mimeType: raster.mimeType,
          sizeBytes: raster.sizeBytes,
          dataUrl: raster.dataUrl,
          createdAt: Date.now(),
        };
        return shot;
      } catch (err) {
        if (!silent) {
          setCaptureError(err instanceof Error ? err.message : 'Could not capture preview screenshot.');
        }
        return null;
      } finally {
        if (!silent) setCapturing(false);
      }
    },
    [built.hasEntry, projectName, requestDomSnapshot, viewport]
  );

  const handleManualCapture = useCallback(async () => {
    const shot = await captureScreenshot();
    if (shot && onCaptureScreenshot) {
      onCaptureScreenshot(shot);
    }
  }, [captureScreenshot, onCaptureScreenshot]);

  const handleCaptureAndAttach = useCallback(async () => {
    setInlineMenuOpen(false);
    const shot = await captureScreenshot(`${projectName} · Attached snapshot`);
    if (!shot) return;
    const parsed = parseImageDataUrl(shot.dataUrl);
    if (!parsed) return;
    const att: PromptAttachment = {
      id: `att_${shot.id}`,
      name: `preview-${viewport}.png`,
      mimeType: parsed.mimeType,
      kind: 'image',
      data: parsed.base64,
      size: parsed.approxBytes,
      previewUrl: shot.dataUrl,
    };
    setInlineAttachments((prev) => [...prev.slice(-3), att]);
    setAiBarCollapsed(false);
    window.requestAnimationFrame(() => inlineInputRef.current?.focus());
  }, [captureScreenshot, projectName, viewport]);

  const toggleInspectMode = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !built.hasEntry) return;
    const next = !inspectMode;
    setInspectMode(next);
    if (next) setSelectedEl(null);
    setCaptureError(null);
    win.postMessage(
      { target: 'aigobuild-preview-bridge', type: 'inspect-toggle', enabled: next },
      '*'
    );
  }, [built.hasEntry, inspectMode]);

  const sendLivePatch = useCallback(
    (patch: {
      selector: string;
      text?: string;
      src?: string;
      alt?: string;
      styles: ElementStylePatch;
    }) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(
        {
          target: 'aigobuild-preview-bridge',
          type: 'live-patch',
          selector: patch.selector,
          text: patch.text,
          src: patch.src,
          alt: patch.alt,
          styles: patch.styles,
        },
        '*'
      );
    },
    []
  );

  const clearHighlight = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    win?.postMessage({ target: 'aigobuild-preview-bridge', type: 'clear-highlight' }, '*');
  }, []);

  useEffect(() => {
    if (!onApplyDirectEdit && !onElementSelected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        toggleInspectMode();
      } else if (e.key === 'Escape' && (inspectMode || selectedEl || fullscreen)) {
        if (inspectMode || selectedEl) {
          setInspectMode(false);
          setSelectedEl(null);
          clearHighlight();
        } else if (fullscreen) {
          setFullscreen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearHighlight, fullscreen, inspectMode, onApplyDirectEdit, onElementSelected, selectedEl, toggleInspectMode]);

  useEffect(() => {
    const pendingMap = pendingCapturesRef.current;
    return () => {
      pendingMap.forEach((entry) => window.clearTimeout(entry.timer));
      pendingMap.clear();
    };
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.source !== 'aigobuild-preview') return;

      if (data.kind === 'ready') {
        setFrameLoading(false);
        onPreviewReady?.();
        if (pendingAutoCaptureRef.current && autoCaptureToken > handledAutoCaptureRef.current && onCaptureScreenshot) {
          handledAutoCaptureRef.current = autoCaptureToken;
          pendingAutoCaptureRef.current = false;
          window.setTimeout(() => {
            void captureScreenshot(`${projectName} · Auto-capture (${viewport})`, true).then((shot) => {
              if (shot) onCaptureScreenshot(shot);
            });
          }, 260);
        }
        return;
      }

      if (data.kind === 'dom-snapshot') {
        const entry = pendingCapturesRef.current.get(String(data.requestId || ''));
        if (!entry) return;
        window.clearTimeout(entry.timer);
        pendingCapturesRef.current.delete(String(data.requestId || ''));
        entry.resolve({
          html: String(data.html || ''),
          backgroundColor: String(data.backgroundColor || '#ffffff'),
          viewportWidth: Number(data.viewportWidth || 1280),
          viewportHeight: Number(data.viewportHeight || 720),
          scrollHeight: Number(data.scrollHeight || 720),
          scrollY: Number(data.scrollY || 0),
        });
        return;
      }

      if (data.kind === 'capture-error') {
        const entry = pendingCapturesRef.current.get(String(data.requestId || ''));
        if (!entry) return;
        window.clearTimeout(entry.timer);
        pendingCapturesRef.current.delete(String(data.requestId || ''));
        entry.reject(new Error(String(data.message || 'Could not capture preview DOM')));
        return;
      }

      if (data.kind === 'inspect-state') {
        setInspectMode(Boolean(data.enabled));
        return;
      }

      if (data.kind === 'element-selected' && data.element) {
        setInspectMode(false);
        const element = data.element as SelectedElementInfo;
        if (onApplyDirectEdit) {
          setSelectedEl(element);
          return;
        }
        void captureScreenshot(`Inspect <${element.tag}> · ${viewport}`).then((shot) => {
          if (shot && onElementSelected) {
            onElementSelected(element, shot);
          } else if (shot && onCaptureScreenshot) {
            onCaptureScreenshot(shot);
          }
        });
        return;
      }

      if (data.kind === 'console' || data.kind === 'runtime') {
        const err: RuntimeError = {
          kind: data.kind,
          message: String(data.message || 'Unknown preview error'),
          line: typeof data.line === 'number' ? data.line : null,
          time: Date.now(),
        };
        setRuntimeErrors((prev) => {
          if (prev.some((e) => e.message === err.message && e.kind === err.kind)) return prev;
          return [...prev.slice(-11), err];
        });
        setConsoleOpen(true);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [autoCaptureToken, captureScreenshot, onApplyDirectEdit, onCaptureScreenshot, onElementSelected, onPreviewReady, projectName, viewport]);

  const errorIssues = issues.filter((i) => i.severity === 'error');
  const totalAlerts = runtimeErrors.length + built.missingRefs.length + errorIssues.length;

  const combinedErrorSummary = useMemo(() => {
    const lines: string[] = [];
    for (const i of errorIssues) lines.push(`[${i.file}] ${i.message}`);
    for (const ref of built.missingRefs) lines.push(`[missing asset] Referenced "${ref}" was not found.`);
    for (const r of runtimeErrors) {
      lines.push(`[${r.kind}${r.line ? `:${r.line}` : ''}] ${r.message}`);
    }
    return lines.join('\n');
  }, [errorIssues, built.missingRefs, runtimeErrors]);

  const quickActions = useMemo(
    () =>
      buildPreviewQuickActions({
        files,
        errorCount: totalAlerts,
        hasEntry: built.hasEntry,
        inspectMode,
      }),
    [built.hasEntry, files, inspectMode, totalAlerts]
  );

  const slashQuery = !slashDismissed ? extractSlashQuery(inlinePrompt) : null;
  const slashMatches = slashQuery !== null ? filterSlashCommands(slashQuery) : [];
  const slashOpen = slashQuery !== null && slashMatches.length > 0 && inlineFocused;

  const chooseSlashCommand = (cmd: SlashCommand) => {
    setInlinePrompt((prev) => applySlashCommand(prev, cmd));
    setSlashDismissed(true);
    setSlashIndex(0);
    window.requestAnimationFrame(() => inlineInputRef.current?.focus());
  };

  const toggleVoice = () => {
    if (!speechSupported) {
      setInlineError('Voice input is not supported in this browser.');
      return;
    }
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // noop
      }
      setListening(false);
      return;
    }
    setInlineError(null);
    const w = window as WindowWithSpeech;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = navigator.language || 'en-US';
      rec.onresult = (ev) => {
        const chunks: string[] = [];
        for (let i = 0; i < ev.results.length; i += 1) {
          const item = ev.results[i];
          if (item.isFinal && item[0]?.transcript) chunks.push(item[0].transcript.trim());
        }
        const spoken = chunks.join(' ').trim();
        if (spoken) {
          setInlinePrompt((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
        }
      };
      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed') {
          setInlineError('Allow microphone access to dictate edits.');
        }
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const handleInlineFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    setInlineMenuOpen(false);
    if (selected.length === 0) return;
    setInlineError(null);
    const next: PromptAttachment[] = [];
    for (const file of selected) {
      const err = validateAttachmentFile(file, inlineAttachments.length + next.length);
      if (err) {
        setInlineError(err);
        break;
      }
      try {
        const parsed = await readFileAsAttachment(file);
        next.push(parsed);
      } catch (readErr) {
        setInlineError(readErr instanceof Error ? readErr.message : 'Failed to attach file.');
        break;
      }
    }
    if (next.length > 0) setInlineAttachments((prev) => [...prev, ...next]);
  };

  const submitInlinePrompt = (e?: FormEvent) => {
    e?.preventDefault();
    const text = inlinePrompt.trim();
    if (!text || fixingBusy || !onQuickPrompt) return;
    const atts = inlineAttachments;
    setInlinePrompt('');
    setInlineAttachments([]);
    setInlineError(null);
    setSlashDismissed(true);
    onQuickPrompt(text, 'build', atts);
  };

  const handleInlineKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (slashOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % slashMatches.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + slashMatches.length) % slashMatches.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        const picked = slashMatches[slashIndex] ?? slashMatches[0];
        if (picked) chooseSlashCommand(picked);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashDismissed(true);
        return;
      }
    }
  };

  const handleQuickActionClick = (action: PreviewQuickAction) => {
    if (action.kind === 'visual-edit') {
      toggleInspectMode();
      return;
    }
    if (action.kind === 'capture') {
      void handleManualCapture();
      return;
    }
    if (action.id === 'fix-errors' && onFixWithAi && combinedErrorSummary) {
      onFixWithAi(combinedErrorSummary);
      return;
    }
    if (action.prompt && onQuickPrompt && !fixingBusy) {
      onQuickPrompt(action.prompt, action.mode ?? 'build', undefined, action.label);
    }
  };

  const renderUndoToast = () => {
    if (!undoToast) return null;
    return (
      <div
        role="status"
        data-preview-undo-toast
        className="pointer-events-auto self-center inline-flex items-center gap-2 pl-3.5 pr-2 py-1.5 rounded-full bg-[#0d0d10]/96 border border-white/[0.2] backdrop-blur-2xl text-[11px] text-[#fafafa] shadow-[0_14px_38px_-10px_rgba(0,0,0,0.9)] aigo-pop-in max-w-full"
      >
        <span className="truncate font-medium max-w-[200px] sm:max-w-[300px]">
          {undoToast.message}
        </span>
        {undoToast.canUndo && (
          <button
            type="button"
            onClick={undoToast.onUndo}
            className="h-6 px-2.5 rounded-full bg-[#fafafa] text-[#09090b] text-[10px] font-semibold inline-flex items-center gap-1 hover:bg-zinc-200 transition-colors shrink-0"
          >
            <Undo2 className="w-3 h-3" />
            Undo
          </button>
        )}
        <button
          type="button"
          onClick={undoToast.onDismiss}
          aria-label="Dismiss undo notice"
          className="h-6 w-6 rounded-full inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.1] shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  };

  const renderFloatingAiOverlay = (isFullscreenOverlay = false) => {
    if (!onQuickPrompt && !onApplyDirectEdit) return null;

    if (aiBarCollapsed) {
      return (
        <div className={`pointer-events-none absolute inset-x-0 ${isFullscreenOverlay ? 'bottom-4' : 'bottom-3'} z-30 px-3 flex flex-col items-end gap-2`}>
          {undoToast && <div className="w-full flex justify-center">{renderUndoToast()}</div>}
          <button
            type="button"
            onClick={() => setAiBarCollapsed(false)}
            className="pointer-events-auto h-10 px-4 rounded-full bg-[#0d0d10]/92 text-[#fafafa] border border-white/[0.16] backdrop-blur-xl shadow-[0_14px_34px_-10px_rgba(0,0,0,0.85)] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#16161a] transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Ask Aigo
          </button>
        </div>
      );
    }

    return (
      <div
        data-preview-ai-bar
        className={`pointer-events-none absolute inset-x-0 ${isFullscreenOverlay ? 'bottom-4' : 'bottom-3'} z-30 px-2.5 sm:px-4 flex flex-col items-center gap-2`}
      >
        <div className="w-full max-w-[600px] flex flex-col gap-2">
          {/* Quick Edit Undo Toast */}
          {!fixingBusy && renderUndoToast()}

          {/* Live AI Update Status Pill */}
          {fixingBusy && (
            <div className="pointer-events-auto self-center inline-flex items-center gap-2.5 pl-3 pr-2 py-1.5 rounded-full bg-[#0d0d10]/94 border border-white/[0.16] backdrop-blur-2xl text-[11px] text-[#fafafa] shadow-lg">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-zinc-300" />
              <span className="max-w-[200px] sm:max-w-[300px] truncate font-medium">
                {aiStatusText || 'Updating live preview...'}
              </span>
              {onStopAi && (
                <button
                  type="button"
                  onClick={onStopAi}
                  aria-label="Stop generation"
                  className="h-6 px-2 rounded-full bg-white/[0.12] hover:bg-white/[0.2] text-[10px] font-medium inline-flex items-center gap-1"
                >
                  <Square className="w-2.5 h-2.5 fill-current" />
                  Stop
                </button>
              )}
            </div>
          )}

          {/* Contextual Quick-Action Chips Strip */}
          <div
            role="group"
            aria-label="Quick preview actions"
            className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {quickActions.map((action) => {
              const isFix = action.id === 'fix-errors';
              const isActiveInspect = action.kind === 'visual-edit' && inspectMode;
              return (
                <button
                  key={action.id}
                  type="button"
                  disabled={fixingBusy && action.kind === 'prompt'}
                  onClick={() => handleQuickActionClick(action)}
                  className={`h-8 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 backdrop-blur-xl transition-all shadow-[0_8px_24px_-10px_rgba(0,0,0,0.6)] disabled:opacity-45 ${
                    isFix || isActiveInspect
                      ? 'bg-[#fafafa] text-[#09090b] border border-white'
                      : 'bg-white/95 dark:bg-[#141418]/92 text-[#09090b] dark:text-[#fafafa] border border-zinc-200/90 dark:border-white/[0.14] hover:border-zinc-400 dark:hover:border-white/[0.3]'
                  }`}
                >
                  {renderQuickActionIcon(action.iconKey)}
                  {action.label}
                </button>
              );
            })}
          </div>

          {/* Inline Attachment Preview Chips */}
          {(inlineAttachments.length > 0 || inlineError) && (
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 px-1">
              {inlineAttachments.map((att) => (
                <span
                  key={att.id}
                  className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-full bg-[#0d0d10]/92 border border-white/[0.16] text-[10px] text-zinc-200 backdrop-blur-xl max-w-[180px]"
                >
                  {att.previewUrl && (
                    <img
                      src={att.previewUrl}
                      alt=""
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                    />
                  )}
                  <span className="truncate">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setInlineAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                    aria-label={`Remove ${att.name}`}
                    className="text-zinc-400 hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              {inlineError && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0d0d10]/95 border border-zinc-600 text-[10px] text-zinc-200">
                  {inlineError}
                </span>
              )}
            </div>
          )}

          {/* Floating Ask Aigo Pill Composer */}
          {onQuickPrompt && (
            <div className="pointer-events-auto relative">
              <input
                ref={inlineFileInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.md,.json,.csv,.html,.css,.js,.jsx,.ts,.tsx"
                onChange={(e) => void handleInlineFilesSelected(e)}
                className="sr-only"
                tabIndex={-1}
              />

              {/* Slash Commands Popover Above Pill */}
              {slashOpen && (
                <div
                  role="listbox"
                  aria-label="Preview slash commands"
                  className="absolute left-0 right-0 bottom-full mb-2 z-50 rounded-2xl border border-white/[0.14] bg-[#111114]/98 backdrop-blur-2xl p-1.5 max-h-56 overflow-y-auto shadow-[0_20px_50px_-14px_rgba(0,0,0,0.9)] aigo-pop-in"
                >
                  {slashMatches.map((cmd, idx) => (
                    <button
                      key={cmd.command}
                      type="button"
                      role="option"
                      aria-selected={idx === slashIndex}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        chooseSlashCommand(cmd);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors text-[#fafafa] ${
                        idx === slashIndex ? 'bg-white/[0.12]' : 'hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold">{cmd.command}</span>
                          <span className="text-[11px] text-zinc-400 truncate">{cmd.label}</span>
                        </div>
                      </div>
                      {cmd.mode && (
                        <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded border border-zinc-700 text-zinc-400 shrink-0">
                          {cmd.mode}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={submitInlinePrompt}
                className={`flex items-center gap-1.5 h-[52px] pl-2 pr-2 rounded-full bg-[#0d0d10]/92 backdrop-blur-2xl border transition-all shadow-[0_20px_56px_-14px_rgba(0,0,0,0.92)] ${
                  inlineFocused
                    ? 'border-white/[0.34] shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_20px_56px_-14px_rgba(0,0,0,0.95)]'
                    : 'border-white/[0.15]'
                }`}
              >
                {/* Plus Menu */}
                <div ref={inlineMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setInlineMenuOpen((v) => !v)}
                    aria-label="Preview prompt tools"
                    className="h-9 w-9 rounded-full inline-flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.1] transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  {inlineMenuOpen && (
                    <div className="absolute left-0 bottom-full mb-2 w-56 rounded-2xl border border-white/[0.14] bg-[#141417]/98 backdrop-blur-2xl p-1.5 shadow-[0_20px_48px_-14px_rgba(0,0,0,0.95)] text-xs text-[#fafafa] aigo-pop-in">
                      <button
                        type="button"
                        onClick={() => inlineFileInputRef.current?.click()}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 hover:bg-white/[0.08] text-left"
                      >
                        <Paperclip className="w-3.5 h-3.5 text-zinc-400" />
                        Attach image or file
                      </button>
                      {built.hasEntry && (
                        <button
                          type="button"
                          onClick={() => void handleCaptureAndAttach()}
                          className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 hover:bg-white/[0.08] text-left"
                        >
                          <Camera className="w-3.5 h-3.5 text-zinc-400" />
                          Capture &amp; attach screen
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setInlineMenuOpen(false);
                          setLibraryOpen(true);
                        }}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 hover:bg-white/[0.08] text-left"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-zinc-400" />
                        Prompt Library
                      </button>
                      {built.hasEntry && (onApplyDirectEdit || onElementSelected) && (
                        <button
                          type="button"
                          onClick={() => {
                            setInlineMenuOpen(false);
                            toggleInspectMode();
                          }}
                          className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 hover:bg-white/[0.08] text-left"
                        >
                          <MousePointer2 className="w-3.5 h-3.5 text-zinc-400" />
                          {inspectMode ? 'Exit Visual Edit' : 'Visual Edit mode'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setInlineMenuOpen(false);
                          setAiBarCollapsed(true);
                        }}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 hover:bg-white/[0.08] text-left text-zinc-400"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                        Hide bar
                      </button>
                    </div>
                  )}
                </div>

                <label htmlFor={isFullscreenOverlay ? 'preview-ai-fs' : 'preview-ai-input'} className="sr-only">
                  Ask Aigo to change anything
                </label>
                <input
                  id={isFullscreenOverlay ? 'preview-ai-fs' : 'preview-ai-input'}
                  ref={inlineInputRef}
                  type="text"
                  value={inlinePrompt}
                  onChange={(e) => {
                    setInlinePrompt(e.target.value);
                    setSlashDismissed(false);
                    setSlashIndex(0);
                    if (inlineError) setInlineError(null);
                  }}
                  onFocus={() => setInlineFocused(true)}
                  onBlur={() => window.setTimeout(() => setInlineFocused(false), 120)}
                  onKeyDown={handleInlineKeyDown}
                  placeholder="Ask Aigo to change anything..."
                  className="flex-1 min-w-0 bg-transparent text-[13px] sm:text-sm text-[#fafafa] placeholder:text-zinc-400 outline-none"
                />

                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-label={listening ? 'Stop voice input' : 'Voice input'}
                  title={speechSupported ? (listening ? 'Stop voice input' : 'Dictate changes') : 'Voice input unavailable'}
                  className={`h-9 w-9 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                    listening
                      ? 'bg-[#fafafa] text-[#09090b]'
                      : 'text-zinc-300 hover:text-white hover:bg-white/[0.1]'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                {fixingBusy && onStopAi ? (
                  <button
                    type="button"
                    onClick={onStopAi}
                    aria-label="Stop AI update"
                    className="h-9 w-9 rounded-full bg-violet-600 text-white inline-flex items-center justify-center shrink-0 hover:bg-violet-500 transition-colors"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!inlinePrompt.trim() || fixingBusy}
                    aria-label="Send preview change request"
                    className="h-9 w-9 rounded-full bg-violet-600 text-white inline-flex items-center justify-center shrink-0 hover:bg-violet-500 disabled:opacity-35 disabled:cursor-not-allowed transition-all"
                  >
                    <ArrowUp className="w-4 h-4 stroke-[2.4]" />
                  </button>
                )}
              </form>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderBottomDock = (alwaysVisible = false) => {
    if (!onBackToChat && !onPublish) return null;
    return (
      <div
        data-preview-bottom-dock
        className={`${alwaysVisible ? 'flex' : 'flex lg:hidden'} relative h-[62px] px-3 border-t border-zinc-200 dark:border-zinc-800/90 bg-white/95 dark:bg-[#0d0d10]/95 backdrop-blur-xl items-center justify-between gap-2 shrink-0`}
      >
        <button
          type="button"
          onClick={() => {
            if (fullscreen) {
              setFullscreen(false);
            } else {
              onBackToChat?.();
            }
          }}
          className="h-9 px-3 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#16161c] text-xs font-medium text-[#09090b] dark:text-[#fafafa] inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0 whitespace-nowrap"
        >
          {fullscreen ? <ArrowLeft className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />}
          <span>{fullscreen ? 'Exit' : 'Chat'}</span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMoreMenuOpen(false);
              setPublishSheetOpen(false);
              setCommentsOpen(true);
            }}
            aria-label="Project comments"
            title="Comments"
            className="relative h-9 w-9 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#16161c] text-zinc-700 dark:text-zinc-200 inline-flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <MessageSquarePlus className="w-4 h-4" />
            {openCommentsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-violet-600 text-[9px] font-semibold text-white inline-flex items-center justify-center tabular-nums">
                {openCommentsCount}
              </span>
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-label="More preview actions"
              aria-expanded={moreMenuOpen}
              className="h-9 w-9 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#16161c] text-zinc-700 dark:text-zinc-200 inline-flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {moreMenuOpen && (
              <div className="absolute bottom-12 right-0 z-50 w-52 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#16161c] shadow-2xl p-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setNonce((n) => n + 1);
                  }}
                  className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-zinc-400" />
                  Refresh preview
                </button>
                <button
                  type="button"
                  disabled={!built.hasEntry}
                  onClick={() => {
                    setMoreMenuOpen(false);
                    openInNewTab();
                  }}
                  className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left disabled:opacity-40"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                  Open in new tab
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    copyDisplayUrl();
                  }}
                  className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left"
                >
                  <Copy className="w-3.5 h-3.5 text-zinc-400" />
                  {urlCopied ? 'URL copied' : 'Copy preview URL'}
                </button>
                {onOpenHistory && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenHistory();
                    }}
                    className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left"
                  >
                    <History className="w-3.5 h-3.5 text-zinc-400" />
                    Version history
                  </button>
                )}
                {onOpenDoctor && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenDoctor();
                    }}
                    className="w-full h-9 px-3 rounded-xl flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left"
                  >
                    <Stethoscope className="w-3.5 h-3.5 text-zinc-400" />
                    App Doctor
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {onPublish ? (
          <button
            type="button"
            disabled={files.length === 0}
            onClick={() => {
              setMoreMenuOpen(false);
              setCommentsOpen(false);
              setPublishSheetOpen(true);
            }}
            className="h-9 px-4 rounded-full bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-35 transition-colors shrink-0 whitespace-nowrap shadow-sm"
          >
            <span>Publish</span>
          </button>
        ) : (
          <div className="w-[72px]" />
        )}
      </div>
    );
  };

  const vpMeta = VIEWPORT_META[viewport];
  const statusPillMeta =
    deploymentStatus === 'ready'
      ? { label: 'Live', dot: 'bg-emerald-500' }
      : deploymentStatus === 'deploying'
      ? { label: 'Deploying', dot: 'bg-violet-400 animate-pulse' }
      : deploymentStatus === 'error'
      ? { label: 'Deploy failed', dot: 'bg-rose-500' }
      : { label: 'Draft', dot: 'bg-zinc-400' };

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-[70] flex flex-col bg-[#09090b] text-[#fafafa]'
          : 'flex flex-col h-full bg-zinc-100 dark:bg-[#09090b]'
      }
      role={fullscreen ? 'dialog' : undefined}
      aria-modal={fullscreen ? true : undefined}
      aria-label={fullscreen ? 'Full-screen live application preview' : undefined}
    >
      {/* Responsive Top Preview Toolbar */}
      <div className="h-11 px-3 border-b border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#0d0d10] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {fullscreen && (
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              aria-label="Exit full-screen preview"
              className="h-7 w-7 rounded-full border border-zinc-700 bg-zinc-900 text-zinc-200 inline-flex items-center justify-center hover:bg-zinc-800 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0">
            {([
              { id: 'desktop', icon: Monitor },
              { id: 'tablet', icon: Tablet },
              { id: 'mobile', icon: Smartphone },
            ] as const).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setViewport(item.id)}
                  aria-label={VIEWPORT_META[item.id].label}
                  aria-pressed={viewport === item.id}
                  className={`h-6 w-7 inline-flex items-center justify-center rounded-md transition-colors ${
                    viewport === item.id
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
          <span className="hidden xl:inline font-mono text-[10px] text-zinc-500 tabular-nums shrink-0">
            {vpMeta.widthText}
          </span>
          {inspectMode && (
            <span className="hidden md:inline-flex items-center text-[10px] font-medium px-2 py-0.5 rounded-md bg-violet-600 text-white shrink-0">
              Click element to edit
            </span>
          )}
        </div>

        {/* Center Preview URL Bar */}
        <button
          type="button"
          onClick={copyDisplayUrl}
          title="Copy preview URL"
          className="hidden md:flex items-center gap-2 min-w-0 max-w-[290px] lg:max-w-[340px] flex-1 h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#141418] text-[11px] text-zinc-500 dark:text-zinc-400 hover:border-zinc-400 dark:hover:border-zinc-700 transition-colors"
        >
          <Globe className="w-3 h-3 shrink-0 text-zinc-400" />
          <span className="truncate font-mono text-[10.5px]">
            {deploymentUrl ? deploymentUrl.replace(/^https?:\/\//, '') : `${previewSlug}.aigobuild.app`}
          </span>
          {urlCopied ? (
            <Check className="w-3 h-3 shrink-0 text-emerald-500 ml-auto" />
          ) : (
            <Copy className="w-3 h-3 shrink-0 text-zinc-400 ml-auto" />
          )}
        </button>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 text-xs text-zinc-500 shrink-0">
          <span
            className="hidden sm:inline-flex items-center gap-1.5 h-6 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#141418] text-[10px] font-medium text-zinc-600 dark:text-zinc-300"
            title="Deployment status"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusPillMeta.dot}`} />
            {statusPillMeta.label}
          </span>

          {totalAlerts > 0 && (
            <button
              type="button"
              onClick={() => setConsoleOpen((v) => !v)}
              className="h-7 px-2 rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-[11px] font-medium inline-flex items-center gap-1 tabular-nums hover:bg-rose-500/20"
            >
              <AlertTriangle className="w-3 h-3" />
              {totalAlerts}
              {consoleOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>
          )}
          {(onApplyDirectEdit || onElementSelected) && !fullscreen && (
            <button
              type="button"
              onClick={toggleInspectMode}
              disabled={!built.hasEntry || capturing}
              aria-label="Design mode: inspect and edit element"
              aria-pressed={inspectMode || Boolean(selectedEl)}
              title={inspectMode ? 'Exit Design Mode (Esc)' : 'Visual Edit Mode (Ctrl/Cmd+I)'}
              className={`h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium transition-colors disabled:opacity-35 whitespace-nowrap ${
                inspectMode || selectedEl
                  ? 'bg-violet-600 text-white'
                  : 'border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </button>
          )}
          {onCaptureScreenshot && !fullscreen && (
            <button
              type="button"
              onClick={() => void handleManualCapture()}
              disabled={!built.hasEntry || capturing}
              aria-label="Capture preview screenshot"
              title="Capture screenshot"
              className="h-7 w-7 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors disabled:opacity-35"
            >
              {capturing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMoreMenuOpen(false);
              setCommentsOpen((v) => !v);
            }}
            aria-label="Project comments"
            title="Comments"
            className="hidden lg:inline-flex relative h-7 w-7 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 items-center justify-center transition-colors"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            {openCommentsCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[14px] h-3.5 px-1 rounded-full bg-violet-600 text-[9px] font-semibold text-white inline-flex items-center justify-center">
                {openCommentsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setNonce((n) => n + 1)}
            aria-label="Reload preview"
            title="Reload preview"
            className="h-7 w-7 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors inline-flex items-center justify-center"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${frameLoading && built.hasEntry ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openInNewTab}
            disabled={!built.hasEntry}
            aria-label="Open preview in new tab"
            title="Open in new tab"
            className="h-7 w-7 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors inline-flex items-center justify-center disabled:opacity-35"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            disabled={!built.hasEntry}
            aria-label={fullscreen ? 'Exit full-screen preview' : 'Full-screen preview'}
            title={fullscreen ? 'Exit full-screen (Esc)' : 'Full-screen'}
            className={`h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium transition-colors disabled:opacity-35 whitespace-nowrap ${
              fullscreen
                ? 'bg-zinc-800 text-white hover:bg-zinc-700'
                : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {fullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit</span>
              </>
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
          {onPublish && (
            <button
              type="button"
              disabled={files.length === 0}
              onClick={() => setPublishSheetOpen(true)}
              className="hidden lg:inline-flex h-7 px-3 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-semibold items-center gap-1.5 disabled:opacity-35 transition-colors whitespace-nowrap"
            >
              Publish
            </button>
          )}
        </div>
      </div>

      {captureError && (
        <div
          role="alert"
          className="px-3.5 py-2 border-b border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs text-zinc-800 dark:text-zinc-200 flex items-center justify-between gap-2 shrink-0"
        >
          <span className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{captureError}</span>
          </span>
          <button
            type="button"
            onClick={() => setCaptureError(null)}
            aria-label="Dismiss capture error"
            className="p-0.5 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live Sandboxed Viewport (Single Persistent Iframe — Preserves State in Full-Screen!) */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden bg-zinc-100 dark:bg-[#09090b]">
        <div className="relative flex-1 min-w-0 h-full flex justify-center overflow-auto">
          {!built.hasEntry ? (
            <div className="h-full w-full flex flex-col items-center justify-center text-center px-6 pb-28 space-y-4">
              <div className="h-12 w-12 rounded-2xl border border-violet-500/30 bg-violet-500/10 text-violet-400 flex items-center justify-center">
                <BrandMark size={20} />
              </div>
              <div className="space-y-1.5 max-w-sm">
                <p className="text-base font-display font-semibold text-[#09090b] dark:text-[#fafafa]">
                  {files.length > 0 ? 'Preview entry file missing' : 'Live preview is ready'}
                </p>
                <p className="text-xs text-zinc-500 leading-relaxed">
                  {files.length > 0
                    ? `We found ${files.length} project file(s), but no runnable ${entryFile} yet. Retry or ask AI to generate an entry page while keeping your existing files safe.`
                    : 'Describe what you want to build in AI Chat or below, and watch your live application render interactively right here.'}
                </p>
              </div>
              {files.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNonce((n) => n + 1)}
                    className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Try again
                  </button>
                  {onFixWithAi && (
                    <button
                      type="button"
                      onClick={() => onFixWithAi(`Missing entry file "${entryFile}". Create a complete runnable ${entryFile} connecting the existing project files without deleting them.`)}
                      className="h-9 px-4 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      Fix with AI
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <iframe
                ref={iframeRef}
                key={`${nonce}-${reloadToken ?? 0}`}
                title="Live application preview"
                sandbox="allow-scripts allow-forms"
                srcDoc={built.html}
                onLoad={() => setFrameLoading(false)}
                className={`h-full bg-white transition-all duration-200 ${vpMeta.widthClass}`}
              />

              {/* Subtle Loading Overlay */}
              {frameLoading && (
                <div
                  role="status"
                  className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#09090b]/45 backdrop-blur-[2px]"
                >
                  <div className="rounded-2xl border border-zinc-700/80 bg-[#111116]/95 px-4 py-3 flex items-center gap-2.5 text-xs text-zinc-200 shadow-2xl">
                    <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
                    Loading live preview…
                  </div>
                </div>
              )}

              {/* Video-inspired Floating App Error Recovery Card (never leaves users confused!) */}
              {totalAlerts > 0 && !errorToastDismissed && !consoleOpen && (
                <div
                  role="alert"
                  className="absolute bottom-24 sm:bottom-28 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-[380px] rounded-2xl border border-zinc-700/90 bg-[#141418]/97 backdrop-blur-2xl p-4 text-[#fafafa] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.9)] space-y-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">The app encountered an error</p>
                        <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                          {totalAlerts} {totalAlerts === 1 ? 'issue' : 'issues'} detected. Inspect logs or let AI resolve it safely.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setErrorToastDismissed(true)}
                      aria-label="Dismiss error banner"
                      className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConsoleOpen(true)}
                      className="h-8 px-3 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-[11px] font-medium text-zinc-200"
                    >
                      Show logs
                    </button>
                    {onFixWithAi && (
                      <button
                        type="button"
                        disabled={fixingBusy}
                        onClick={() => onFixWithAi(combinedErrorSummary)}
                        className="h-8 px-3 rounded-lg bg-violet-600 hover:bg-violet-500 text-[11px] font-semibold text-white disabled:opacity-50"
                      >
                        {fixingBusy ? 'Fixing…' : 'Fix error'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Floating Ask Aigo Bar + Contextual Quick-Action Chips */}
          {!selectedEl && renderFloatingAiOverlay(fullscreen)}
        </div>

        {selectedEl && onApplyDirectEdit && (
          <VisualEditPanel
            key={selectedEl.selector}
            element={selectedEl}
            hasSavedOverride={Boolean(savedOverrides[selectedEl.selector])}
            onLivePatch={sendLivePatch}
            onApply={(edit) => {
              setSelectedEl(null);
              clearHighlight();
              onApplyDirectEdit(edit);
            }}
            onResetOverride={(selector) => {
              setSelectedEl(null);
              clearHighlight();
              onResetVisualOverride?.(selector);
            }}
            onAskAi={(element) => {
              setSelectedEl(null);
              clearHighlight();
              void captureScreenshot(`Inspect <${element.tag}> · ${viewport}`).then((shot) => {
                if (shot && onElementSelected) {
                  onElementSelected(element, shot);
                } else if (shot && onCaptureScreenshot) {
                  onCaptureScreenshot(shot);
                }
              });
            }}
            onClose={() => {
              setSelectedEl(null);
              clearHighlight();
              setNonce((n) => n + 1);
            }}
          />
        )}

        {/* Project Comments Drawer */}
        {commentsOpen && (
          <div
            role="dialog"
            aria-label="Project comments"
            className="absolute inset-y-0 right-0 z-40 w-full max-w-[340px] border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111116] shadow-2xl flex flex-col"
          >
            <div className="h-12 px-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-semibold">Comments</h3>
              <button
                type="button"
                onClick={() => setCommentsOpen(false)}
                aria-label="Close comments"
                className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-[#09090b] dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800">
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 pointer-events-none" />
                <input
                  type="search"
                  value={commentQuery}
                  onChange={(e) => setCommentQuery(e.target.value)}
                  placeholder="Search comments…"
                  className="w-full h-9 pl-8 pr-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181f] text-xs outline-none focus:border-violet-500"
                />
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
              {filteredComments.length === 0 ? (
                <p className="py-12 text-center text-xs text-zinc-500">
                  {comments.length === 0 ? 'No comments yet.' : 'No matching comments.'}
                </p>
              ) : (
                filteredComments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-3 space-y-1.5 text-xs ${
                      c.resolved
                        ? 'border-zinc-200/60 dark:border-zinc-800/60 opacity-60 bg-zinc-50/50 dark:bg-zinc-900/30'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#16161d]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate">{c.author}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleCommentResolved(c.id)}
                          aria-label={c.resolved ? 'Reopen comment' : 'Resolve comment'}
                          className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800"
                        >
                          <Check className={`w-3 h-3 ${c.resolved ? 'text-emerald-500' : 'text-zinc-400'}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteComment(c.id)}
                          aria-label="Delete comment"
                          className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800"
                        >
                          <Trash2 className="w-3 h-3 text-zinc-400" />
                        </button>
                      </div>
                    </div>
                    <p className={`text-xs leading-relaxed ${c.resolved ? 'line-through' : ''}`}>
                      {c.text}
                    </p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleAddComment} className="p-3 border-t border-zinc-200 dark:border-zinc-800 flex gap-2">
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Add a note on this app…"
                className="flex-1 h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#18181f] text-xs outline-none focus:border-violet-500"
              />
              <button
                type="submit"
                disabled={!commentDraft.trim()}
                className="h-9 px-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold disabled:opacity-35"
              >
                Post
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Collapsible Console & Issues Tray */}
      {totalAlerts > 0 && consoleOpen && (
        <div
          role="alert"
          className="border-t border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111116] shrink-0"
        >
          <div className="h-9 px-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] font-medium text-[#09090b] dark:text-zinc-100">
              <Terminal className="w-3.5 h-3.5 text-zinc-500" />
              <span>Preview Logs</span>
              <span className="font-mono text-[10px] text-zinc-500 tabular-nums">({totalAlerts})</span>
            </div>
            <div className="flex items-center gap-1.5">
              {runtimeErrors.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRuntimeErrors([])}
                  className="h-6 px-2 rounded-md text-[10px] text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              )}
              {onOpenDoctor && (
                <button
                  type="button"
                  onClick={onOpenDoctor}
                  className="h-6 px-2 rounded-md border border-zinc-200 dark:border-zinc-700 text-[10px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Stethoscope className="w-3 h-3" />
                  Doctor
                </button>
              )}
              {onFixWithAi && (
                <button
                  type="button"
                  disabled={fixingBusy}
                  onClick={() => onFixWithAi(combinedErrorSummary)}
                  className="h-6 px-2.5 rounded-md bg-violet-600 hover:bg-violet-500 text-white text-[10px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  <Wrench className="w-3 h-3" />
                  {fixingBusy ? 'Fixing…' : 'Fix with AI'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setConsoleOpen(false)}
                aria-label="Collapse console"
                className="p-1 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="px-3.5 py-2.5 space-y-1 max-h-36 overflow-y-auto text-[11px] font-mono">
            {errorIssues.map((issue, idx) => (
              <p key={`s-${idx}`} className="text-zinc-800 dark:text-zinc-200 break-words">
                <span className="text-rose-400">[{issue.file}]</span> {issue.message}
              </p>
            ))}
            {built.missingRefs.map((ref) => (
              <p key={`m-${ref}`} className="text-zinc-800 dark:text-zinc-200 break-words">
                <span className="text-amber-400">[missing]</span> Referenced asset &quot;{ref}&quot; was not found.
              </p>
            ))}
            {runtimeErrors.map((err, idx) => (
              <p key={`r-${idx}`} className="text-[#09090b] dark:text-zinc-100 break-words">
                <span className="text-rose-400">
                  [{err.kind}
                  {err.line ? `:${err.line}` : ''}]
                </span>{' '}
                {err.message}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Mobile / Full-screen Bottom Dock */}
      {renderBottomDock(fullscreen)}

      {/* Publish Quick Sheet (video-inspired compact sheet before full deploy modal) */}
      {publishSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Publish project"
          className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setPublishSheetOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-zinc-800 bg-[#141418] text-[#fafafa] p-5 sm:p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-sm font-semibold">
                <span className={`w-2 h-2 rounded-full ${statusPillMeta.dot}`} />
                {deploymentStatus === 'ready' ? 'Published' : deploymentStatus === 'error' ? 'Deployment failed' : 'Not published'}
              </div>
              <button
                type="button"
                onClick={() => setPublishSheetOpen(false)}
                aria-label="Close publish sheet"
                className="h-8 w-8 rounded-full inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Website URL</span>
                <span className="text-violet-400 text-[11px] font-medium">+ Custom domain</span>
              </div>
              <div className="h-10 px-3 rounded-xl border border-zinc-800 bg-[#0d0d11] flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-zinc-200 truncate">{displayUrl}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={copyDisplayUrl}
                    aria-label="Copy website URL"
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                  >
                    {urlCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  {deploymentUrl && (
                    <a
                      href={deploymentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open published URL"
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#0d0d11] divide-y divide-zinc-800 text-xs">
              <div className="px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-zinc-400">Preview checks</span>
                <span className={totalAlerts === 0 ? 'text-emerald-400 font-medium inline-flex items-center gap-1' : 'text-amber-400 font-medium inline-flex items-center gap-1'}>
                  {totalAlerts === 0 ? <ShieldCheck className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                  {totalAlerts === 0 ? 'No findings' : `${totalAlerts} ${totalAlerts === 1 ? 'issue' : 'issues'}`}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-zinc-400">Files ready</span>
                <span className="font-mono text-zinc-200 tabular-nums">{files.length}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPublishSheetOpen(false)}
                className="h-10 px-4 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Close
              </button>
              <button
                type="button"
                disabled={files.length === 0}
                onClick={() => {
                  setPublishSheetOpen(false);
                  onPublish?.();
                }}
                className="h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold disabled:opacity-35 transition-colors"
              >
                {deploymentStatus === 'ready' ? 'Update deployment' : 'Publish'}
              </button>
            </div>
          </div>
        </div>
      )}

      <PromptLibraryModal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onSelectPrompt={({ prompt: nextPrompt }) => {
          setInlinePrompt(nextPrompt);
          setAiBarCollapsed(false);
          window.requestAnimationFrame(() => inlineInputRef.current?.focus());
        }}
      />
    </div>
  );
}
