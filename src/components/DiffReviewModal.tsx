import { useMemo, useState } from 'react';
import { Check, FileCode2, FilePlus2, X } from 'lucide-react';
import type { ParsedFileBlock } from '../utils/fileParser';
import { buildFileDiffSummaries, collapseDiffContext } from '../utils/diff';
import type { ProjectFile } from '../types';

export function DiffReviewModal({
  existingFiles,
  proposedFiles,
  summary,
  onAccept,
  onDiscard,
}: {
  existingFiles: ProjectFile[];
  proposedFiles: ParsedFileBlock[];
  summary: string;
  onAccept: (selected: ParsedFileBlock[]) => void;
  onDiscard: () => void;
}) {
  const diffs = useMemo(
    () => buildFileDiffSummaries(existingFiles, proposedFiles),
    [existingFiles, proposedFiles]
  );

  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(
    () => new Set(diffs.filter((d) => d.changed).map((d) => d.path))
  );
  const [activePath, setActivePath] = useState<string>(diffs[0]?.path ?? '');

  const activeDiff = useMemo(
    () => diffs.find((d) => d.path === activePath) ?? diffs[0] ?? null,
    [diffs, activePath]
  );

  const collapsedLines = useMemo(
    () => (activeDiff ? collapseDiffContext(activeDiff.lines, 3) : []),
    [activeDiff]
  );

  const totals = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const d of diffs) {
      added += d.added;
      removed += d.removed;
    }
    return { added, removed };
  }, [diffs]);

  const togglePath = (path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const acceptSelected = () => {
    const chosen = proposedFiles.filter((f) => selectedPaths.has(f.path));
    onAccept(chosen);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Review proposed AI file changes"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
    >
      <div className="w-full max-w-5xl max-h-[88vh] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-sm sm:text-base font-semibold tracking-tight">
                Review AI changes
              </h2>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 tabular-nums">
                +{totals.added} / -{totals.removed}
              </span>
            </div>
            {summary && (
              <p className="text-xs text-zinc-500 mt-0.5 line-clamp-1">{summary}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onDiscard}
            aria-label="Discard changes"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          {/* File list */}
          <aside className="sm:w-64 border-b sm:border-b-0 sm:border-r border-zinc-200 dark:border-zinc-800 overflow-y-auto bg-zinc-50 dark:bg-[#111113] p-2 space-y-1 shrink-0 max-h-40 sm:max-h-none">
            {diffs.map((d) => {
              const checked = selectedPaths.has(d.path);
              const isActive = activeDiff?.path === d.path;
              return (
                <div
                  key={d.path}
                  className={`rounded-lg px-2 py-1.5 flex items-center gap-2 transition-colors ${
                    isActive
                      ? 'bg-zinc-200/80 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]'
                      : 'hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => togglePath(d.path)}
                    aria-label={checked ? `Unselect ${d.path}` : `Select ${d.path}`}
                    className={`w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                        : 'border-zinc-300 dark:border-zinc-700'
                    }`}
                  >
                    {checked && <Check className="w-2.5 h-2.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePath(d.path)}
                    className="flex-1 min-w-0 text-left flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      {d.isNew ? (
                        <FilePlus2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                      ) : (
                        <FileCode2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                      )}
                      <span className="font-mono text-[11px] truncate">{d.path}</span>
                    </span>
                    <span className="font-mono text-[10px] text-zinc-500 shrink-0 tabular-nums">
                      {d.isNew ? 'NEW' : `+${d.added} -${d.removed}`}
                    </span>
                  </button>
                </div>
              );
            })}
          </aside>

          {/* Diff content */}
          <div className="flex-1 min-w-0 overflow-auto bg-white dark:bg-[#09090b]">
            {activeDiff ? (
              <div>
                <div className="sticky top-0 z-10 px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/95 dark:bg-[#111113]/95 backdrop-blur-xs flex items-center justify-between text-[11px]">
                  <span className="font-mono font-medium">{activeDiff.path}</span>
                  <span className="text-zinc-500 font-mono tabular-nums">
                    {activeDiff.isNew
                      ? `New file · ${activeDiff.added} lines`
                      : `${activeDiff.added} added · ${activeDiff.removed} removed`}
                  </span>
                </div>
                <table className="w-full border-collapse font-mono text-[11px] leading-5">
                  <tbody>
                    {collapsedLines.map((row, idx) => {
                      if (row.kind === 'gap') {
                        return (
                          <tr key={`gap-${idx}`} className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-400">
                            <td colSpan={3} className="px-4 py-1 text-[10px] select-none border-y border-zinc-100 dark:border-zinc-800/80">
                              ··· {row.skipped} unchanged lines ···
                            </td>
                          </tr>
                        );
                      }
                      const rowBg =
                        row.kind === 'add'
                          ? 'bg-zinc-100 dark:bg-zinc-800/70 text-[#09090b] dark:text-[#fafafa]'
                          : row.kind === 'remove'
                          ? 'bg-zinc-200/70 dark:bg-zinc-900 text-zinc-500 line-through decoration-zinc-500/70'
                          : 'text-zinc-600 dark:text-zinc-400';
                      const marker = row.kind === 'add' ? '+' : row.kind === 'remove' ? '−' : ' ';
                      return (
                        <tr key={idx} className={rowBg}>
                          <td className="w-10 px-2 text-right text-zinc-400 select-none tabular-nums align-top">
                            {row.oldLine ?? ''}
                          </td>
                          <td className="w-10 px-2 text-right text-zinc-400 select-none tabular-nums align-top border-r border-zinc-100 dark:border-zinc-800/80">
                            {row.newLine ?? ''}
                          </td>
                          <td className="px-3 whitespace-pre-wrap break-all">
                            <span className="inline-block w-4 select-none font-semibold">
                              {marker}
                            </span>
                            {row.text || ' '}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="p-6 text-xs text-zinc-500">No diff content available.</p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-zinc-500 tabular-nums">
            {selectedPaths.size} of {diffs.length} file{diffs.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDiscard}
              className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={selectedPaths.size === 0}
              onClick={acceptSelected}
              className="h-8 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium hover:opacity-90 disabled:opacity-40"
            >
              Apply selected
            </button>
            <button
              type="button"
              onClick={() => onAccept(proposedFiles)}
              className="hidden sm:inline-flex h-8 px-3.5 rounded-lg border border-zinc-900 dark:border-zinc-100 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 items-center"
            >
              Apply all
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
