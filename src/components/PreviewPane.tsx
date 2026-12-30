import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Globe,
  History,
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  MoreHorizontal,
  MousePointer2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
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
import { hashPreviewHtml } from '../utils/aiModels';
import { buildPreviewDocument } from '../utils/previewBuilder';
import { parseImageDataUrl, sanitizeSnapshotHtml } from '../utils/screenshotUtils';
import {
  extractVisualEditRules,
  type ElementStylePatch,
  type VisualElementEdit,
} from '../utils/visualEdits';
import { BrandMark } from './BrandMark';
import type { SelectedElementInfo } from './VisualEditModal';
import { VisualEditPanel } from './VisualEditPanel';

type ViewportSize = 'desktop' | 'tablet' | 'mobile';

interface RuntimeError {
  kind: 'runtime' | 'console';
  message: string;
  line: number | null;
  time: number;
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
  { label: string; frameClass: string; widthPx: number }
> = {
  desktop: {
    label: 'Desktop view',
    frameClass: 'w-full h-full rounded-none border-0',
    widthPx: 1280,
  },
  tablet: {
    label: 'Tablet view',
    frameClass: 'w-[768px] max-w-full h-full rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xl',
    widthPx: 768,
  },
  mobile: {
    label: 'Mobile view',
    frameClass: 'w-[390px] max-w-full h-full rounded-2xl border border-zinc-300 dark:border-zinc-700 shadow-xl',
    widthPx: 390,
  },
};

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
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = `${renderWidth}px`;
  host.style.height = `${renderHeight}px`;
  host.style.overflow = 'hidden';
  host.style.background = snapshot.backgroundColor || '#ffffff';
  host.style.pointerEvents = 'none';

  const clonedBody = document.createElement('div');
  clonedBody.style.width = `${renderWidth}px`;
  clonedBody.style.minHeight = `${renderHeight}px`;
  clonedBody.innerHTML = parsedDoc.body.innerHTML;
  parsedDoc.querySelectorAll('style').forEach((styleEl) => {
    const next = document.createElement('style');
    next.textContent = styleEl.textContent || '';
    host.appendChild(next);
  });
  host.appendChild(clonedBody);
  document.body.appendChild(host);

