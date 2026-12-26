import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  MousePointer2,
  RefreshCw,
  Smartphone,
  Tablet,
  Terminal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { BuildCheckIssue, ProjectFile, ScreenshotAttachment } from '../types';
import type { SelectedElementInfo } from './VisualEditModal';
import { buildPreviewDocument } from '../utils/previewBuilder';
import { parseImageDataUrl, sanitizeSnapshotHtml } from '../utils/screenshotUtils';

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
    widthClass: 'w-[768px] max-w-full border-x border-zinc-200 dark:border-zinc-800 shadow-sm',
    fallbackWidth: 768,
  },
  mobile: {
    label: 'Mobile preview',
    widthText: '390px',
    widthClass: 'w-[390px] max-w-full border-x border-zinc-200 dark:border-zinc-800 shadow-sm',
    fallbackWidth: 390,
  },
};

const MAX_PNG_BYTES_BEFORE_JPEG = 1.5 * 1024 * 1024;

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

  // Mount an isolated offscreen rendering host using parsed styles & static markup only (no scripts)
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

  // Copy computed safe inline styles from snapshot <head>
  const styleNodes = parsedDoc.head.querySelectorAll('style');
  styleNodes.forEach((node) => {
    const styleEl = document.createElement('style');
    styleEl.textContent = (node.textContent || '').replace(
      /\b(html|body)\b/g,
      '.aigo-snap-root'
    );
    host.appendChild(styleEl);
  });

  // Preserve body classes/style safely on stage root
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

  // Strip any residual event/script attributes for extra defense in depth
  stage.querySelectorAll('script,iframe,object,embed').forEach((el) => el.remove());

  host.appendChild(stage);
  document.body.appendChild(host);

  try {
    // Allow layout and webfont metrics one paint frame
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
  onCaptureScreenshot,
  onElementSelected,
  onPreviewReady,
  autoCaptureToken = 0,
  projectName = 'Application',
}: {
  files: ProjectFile[];
  entryFile?: string;
  issues: BuildCheckIssue[];
  reloadToken?: number;
  onFixWithAi?: (errorSummary: string) => void;
  fixingBusy?: boolean;
  onCaptureScreenshot?: (shot: ScreenshotAttachment) => void;
  onElementSelected?: (el: SelectedElementInfo, shot: ScreenshotAttachment) => void;
  onPreviewReady?: () => void;
  autoCaptureToken?: number;
  projectName?: string;
}) {
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [nonce, setNonce] = useState(0);
  const [runtimeErrors, setRuntimeErrors] = useState<RuntimeError[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [inspectMode, setInspectMode] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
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

  // Clear runtime logs & inspect state when preview reloads or document changes
  const prevKey = `${built.html.length}-${nonce}-${reloadToken ?? 0}`;
  const [lastKey, setLastKey] = useState(prevKey);
  if (lastKey !== prevKey) {
    setLastKey(prevKey);
    if (runtimeErrors.length > 0) setRuntimeErrors([]);
    if (inspectMode) setInspectMode(false);
  }

  // Flag auto-capture when parent bumps autoCaptureToken (e.g. after successful AI Build)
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

  const toggleInspectMode = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !built.hasEntry) return;
    const next = !inspectMode;
    setInspectMode(next);
    setCaptureError(null);
    win.postMessage(
      { target: 'aigobuild-preview-bridge', type: 'inspect-toggle', enabled: next },
      '*'
    );
  }, [built.hasEntry, inspectMode]);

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
  }, [autoCaptureToken, captureScreenshot, onCaptureScreenshot, onElementSelected, onPreviewReady, projectName, viewport]);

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

  const vpMeta = VIEWPORT_META[viewport];

  return (
    <div className="flex flex-col h-full bg-zinc-100 dark:bg-[#09090b]">
      {/* Responsive toolbar */}
      <div className="h-10 px-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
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
                  className={`h-6 w-7 inline-flex items-center justify-center rounded transition-colors ${
                    viewport === item.id
                      ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
          <span className="hidden sm:inline font-mono text-[10px] text-zinc-500 tabular-nums">
            {vpMeta.widthText}
          </span>
          {inspectMode && (
            <span className="hidden md:inline-flex items-center text-[10px] font-medium px-2 py-0.5 rounded bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900">
              Click element to inspect
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs text-zinc-500 shrink-0">
          {totalAlerts > 0 && (
            <button
              type="button"
              onClick={() => setConsoleOpen((v) => !v)}
              className="h-7 px-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-[#09090b] dark:text-zinc-100 text-[11px] font-medium inline-flex items-center gap-1.5 tabular-nums hover:bg-zinc-200 dark:hover:bg-zinc-800"
            >
              <AlertTriangle className="w-3 h-3" />
              {totalAlerts} {totalAlerts === 1 ? 'error' : 'errors'}
              {consoleOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>
          )}
          {onElementSelected && (
            <button
              type="button"
              onClick={toggleInspectMode}
              disabled={!built.hasEntry || capturing}
              aria-label="Inspect and visually edit element"
              aria-pressed={inspectMode}
              title={inspectMode ? 'Exit element inspect' : 'Select element to edit visually'}
              className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition-colors disabled:opacity-35 ${
                inspectMode
                  ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
            </button>
          )}
          {onCaptureScreenshot && (
            <button
              type="button"
              onClick={() => void handleManualCapture()}
              disabled={!built.hasEntry || capturing}
              aria-label="Capture preview screenshot"
              title="Capture screenshot"
              className="h-7 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-[11px] font-medium inline-flex items-center gap-1 transition-colors disabled:opacity-35 whitespace-nowrap"
            >
              {capturing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{capturing ? 'Capturing' : 'Capture'}</span>
            </button>
          )}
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
            title={fullscreen ? 'Exit full-screen' : 'Full-screen'}
            className="h-7 w-7 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors inline-flex items-center justify-center disabled:opacity-35"
          >
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setNonce((n) => n + 1)}
            aria-label="Reload preview"
            title="Reload preview"
            className="h-7 w-7 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors inline-flex items-center justify-center"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Honest capture error banner */}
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

      {/* Live Sandboxed Viewport */}
      <div className="flex-1 min-h-0 flex justify-center overflow-auto bg-zinc-100 dark:bg-[#09090b]">
        <iframe
          ref={iframeRef}
          key={`${nonce}-${reloadToken ?? 0}`}
          title="Live application preview"
          sandbox="allow-scripts allow-forms"
          srcDoc={built.html}
          className={`h-full bg-white transition-all duration-200 ${vpMeta.widthClass}`}
        />
      </div>

      {/* Full-screen preview overlay */}
      {fullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen application preview"
          className="fixed inset-0 z-[70] bg-[#09090b] flex flex-col"
        >
          <div className="h-12 px-4 border-b border-zinc-800 bg-[#0d0d10] flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs font-semibold text-[#fafafa] truncate">{projectName} — Live Preview</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openInNewTab}
                className="h-8 px-3 rounded-lg border border-zinc-700 text-xs text-zinc-200 inline-flex items-center gap-1.5 hover:bg-zinc-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                New tab
              </button>
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                aria-label="Close full-screen preview"
                className="h-8 px-3 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Exit
              </button>
            </div>
          </div>
          <iframe
            title="Full-screen live application preview"
            sandbox="allow-scripts allow-forms"
            srcDoc={built.html}
            className="flex-1 w-full bg-white"
          />
        </div>
      )}

      {/* Collapsible Console & Issues Tray */}
      {totalAlerts > 0 && consoleOpen && (
        <div
          role="alert"
          className="border-t border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] shrink-0"
        >
          <div className="h-9 px-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] font-medium text-[#09090b] dark:text-zinc-100">
              <Terminal className="w-3.5 h-3.5 text-zinc-500" />
              <span>Preview Console</span>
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
              {onFixWithAi && (
                <button
                  type="button"
                  disabled={fixingBusy}
                  onClick={() => onFixWithAi(combinedErrorSummary)}
                  className="h-6 px-2.5 rounded-md bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-[10px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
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
                <span className="text-zinc-500">[{issue.file}]</span> {issue.message}
              </p>
            ))}
            {built.missingRefs.map((ref) => (
              <p key={`m-${ref}`} className="text-zinc-800 dark:text-zinc-200 break-words">
                <span className="text-zinc-500">[missing]</span> Referenced asset &quot;{ref}&quot; was not found.
              </p>
            ))}
            {runtimeErrors.map((err, idx) => (
              <p key={`r-${idx}`} className="text-[#09090b] dark:text-zinc-100 break-words">
                <span className="text-zinc-500">
                  [{err.kind}
                  {err.line ? `:${err.line}` : ''}]
                </span>{' '}
                {err.message}
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
