import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Monitor, RefreshCw, Smartphone, Tablet, Wrench } from 'lucide-react';
import type { BuildCheckIssue, ProjectFile } from '../types';
import { buildPreviewDocument } from '../utils/previewBuilder';

type ViewportSize = 'desktop' | 'tablet' | 'mobile';

interface RuntimeError {
  message: string;
  line: number | null;
}

export function PreviewPane({
  files,
  entryFile = 'index.html',
  issues,
  reloadToken,
  onFixWithAi,
  fixingBusy = false,
}: {
  files: ProjectFile[];
  entryFile?: string;
  issues: BuildCheckIssue[];
  reloadToken?: number;
  onFixWithAi?: (errorSummary: string) => void;
  fixingBusy?: boolean;
}) {
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [nonce, setNonce] = useState(0);
  const [runtimeErrors, setRuntimeErrors] = useState<RuntimeError[]>([]);

  const built = useMemo(() => buildPreviewDocument(files, entryFile), [files, entryFile]);

  useEffect(() => {
    setRuntimeErrors([]);
  }, [built.html, nonce, reloadToken]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data && event.data.source === 'aigobuild-preview') {
        setRuntimeErrors((prev) => {
          const msg = String(event.data.message || 'Unknown preview error');
          if (prev.some((e) => e.message === msg)) return prev;
          return [...prev.slice(-4), { message: msg, line: event.data.line ?? null }];
        });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const widthClass =
    viewport === 'mobile'
      ? 'w-[375px] max-w-full border-x border-zinc-200 dark:border-zinc-800 shadow-sm'
      : viewport === 'tablet'
      ? 'w-[768px] max-w-full border-x border-zinc-200 dark:border-zinc-800 shadow-sm'
      : 'w-full';

  const errorIssues = issues.filter((i) => i.severity === 'error');
  const totalAlerts = runtimeErrors.length + built.missingRefs.length + errorIssues.length;

  const combinedErrorSummary = useMemo(() => {
    const lines: string[] = [];
    for (const i of errorIssues) lines.push(`[${i.file}] ${i.message}`);
    for (const ref of built.missingRefs) lines.push(`[missing asset] Referenced "${ref}" was not found.`);
    for (const r of runtimeErrors) lines.push(`[runtime${r.line ? `:${r.line}` : ''}] ${r.message}`);
    return lines.join('\n');
  }, [errorIssues, built.missingRefs, runtimeErrors]);

  return (
    <div className="flex flex-col h-full bg-zinc-100 dark:bg-[#09090b]">
      <div className="h-10 px-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 p-0.5 rounded-md bg-zinc-200/70 dark:bg-zinc-900">
          {([
            { id: 'desktop', icon: Monitor, label: 'Desktop preview' },
            { id: 'tablet', icon: Tablet, label: 'Tablet preview' },
            { id: 'mobile', icon: Smartphone, label: 'Mobile preview' },
          ] as const).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setViewport(item.id)}
                aria-label={item.label}
                aria-pressed={viewport === item.id}
                className={`h-6 w-7 inline-flex items-center justify-center rounded transition-colors ${
                  viewport === item.id
                    ? 'bg-white dark:bg-zinc-700 text-[#09090b] dark:text-[#fafafa]'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-xs text-zinc-500">
          {totalAlerts > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-[#09090b] dark:text-zinc-100 font-medium tabular-nums">
              <AlertTriangle className="w-3.5 h-3.5" />
              {totalAlerts} {totalAlerts === 1 ? 'issue' : 'issues'}
            </span>
          ) : (
            <span className="hidden sm:inline">{built.hasEntry ? 'Live preview' : 'Waiting for files'}</span>
          )}
          <button
            type="button"
            onClick={() => setNonce((n) => n + 1)}
            aria-label="Reload preview"
            className="h-7 px-2 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors inline-flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {totalAlerts > 0 && (
        <div
          role="alert"
          className="px-4 py-2.5 border-b border-zinc-300 dark:border-zinc-700 bg-zinc-200/60 dark:bg-zinc-900 text-xs text-[#09090b] dark:text-zinc-100 flex items-start justify-between gap-3 shrink-0"
        >
          <div className="space-y-1 max-h-28 overflow-y-auto min-w-0 flex-1">
            {errorIssues.map((issue, idx) => (
              <p key={`s-${idx}`} className="font-mono break-words">
                [{issue.file}] {issue.message}
              </p>
            ))}
            {built.missingRefs.map((ref) => (
              <p key={`m-${ref}`} className="font-mono break-words">
                [missing] Referenced asset "{ref}" was not found.
              </p>
            ))}
            {runtimeErrors.map((err, idx) => (
              <p key={`r-${idx}`} className="font-mono break-words">
                [runtime{err.line ? `:${err.line}` : ''}] {err.message}
              </p>
            ))}
          </div>
          {onFixWithAi && (
            <button
              type="button"
              disabled={fixingBusy}
              onClick={() => onFixWithAi(combinedErrorSummary)}
              className="h-8 px-3 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
            >
              <Wrench className="w-3 h-3" />
              {fixingBusy ? 'Fixing…' : 'Fix with AI'}
            </button>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 flex justify-center overflow-hidden bg-zinc-100 dark:bg-[#09090b]">
        <iframe
          key={`${nonce}-${reloadToken ?? 0}`}
          title="Live application preview"
          sandbox="allow-scripts allow-forms"
          srcDoc={built.html}
          className={`h-full bg-white transition-all duration-200 ${widthClass}`}
        />
      </div>
    </div>
  );
}
