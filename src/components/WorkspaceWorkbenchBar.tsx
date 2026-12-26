import { Code2, Eye, FileCode2, LoaderCircle } from 'lucide-react';
import { getWorkspaceStatus } from '../utils/workspaceStatus';

export type WorkspaceViewTab = 'preview' | 'code' | 'files';

interface WorkspaceWorkbenchBarProps {
  activeTab: WorkspaceViewTab;
  onTabChange: (tab: WorkspaceViewTab) => void;
  fileCount: number;
  unsavedCount: number;
  issueCount: number;
  isGenerating: boolean;
  isLoading: boolean;
}

const TAB_ITEMS: Array<{ id: WorkspaceViewTab; label: string; icon: typeof Eye }> = [
  { id: 'preview', label: 'Preview', icon: Eye },
  { id: 'code', label: 'Code', icon: Code2 },
  { id: 'files', label: 'Files', icon: FileCode2 },
];

export function WorkspaceWorkbenchBar({
  activeTab,
  onTabChange,
  fileCount,
  unsavedCount,
  issueCount,
  isGenerating,
  isLoading,
}: WorkspaceWorkbenchBarProps) {
  const status = getWorkspaceStatus({
    isGenerating,
    isLoading,
    issueCount,
    fileCount,
  });

  const statusTone = {
    busy: 'bg-zinc-300 dark:bg-zinc-500',
    muted: 'bg-zinc-400 dark:bg-zinc-600',
    warning: 'bg-amber-500',
    success: 'bg-emerald-500',
  }[status.tone];

  return (
    <div className="shrink-0 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10]">
      <div className="min-h-[58px] px-3 sm:px-4 flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-3">
          <div className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#151518]">
            <Eye className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold tracking-[0.12em] text-zinc-500 uppercase">
                Workbench
              </span>
              <span className="hidden sm:inline text-zinc-300 dark:text-zinc-700">/</span>
              <span className="hidden sm:inline text-[11px] text-zinc-500">Live workspace</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 min-w-0" aria-live="polite">
              {isGenerating ? (
                <LoaderCircle className="h-3 w-3 shrink-0 animate-spin text-zinc-500" />
              ) : (
                <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusTone}`} />
              )}
              <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                {status.label}
              </span>
              <span className="hidden md:inline text-[11px] text-zinc-500 truncate">
                {status.detail}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div
            role="tablist"
            aria-label="Workbench view"
            className="inline-flex items-center gap-0.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-[#080809] p-1"
          >
            {TAB_ITEMS.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onTabChange(tab.id)}
                  className={`h-8 px-2.5 sm:px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? 'bg-white dark:bg-[#252529] text-zinc-950 dark:text-zinc-50 shadow-sm'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  {tab.id === 'files' && (
                    <span className="text-[10px] tabular-nums opacity-60">{fileCount}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden xl:flex items-center gap-2 text-[11px] text-zinc-500 tabular-nums">
            <span>{fileCount} {fileCount === 1 ? 'file' : 'files'}</span>
            {unsavedCount > 0 && (
              <span className="rounded-md border border-zinc-300 dark:border-zinc-700 px-1.5 py-1 text-zinc-700 dark:text-zinc-300">
                {unsavedCount} unsaved
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
