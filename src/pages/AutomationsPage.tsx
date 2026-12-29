import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Pause,
  Play,
  Plus,
  Trash2,
  Workflow,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import {
  createAutomationWorkflow,
  listAutomations,
  recordDryRun,
  saveAutomations,
  validateAutomationDraft,
  type AutomationActionKind,
  type AutomationTrigger,
  type AutomationWorkflow,
} from '../utils/automations';
import { PageMediaBanner } from '../components/PageMediaBanner';
import autoPhoto from '../assets/images/docs_cloud_deploy_1798542811207.jpg';

const TRIGGERS: { value: AutomationTrigger; label: string }[] = [
  { value: 'on_build', label: 'After AI Build' },
  { value: 'on_deploy', label: 'After Deployment' },
  { value: 'on_error', label: 'On Runtime Error' },
  { value: 'schedule', label: 'Scheduled (Cron)' },
  { value: 'webhook', label: 'Incoming Webhook' },
];

const ACTIONS: { value: AutomationActionKind; label: string }[] = [
  { value: 'run_app_doctor', label: 'Run App Doctor scan' },
  { value: 'run_security_scan', label: 'Run Security scan' },
  { value: 'create_checkpoint', label: 'Save Project Checkpoint' },
  { value: 'notify_workspace', label: 'Log Workspace Notice' },
  { value: 'send_webhook', label: 'Send HTTPS Webhook' },
];