  try {
    const canvas = await html2canvas(host, {
      backgroundColor: snapshot.backgroundColor || '#ffffff',
      width: renderWidth,
      height: renderHeight,
      scale: 1,
      useCORS: true,
      logging: false,
    });
    const dataUrl = canvas.toDataURL('image/png');
    const parsed = parseImageDataUrl(dataUrl);
    return {
      dataUrl,
      mimeType: 'image/png',
      width: canvas.width,
      height: canvas.height,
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
  projectName = 'Application',
  deploymentUrl,
  deploymentStatus = 'draft',
  onOpenHistory,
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
  onRuntimeErrorsChange?: (
    errors: Array<{ kind: 'runtime' | 'console'; message: string; line: number | null }>
  ) => void;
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
  const [frameLoading, setFrameLoading] = useState(false);
  const [runtimeErrors, setRuntimeErrors] = useState<RuntimeError[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [inspectMode, setInspectMode] = useState(false);
  const [selectedEl, setSelectedEl] = useState<SelectedElementInfo | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [urlCopied, setUrlCopied] = useState(false);
  const [publishSheetOpen, setPublishSheetOpen] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pendingCapturesRef = useRef<
    Map<string, { resolve: (val: DomSnapshotPayload) => void; reject: (err: Error) => void; timer: number }>
  >(new Map());
  const handledAutoCaptureRef = useRef(0);
  const pendingAutoCaptureRef = useRef(false);

  const built = useMemo(() => buildPreviewDocument(files, entryFile), [files, entryFile]);
  const builtHash = useMemo(() => hashPreviewHtml(built.html), [built.html]);
  const prevKey = `${builtHash}-${nonce}-${reloadToken ?? 0}`;
  const lastKeyRef = useRef(prevKey);

  useEffect(() => {
    if (lastKeyRef.current === prevKey) return;
    lastKeyRef.current = prevKey;
    setRuntimeErrors((prev) => (prev.length > 0 ? [] : prev));
    setInspectMode(false);
    setSelectedEl(null);
    setFrameLoading(built.hasEntry);
  }, [built.hasEntry, prevKey]);

  useEffect(() => {
    if (!frameLoading || !built.hasEntry) return;
    const t = window.setTimeout(() => setFrameLoading(false), 3000);
    return () => window.clearTimeout(t);
  }, [frameLoading, built.hasEntry, prevKey]);

  const onRuntimeErrorsChangeRef = useRef(onRuntimeErrorsChange);
  onRuntimeErrorsChangeRef.current = onRuntimeErrorsChange;
  useEffect(() => {
    onRuntimeErrorsChangeRef.current?.(
      runtimeErrors.map((e) => ({ kind: e.kind, message: e.message, line: e.line }))
    );
  }, [runtimeErrors]);

  const savedOverrides = useMemo(() => {
    const entry = files.find((f) => f.path === entryFile) || files.find((f) => f.path.endsWith('.html'));
    return entry ? extractVisualEditRules(entry.content) : {};
  }, [entryFile, files]);

  useEffect(() => {
    if (autoCaptureToken > 0 && autoCaptureToken !== handledAutoCaptureRef.current) {
      pendingAutoCaptureRef.current = true;
    }
  }, [autoCaptureToken]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const requestDomSnapshot = useCallback(async (): Promise<DomSnapshotPayload> => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !built.hasEntry) throw new Error('Preview is not ready yet.');
    const requestId = `cap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return new Promise<DomSnapshotPayload>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        pendingCapturesRef.current.delete(requestId);
        reject(new Error('Preview capture timed out.'));
      }, 6000);
      pendingCapturesRef.current.set(requestId, { resolve, reject, timer });
      win.postMessage({ target: 'aigobuild-preview-bridge', type: 'capture-dom', requestId }, '*');
    });
  }, [built.hasEntry]);

  const captureScreenshot = useCallback(
    async (label: string, silent = false): Promise<ScreenshotAttachment | null> => {
      if (!built.hasEntry) return null;
      if (!silent) {
        setCapturing(true);
        setCaptureError(null);
      }
      try {
        const snapshot = await requestDomSnapshot();
        const raster = await rasterizeDomSnapshot(snapshot, VIEWPORT_META[viewport].widthPx);
        return {
          id: `shot_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          label,
          dataUrl: raster.dataUrl,
          mimeType: raster.mimeType,
          width: raster.width,
          height: raster.height,
          sizeBytes: raster.sizeBytes,
          viewport,
          createdAt: Date.now(),
        };
      } catch (err) {
        if (!silent) {
          setCaptureError(err instanceof Error ? err.message : 'Could not capture preview screenshot.');
        }
        return null;
      } finally {
        if (!silent) setCapturing(false);
      }
    },
    [built.hasEntry, requestDomSnapshot, viewport]
  );

