import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ListChecks,
  Loader2,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageMediaBanner } from '../components/PageMediaBanner';
import tasksPhoto from '../assets/images/docs_workflow_studio_1798542810657.jpg';
import { useApp } from '../context/AppContext';
import {
  clearFinishedAiTasks,
  listAiTasks,
  removeAiTask,
  updateAiTask,
  type AiTaskRecord,
  type AiTaskStatus,
} from '../utils/aiTasks';
import { formatRelativeDate } from '../utils/projectIdentity';

const FILTERS: Array<{ id: 'all' | AiTaskStatus; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'running', label: 'Running' },
  { id: 'pending', label: 'Pending' },
  { id: 'completed', label: 'Completed' },
  { id: 'failed', label: 'Failed' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function TasksPage() {
  const { navigate } = useApp();
  const [tasks, setTasks] = useState<AiTaskRecord[]>(() => listAiTasks());
  const [filter, setFilter] = useState<'all' | AiTaskStatus>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(
    () => (filter === 'all' ? tasks : tasks.filter((t) => t.status === filter)),
    [tasks, filter]
  );

  const stats = useMemo(
    () => ({
      running: tasks.filter((t) => t.status === 'running').length,
      completed: tasks.filter((t) => t.status === 'completed').length,
      failed: tasks.filter((t) => t.status === 'failed').length,
    }),
    [tasks]
  );

  const handleCancel = (task: AiTaskRecord) => {
    setTasks(
      updateAiTask(
        task.id,
        { status: 'cancelled', finishedAt: Date.now() },
        { at: Date.now(), level: 'warn', message: 'Cancelled from AI Tasks centre.' }
      )
    );
  };

  const handleRetry = (task: AiTaskRecord) => {
    navigate('/workspace', {
      projectId: task.projectId ?? undefined,
      pendingPrompt: task.prompt,
      pendingMode: task.mode === 'plan' ? 'plan' : 'build',
    });
  };

  return (
    <AppShell
      title="AI Tasks"
      subtitle="Track every recorded AI plan, build, security scan, and test run. Stale tasks are automatically marked failed so nothing ever pretends to keep running."
      actions={
        <button
          type="button"
          onClick={() => setTasks(clearFinishedAiTasks())}
          disabled={tasks.every((t) => t.status === 'running' || t.status === 'pending')}
          className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 whitespace-nowrap"
        >
          Clear finished
        </button>
      }
    >
      <div className="mb-5">
        <PageMediaBanner
          compact
          eyebrow="Execution Log"
          title="AI builds, scans, and test runs"
          description="Review every recorded planning task, security inspection, and automated test run with clear logs and instant retry links."
          imageSrc={tasksPhoto}
          imageAlt="Dark monochrome studio workstation with clean UI wireframe"
          logos={['gemini', 'openai', 'anthropic']}
        />
      </div>
      {/* Summary */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Active', value: stats.running },
          { label: 'Completed', value: stats.completed },
          { label: 'Failed', value: stats.failed },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4"
          >
            <p className="text-[11px] text-zinc-500">{card.label}</p>
            <p className="font-display text-2xl font-semibold tabular-nums mt-1">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`h-8 px-3 rounded-full text-xs font-medium border transition-colors whitespace-nowrap ${
              filter === f.id
                ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-12 text-center space-y-3">
          <ListChecks className="w-6 h-6 mx-auto text-zinc-400" />
          <h3 className="font-display text-base font-semibold">No AI tasks recorded</h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            Run a Plan or Build prompt in the AI Workspace to see live task history, logs, and retry actions here.
          </p>
          <button
            type="button"
            onClick={() => navigate('/workspace')}
            className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold"
          >
            Open AI Workspace
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((task) => {
            const expanded = expandedId === task.id;
            const StatusIcon =
              task.status === 'running'
                ? Loader2
                : task.status === 'completed'
                ? CheckCircle2
                : task.status === 'failed'
                ? AlertCircle
                : Clock;

            return (
              <div
                key={task.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden"
              >
                <div className="p-4 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <StatusIcon
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        task.status === 'running' ? 'animate-spin' : 'text-zinc-500'
                      }`}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-semibold truncate">{task.title}</p>
                      <p className="text-[11px] text-zinc-500 flex items-center gap-2 flex-wrap tabular-nums">
                        <span>{task.projectName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{task.mode}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize font-medium text-zinc-700 dark:text-zinc-300">
                          {task.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeDate(task.createdAt)}</span>
                      </p>
                      {task.status === 'running' && (
                        <div className="h-1 w-full max-w-xs rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden mt-2">
                          <div
                            className="h-full bg-[#09090b] dark:bg-[#fafafa] transition-all"
                            style={{ width: `${Math.max(10, Math.min(95, task.progress))}%` }}
                          />
                        </div>
                      )}
                      {task.errorMessage && (
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 pt-1">
                          {task.errorMessage}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {task.status === 'running' && (
                      <button
                        type="button"
                        onClick={() => handleCancel(task)}
                        className="h-8 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs inline-flex items-center gap-1"
                      >
                        <Square className="w-3 h-3" />
                        Cancel
                      </button>
                    )}
                    {(task.status === 'failed' || task.status === 'cancelled') && task.prompt && (
                      <button
                        type="button"
                        onClick={() => handleRetry(task)}
                        className="h-8 px-2.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Retry
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : task.id)}
                      aria-label={expanded ? 'Hide logs' : 'Show logs'}
                      className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-500"
                    >
                      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTasks(removeAiTask(task.id))}
                      aria-label={`Remove ${task.title}`}
                      className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="px-4 pb-4 pt-2 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] space-y-2">
                    {task.prompt && (
                      <p className="text-[11px] text-zinc-500">
                        <strong className="text-zinc-700 dark:text-zinc-300">Prompt:</strong> {task.prompt}
                      </p>
                    )}
                    <div className="space-y-1 font-mono text-[11px]">
                      {task.logs.map((entry, i) => (
                        <p key={i} className="text-zinc-600 dark:text-zinc-400">
                          <span className="text-zinc-400 dark:text-zinc-600">
                            [{new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}]
                          </span>{' '}
                          {entry.message}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
