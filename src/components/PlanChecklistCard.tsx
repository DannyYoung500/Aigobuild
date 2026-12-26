import { useState } from 'react';
import { Check, ListChecks, Play } from 'lucide-react';
import type { PlanStep } from '../utils/planParser';

export function PlanChecklistCard({
  steps: initialSteps,
  busy = false,
  onRunStep,
  onRunAll,
}: {
  steps: PlanStep[];
  busy?: boolean;
  onRunStep: (step: PlanStep, completed: PlanStep[], total: number) => void;
  onRunAll: (remaining: PlanStep[]) => void;
}) {
  const [steps, setSteps] = useState<PlanStep[]>(initialSteps);

  const toggle = (id: string) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === id ? { ...s, checked: !s.checked } : s))
    );
  };

  const completed = steps.filter((s) => s.checked);
  const remaining = steps.filter((s) => !s.checked);
  const nextStep = remaining[0] ?? null;
  const pct = steps.length > 0 ? Math.round((completed.length / steps.length) * 100) : 0;

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <ListChecks className="w-3.5 h-3.5 text-zinc-500" />
          <span>Implementation checklist</span>
        </div>
        <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
          {completed.length}/{steps.length} done
        </span>
      </div>

      <div className="h-1 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
        <div
          className="h-full bg-[#09090b] dark:bg-[#fafafa] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <ul className="space-y-1.5">
        {steps.map((step) => (
          <li key={step.id} className="flex items-start gap-2">
            <button
              type="button"
              onClick={() => toggle(step.id)}
              aria-pressed={step.checked}
              aria-label={`Mark "${step.title}" ${step.checked ? 'incomplete' : 'complete'}`}
              className={`mt-0.5 w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 transition-colors ${
                step.checked
                  ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                  : 'border-zinc-300 dark:border-zinc-700 hover:border-zinc-500'
              }`}
            >
              {step.checked && <Check className="w-2.5 h-2.5" />}
            </button>
            <span
              className={`text-xs leading-snug flex-1 min-w-0 ${
                step.checked ? 'line-through text-zinc-400 dark:text-zinc-500' : 'text-zinc-800 dark:text-zinc-200'
              }`}
            >
              {step.title}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {nextStep && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onRunStep(nextStep, completed, steps.length);
              setSteps((prev) =>
                prev.map((s) => (s.id === nextStep.id ? { ...s, checked: true } : s))
              );
            }}
            className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-40"
          >
            <Play className="w-3 h-3" />
            Build next step
          </button>
        )}
        {remaining.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onRunAll(remaining);
              setSteps((prev) => prev.map((s) => ({ ...s, checked: true })));
            }}
            className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
          >
            Build all remaining ({remaining.length})
          </button>
        )}
      </div>
    </div>
  );
}