  const toggleInspectMode = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !built.hasEntry) return;
    setInspectMode((prev) => {
      const next = !prev;
      win.postMessage({ target: 'aigobuild-preview-bridge', type: 'toggle-inspect', enabled: next }, '*');
      if (!next) setSelectedEl(null);
      return next;
    });
  }, [built.hasEntry]);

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
            void captureScreenshot(`${projectName} (${viewport})`, true).then((shot) => {
              if (shot) onCaptureScreenshot(shot);
            });
          }, 220);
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
        setSelectedEl(data.element as SelectedElementInfo);
        return;
      }

      if (data.kind === 'error' || data.kind === 'console-error') {
        const message = String(data.message || 'Runtime error').slice(0, 320);
        setRuntimeErrors((prev) => {
          if (prev.some((e) => e.message === message)) return prev;
          return [
            ...prev.slice(-14),
            {
              kind: data.kind === 'console-error' ? 'console' : 'runtime',
              message,
              line: typeof data.line === 'number' ? data.line : null,
              time: Date.now(),
            },
          ];
        });
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [autoCaptureToken, captureScreenshot, onCaptureScreenshot, onPreviewReady, projectName, viewport]);

  const errorIssues = issues.filter((i) => i.severity === 'error');
  const totalAlerts = errorIssues.length + built.missingRefs.length + runtimeErrors.length;

  const combinedErrorSummary = useMemo(() => {
    const lines: string[] = [];
    for (const err of errorIssues) lines.push(`[${err.file}] ${err.message}`);
    for (const ref of built.missingRefs) lines.push(`[missing asset] ${ref}`);
    for (const rt of runtimeErrors) lines.push(`[${rt.kind}${rt.line ? `:${rt.line}` : ''}] ${rt.message}`);
    return lines.join('\n');
  }, [built.missingRefs, errorIssues, runtimeErrors]);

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

  const copyLiveUrl = useCallback(async () => {
    if (!deploymentUrl) return;
    try {
      await navigator.clipboard.writeText(deploymentUrl);
      setUrlCopied(true);
      window.setTimeout(() => setUrlCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  }, [deploymentUrl]);

  const handleManualCapture = useCallback(async () => {
    if (!onCaptureScreenshot) return;
    setMenuOpen(false);
    const shot = await captureScreenshot(`${projectName} (${viewport})`);
    if (shot) onCaptureScreenshot(shot);
  }, [captureScreenshot, onCaptureScreenshot, projectName, viewport]);

  const vpMeta = VIEWPORT_META[viewport];

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-[70] flex flex-col bg-[#09090b] text-[#fafafa]'
          : 'flex flex-col h-full bg-zinc-100 dark:bg-[#09090b]'
      }
      role={fullscreen ? 'dialog' : undefined}
      aria-modal={fullscreen ? true : undefined}
      aria-label={fullscreen ? 'Full-screen live preview' : undefined}
    >
      {/* Clean Lovable-style Preview Header */}
      <div className="h-11 px-2.5 sm:px-3 border-b border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#0d0d10] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          {fullscreen ? (
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              aria-label="Exit full-screen preview"
              className="h-7 w-7 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 inline-flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          ) : onBackToChat ? (
            <button
              type="button"
              onClick={onBackToChat}
              aria-label="Back to chat"
              className="lg:hidden h-7 w-7 rounded-lg text-zinc-500 hover:text-[#09090b] dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : null}

          <div
            role="group"
            aria-label="Preview viewport size"
            className="flex items-center gap-0.5 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0"
          >
            {([
              { id: 'desktop', icon: Monitor },
              { id: 'tablet', icon: Tablet },
              { id: 'mobile', icon: Smartphone },
            ] as const).map((item) => {
              const Icon = item.icon;
              const active = viewport === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setViewport(item.id)}
                  aria-label={VIEWPORT_META[item.id].label}
                  aria-pressed={active}
                  className={`h-6 w-7 inline-flex items-center justify-center rounded-md transition-colors ${
                    active
                      ? 'bg-white dark:bg-zinc-800 text-[#09090b] dark:text-white shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Honest Address Pill — Real URL when deployed, clean Preview label when draft */}
        {deploymentUrl ? (
          <button
            type="button"
            onClick={() => void copyLiveUrl()}
            title="Copy live URL"
            className="flex items-center gap-1.5 min-w-0 max-w-[300px] flex-1 h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#141418] text-[11px] text-zinc-600 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
          >
            <Globe className="w-3 h-3 shrink-0 text-emerald-500" />
            <span className="truncate font-mono text-[10.5px]">
              {deploymentUrl.replace(/^https?:\/\//, '')}
            </span>
            {urlCopied ? (
              <Check className="w-3 h-3 shrink-0 text-emerald-500 ml-auto" />
            ) : (
              <Copy className="w-3 h-3 shrink-0 text-zinc-400 ml-auto" />
            )}
          </button>
        ) : (
          <div className="hidden sm:flex items-center gap-1.5 h-7 px-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#141418] text-[11px] text-zinc-500 truncate max-w-[240px]">
            <span className="truncate">{entryFile || 'index.html'}</span>
          </div>
        )}

        {/* Minimal Right Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {totalAlerts > 0 && (
            <button
              type="button"
              onClick={() => setConsoleOpen((v) => !v)}
              aria-label={`${totalAlerts} preview issues`}
              className="h-7 px-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-[11px] font-medium inline-flex items-center gap-1 tabular-nums hover:bg-rose-500/20"
            >
              <AlertTriangle className="w-3 h-3" />
              <span>{totalAlerts}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setNonce((n) => n + 1)}
            aria-label="Reload preview"
            title="Reload preview"
            className="h-7 w-7 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors inline-flex items-center justify-center"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${frameLoading && built.hasEntry ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={openInNewTab}
            disabled={!built.hasEntry}
            aria-label="Open preview in new tab"
            title="Open in new tab"
            className="h-7 w-7 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors inline-flex items-center justify-center disabled:opacity-35"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            disabled={!built.hasEntry}
            aria-label={fullscreen ? 'Exit full-screen preview' : 'Full-screen preview'}
            title={fullscreen ? 'Exit full-screen' : 'Full-screen'}
            className="hidden sm:inline-flex h-7 w-7 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors items-center justify-center disabled:opacity-35"
          >
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          {/* Overflow Menu for Secondary Tools */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Preview options"
              aria-expanded={menuOpen}
              className={`h-7 w-7 rounded-lg inline-flex items-center justify-center transition-colors ${
                inspectMode
                  ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-9 z-40 w-48 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] text-[#09090b] dark:text-[#fafafa] shadow-xl p-1.5 space-y-0.5 text-xs"
              >
                {(onApplyDirectEdit || onElementSelected) && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!built.hasEntry}
                    onClick={() => {
                      setMenuOpen(false);
                      toggleInspectMode();
                    }}
                    className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-white/[0.08] disabled:opacity-40"
                  >
                    <MousePointer2 className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{inspectMode ? 'Exit visual edit' : 'Visual edit'}</span>
                  </button>
                )}
                {onCaptureScreenshot && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!built.hasEntry || capturing}
                    onClick={() => void handleManualCapture()}
                    className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-white/[0.08] disabled:opacity-40"
                  >
                    <Camera className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{capturing ? 'Capturing...' : 'Capture screenshot'}</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setConsoleOpen((v) => !v);
                  }}
                  className="w-full h-8 px-2.5 rounded-lg flex items-center justify-between gap-2 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Terminal className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Console</span>
                  </span>
                  {totalAlerts > 0 && (
                    <span className="font-mono text-[10px] text-rose-500">{totalAlerts}</span>
                  )}
                </button>
                {onOpenDoctor && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenDoctor();
                    }}
                    className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                  >
                    <Stethoscope className="w-3.5 h-3.5 text-zinc-400" />
                    <span>App Doctor</span>
                  </button>
                )}
                {onOpenHistory && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenHistory();
                    }}
                    className="w-full h-8 px-2.5 rounded-lg flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                  >
                    <History className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Version history</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {onPublish && (
            <button
              type="button"
              disabled={files.length === 0}
              onClick={() => setPublishSheetOpen(true)}
              className="hidden md:inline-flex h-7 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-[11px] font-semibold items-center hover:opacity-90 disabled:opacity-35 transition-opacity whitespace-nowrap"
            >
              Publish
            </button>
          )}
        </div>
      </div>

      {/* Subtle Visual Edit Banner (only while actively picking an element) */}
      {inspectMode && (
        <div className="px-3 py-1.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111116] flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-300 shrink-0">
          <span>Click any element in the preview to edit its text or styling.</span>
          <button
            type="button"
            onClick={() => {
              setInspectMode(false);
              clearHighlight();
            }}
            className="font-medium text-[#09090b] dark:text-white hover:underline"
          >
            Done
          </button>
        </div>
      )}

      {captureError && (
        <div
          role="alert"
          className="px-3 py-1.5 border-b border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs text-zinc-800 dark:text-zinc-200 flex items-center justify-between gap-2 shrink-0"
        >
          <span className="truncate">{captureError}</span>
          <button
            type="button"
            onClick={() => setCaptureError(null)}
            aria-label="Dismiss capture error"
            className="p-0.5 text-zinc-400 hover:text-[#09090b] dark:hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {undoToast && (
        <div
          role="status"
          className="px-3 py-1.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111116] text-xs flex items-center justify-between gap-2 shrink-0"
        >
          <span className="truncate text-zinc-700 dark:text-zinc-200">{undoToast.message}</span>
          <div className="flex items-center gap-2 shrink-0">
            {undoToast.canUndo && (
              <button
                type="button"
                onClick={undoToast.onUndo}
                className="inline-flex items-center gap-1 font-medium text-[#09090b] dark:text-white hover:underline"
              >
                <Undo2 className="w-3 h-3" />
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={undoToast.onDismiss}
              aria-label="Dismiss"
              className="text-zinc-400 hover:text-[#09090b] dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Clean Full-Bleed Preview Stage */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <div
          className={`flex-1 min-w-0 min-h-0 relative flex items-center justify-center ${
            viewport === 'desktop' ? 'p-0' : 'p-3 sm:p-5 bg-zinc-200/70 dark:bg-[#09090b]'
          }`}
        >
          {!built.hasEntry ? (
            <div className="px-6 py-10 text-center max-w-sm space-y-3">
              <div className="mx-auto h-11 w-11 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] inline-flex items-center justify-center">
                <BrandMark size={20} />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#09090b] dark:text-[#fafafa]">
                  Your live preview will appear here
                </p>
                <p className="text-xs text-zinc-500 leading-relaxed">
                  Describe what you want to build in chat to generate your first working version.
                </p>
              </div>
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
                className={`bg-white ${vpMeta.frameClass}`}
              />

              {frameLoading && (
                <div
                  role="status"
                  className="pointer-events-none absolute top-3 right-3 z-20 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#141418]/95 px-3 py-1.5 flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-300 shadow-sm"
                >
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Updating preview
                </div>
              )}
            </>
          )}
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
              void captureScreenshot(`Inspect <${element.tag}> (${viewport})`).then((shot) => {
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
      </div>

      {/* Collapsible Console Tray (only shown when toggled or inspecting errors) */}
      {consoleOpen && (
        <div
          role="region"
          aria-label="Preview console"
          className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] shrink-0"
        >
          <div className="h-9 px-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#09090b] dark:text-zinc-100">
              <Terminal className="w-3.5 h-3.5 text-zinc-500" />
              Console
              {totalAlerts > 0 && (
                <span className="font-mono text-[10px] text-rose-500 tabular-nums">({totalAlerts})</span>
              )}
            </span>
            <div className="flex items-center gap-1.5">
              {runtimeErrors.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRuntimeErrors([])}
                  className="h-6 px-2 rounded-md text-[10px] text-zinc-500 hover:text-[#09090b] dark:hover:text-white inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              )}
              {totalAlerts > 0 && onFixWithAi && (
                <button
                  type="button"
                  disabled={fixingBusy}
                  onClick={() => onFixWithAi(combinedErrorSummary)}
                  className="h-6 px-2.5 rounded-md bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-[10px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <Wrench className="w-3 h-3" />
                  {fixingBusy ? 'Fixing...' : 'Fix with AI'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setConsoleOpen(false)}
                aria-label="Close console"
                className="p-1 text-zinc-400 hover:text-[#09090b] dark:hover:text-white"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="px-3 py-2 space-y-1 max-h-36 overflow-y-auto text-[11px] font-mono">
            {totalAlerts === 0 ? (
              <p className="text-zinc-500">No console errors or warnings.</p>
            ) : (
              <>
                {errorIssues.map((issue, idx) => (
                  <p key={`s-${idx}`} className="text-zinc-800 dark:text-zinc-200 break-words">
                    <span className="text-rose-500">[{issue.file}]</span> {issue.message}
                  </p>
                ))}
                {built.missingRefs.map((ref) => (
                  <p key={`m-${ref}`} className="text-zinc-800 dark:text-zinc-200 break-words">
                    <span className="text-amber-500">[missing]</span> Referenced asset &quot;{ref}&quot; was not found.
                  </p>
                ))}
                {runtimeErrors.map((err, idx) => (
                  <p key={`r-${idx}`} className="text-zinc-800 dark:text-zinc-200 break-words">
                    <span className="text-rose-500">
                      [{err.kind}
                      {err.line ? `:${err.line}` : ''}]
                    </span>{' '}
                    {err.message}
                  </p>
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {/* Honest Publish Sheet */}
      {publishSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Publish project"
          className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setPublishSheetOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-zinc-800 bg-[#141418] text-[#fafafa] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">
                {deploymentStatus === 'ready'
                  ? 'Published'
                  : deploymentStatus === 'error'
                  ? 'Deployment failed'
                  : 'Ready to publish'}
              </span>
              <button
                type="button"
                onClick={() => setPublishSheetOpen(false)}
                aria-label="Close publish dialog"
                className="h-8 w-8 rounded-full inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deploymentUrl && (
              <div className="h-10 px-3 rounded-xl border border-zinc-800 bg-[#0d0d11] flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-zinc-200 truncate">{deploymentUrl}</span>
                <a
                  href={deploymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open published site"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            <div className="rounded-xl border border-zinc-800 bg-[#0d0d11] divide-y divide-zinc-800 text-xs">
              <div className="px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-zinc-400">Preview checks</span>
                <span
                  className={
                    totalAlerts === 0
                      ? 'text-emerald-400 font-medium inline-flex items-center gap-1'
                      : 'text-amber-400 font-medium inline-flex items-center gap-1'
                  }
                >
                  {totalAlerts === 0 ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  {totalAlerts === 0 ? 'Healthy' : `${totalAlerts} ${totalAlerts === 1 ? 'issue' : 'issues'}`}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-zinc-400">Project files</span>
                <span className="font-mono text-zinc-200 tabular-nums">{files.length}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPublishSheetOpen(false)}
                className="h-9 px-4 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setPublishSheetOpen(false);
                  onPublish?.();
                }}
                className="h-9 px-4 rounded-xl bg-[#fafafa] text-[#09090b] text-xs font-semibold hover:bg-zinc-200"
              >
                {deploymentStatus === 'ready' ? 'Update deployment' : 'Deploy now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