export function AutomationsPage() {
  const [items, setItems] = useState<AutomationWorkflow[]>(() => listAutomations());
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [trigger, setTrigger] = useState<AutomationTrigger>('on_build');
  const [action, setAction] = useState<AutomationActionKind>('run_app_doctor');
  const [targetUrl, setTargetUrl] = useState('');
  const [scheduleCron, setScheduleCron] = useState('0 9 * * 1');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    saveAutomations(items);
  }, [items]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const validationError = validateAutomationDraft({
      name,
      action,
      targetUrl,
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    const workflow = createAutomationWorkflow({
      name,
      description,
      trigger,
      action,
      targetUrl: action === 'send_webhook' ? targetUrl : undefined,
      scheduleCron: trigger === 'schedule' ? scheduleCron : undefined,
    });
    setItems((prev) => [workflow, ...prev]);
    setName('');
    setDescription('');
    setTargetUrl('');
    setNotice(`Created workflow "${workflow.name}". Stored locally in this browser.`);
  };

  const handleToggle = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled, updatedAt: Date.now() } : item
      )
    );
  };

  const handleDryRun = (id: string) => {
    setNotice(null);
    setItems((prev) =>
      prev.map((item) => (item.id === id ? recordDryRun(item) : item))
    );
    setExpandedId(id);
    setNotice(
      'Dry run completed and logged. External webhook deliveries are validated only and not transmitted during dry runs.'
    );
  };

  const handleDelete = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aigobuild-automations.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      title="Automation Builder"
      subtitle="Define event-driven workflows, validate HTTPS webhooks, and run local dry-run simulations with recorded execution logs. Workflows are stored in your browser until server-side automation runners are connected."
      actions={
        <button
          type="button"
          onClick={handleExport}
          disabled={items.length === 0}
          className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
        >
          <Download className="w-3.5 h-3.5" />
          Export JSON
        </button>
      }
    >
      <div className="space-y-6">
        <PageMediaBanner
          compact
          eyebrow="Event Pipelines"
          title="Automate builds, scans, and hooks"
          description="Configure post-build audits, checkpoint saves, scheduled checks, and validated HTTPS webhook triggers with safe local dry-run logs."
          imageSrc={autoPhoto}
          imageAlt="Brutalist aluminum and glass server fins representing cloud automation"
          logos={['github', 'vercel', 'slack', 'discord', 'linear', 'notion']}
        />
        <form
          onSubmit={handleCreate}
          className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-zinc-500" />
            <h2 className="text-sm font-semibold">New workflow</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="auto-name" className="text-[11px] font-medium text-zinc-500">
                Workflow name
              </label>
              <input
                id="auto-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Post-build health check"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auto-desc" className="text-[11px] font-medium text-zinc-500">
                Description (optional)
              </label>
              <input
                id="auto-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly describe what this workflow guards"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auto-trigger" className="text-[11px] font-medium text-zinc-500">
                Trigger
              </label>
              <select
                id="auto-trigger"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value as AutomationTrigger)}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
              >
                {TRIGGERS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auto-action" className="text-[11px] font-medium text-zinc-500">
                Action
              </label>
              <select
                id="auto-action"
                value={action}
                onChange={(e) => setAction(e.target.value as AutomationActionKind)}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
              >
                {ACTIONS.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>

            {trigger === 'schedule' && (
              <div className="space-y-1.5">
                <label htmlFor="auto-cron" className="text-[11px] font-medium text-zinc-500">
                  Cron schedule
                </label>
                <input
                  id="auto-cron"
                  type="text"
                  value={scheduleCron}
                  onChange={(e) => setScheduleCron(e.target.value)}
                  placeholder="0 9 * * 1"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs font-mono"
                />
              </div>
            )}

            {action === 'send_webhook' && (
              <div className="space-y-1.5">
                <label htmlFor="auto-webhook" className="text-[11px] font-medium text-zinc-500">
                  HTTPS webhook URL
                </label>
                <input
                  id="auto-webhook"
                  type="url"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://example.com/hooks/aigobuild"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs font-mono"
                />
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl border border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-900 text-xs">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs">
              {notice}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-zinc-500">
              Note: External webhook calls are validated only during dry runs and are never executed from the browser.
            </p>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Create workflow
            </button>
          </div>
        </form>

        {items.length === 0 ? (
          <div className="border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl p-12 text-center space-y-2">
            <Workflow className="w-6 h-6 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium">No workflows yet</p>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Create your first automation rule above to validate triggers, actions, and dry-run logs.
            </p>
          </div>
        ) : (
          <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl divide-y divide-zinc-200 dark:divide-zinc-800">
            {items.map((wf) => {
              const expanded = expandedId === wf.id;
              return (
                <div key={wf.id} className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : wf.id)}
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                    >
                      {expanded ? (
                        <ChevronDown className="w-4 h-4 shrink-0 mt-0.5 text-zinc-500" />
                      ) : (
                        <ChevronRight className="w-4 h-4 shrink-0 mt-0.5 text-zinc-500" />
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold truncate">{wf.name}</span>
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
                            {wf.enabled ? 'Enabled' : 'Paused'}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-500">
                            {wf.trigger} → {wf.action}
                          </span>
                        </div>
                        {wf.description && (
                          <p className="text-xs text-zinc-500">{wf.description}</p>
                        )}
                        {wf.targetUrl && (
                          <p className="text-[11px] font-mono text-zinc-400 break-all">
                            {wf.targetUrl}
                          </p>
                        )}
                        {wf.scheduleCron && (
                          <p className="text-[11px] font-mono text-zinc-400">
                            Cron: {wf.scheduleCron}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleDryRun(wf.id)}
                        className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3 h-3" />
                        Run dry-run
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(wf.id)}
                        className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                      >
                        <Pause className="w-3 h-3" />
                        {wf.enabled ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(wf.id)}
                        aria-label={`Delete ${wf.name}`}
                        className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="pl-6 space-y-2">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                        Run history ({wf.runs.length})
                      </p>
                      {wf.runs.length === 0 ? (
                        <p className="text-xs text-zinc-500">
                          No runs recorded yet. Click “Run dry-run” to validate this rule.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {wf.runs.map((run) => (
                            <div
                              key={run.id}
                              className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] text-xs space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
                                <span className="uppercase">
                                  {run.mode} · {run.status}
                                </span>
                                <span>{new Date(run.ranAt).toLocaleString()}</span>
                              </div>
                              <p className="text-zinc-700 dark:text-zinc-300">{run.summary}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
