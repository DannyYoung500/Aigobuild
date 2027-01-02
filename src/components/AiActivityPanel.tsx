import { useEffect, useState } from 'react';
import { Check, ChevronDown, LoaderCircle, Wrench, BrainCircuit, CircleAlert, Ban } from 'lucide-react';
import type { AiStreamActivity } from '../services/aiClient';

interface AiActivityPanelProps {
  activities: AiStreamActivity[];
  isStreaming: boolean;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
}

export function AiActivityPanel({ activities, isStreaming, status }: AiActivityPanelProps) {
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (!isStreaming) setExpanded(false);
  }, [isStreaming]);

  if (activities.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-violet-200/70 bg-white shadow-sm dark:border-violet-500/20 dark:bg-[#101014]" aria-label="AI thinking and activity">
      <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded} className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-violet-50/60 dark:hover:bg-violet-500/5">
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><BrainCircuit className="h-4 w-4" /></span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100">Thinking</span>
            <span className="mt-0.5 block truncate text-[11px] text-zinc-500 dark:text-zinc-400">{isStreaming ? activities[activities.length - 1].message : status === 'failed' ? 'Task stopped because an error occurred' : status === 'cancelled' ? 'Stopped by you' : 'Activity completed'}</span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {isStreaming ? <LoaderCircle className="h-4 w-4 animate-spin text-violet-500" aria-label="Working" /> : status === 'failed' ? <CircleAlert className="h-4 w-4 text-red-500" aria-label="Failed" /> : status === 'cancelled' ? <Ban className="h-4 w-4 text-zinc-500" aria-label="Cancelled" /> : <Check className="h-4 w-4 text-emerald-500" aria-label="Completed" />}
          <ChevronDown className={`h-4 w-4 text-zinc-400 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {expanded && <div className="border-t border-zinc-100 px-3.5 py-3 dark:border-zinc-800/80">
        <ol className="space-y-3">
          {activities.map((activity, idx) => <li key={`${activity.category}-${activity.message}-${idx}`} className="flex items-start gap-3">
            <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${activity.category === 'tool' ? 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300' : 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300'}`}>
              {activity.category === 'tool' ? <Wrench className="h-3.5 w-3.5" /> : <BrainCircuit className="h-3.5 w-3.5" />}
            </span>
            <span className="min-w-0 flex-1 pt-0.5 text-xs leading-5 text-zinc-600 dark:text-zinc-300">{activity.message}</span>
            {idx === activities.length - 1 && isStreaming && <span className="mt-2 h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-violet-500" />}
          </li>)}
        </ol>
        <p className="mt-3 border-t border-zinc-100 pt-2.5 text-[10px] text-zinc-400 dark:border-zinc-800/80 dark:text-zinc-500">Activity summaries describe work reported by the AI provider and connected tools. They do not expose private internal reasoning.</p>
      </div>}
    </section>
  );
}
