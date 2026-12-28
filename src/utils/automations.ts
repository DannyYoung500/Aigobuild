export type AutomationTrigger =
  | 'on_build'
  | 'on_deploy'
  | 'on_error'
  | 'schedule'
  | 'webhook';

export type AutomationActionKind =
  | 'run_app_doctor'
  | 'run_security_scan'
  | 'create_checkpoint'
  | 'notify_workspace'
  | 'send_webhook';

export interface AutomationRunLog {
  id: string;
  ranAt: number;
  mode: 'dry-run' | 'triggered';
  status: 'passed' | 'skipped' | 'failed';
  summary: string;
}

export interface AutomationWorkflow {
  id: string;
  name: string;
  description: string;
  trigger: AutomationTrigger;
  action: AutomationActionKind;
  targetUrl?: string;
  scheduleCron?: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  lastRun?: AutomationRunLog;
  runs: AutomationRunLog[];
}

const STORAGE_KEY = 'aigobuild.automations.v1';

export function listAutomations(): AutomationWorkflow[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AutomationWorkflow[]) : [];
  } catch {
    return [];
  }
}

export function saveAutomations(items: AutomationWorkflow[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Storage quota exceeded or unavailable
  }
}

export function validateAutomationDraft(input: {
  name: string;
  action: AutomationActionKind;
  targetUrl?: string;
}): string | null {
  if (!input.name.trim()) return 'Workflow name is required.';
  if (input.action === 'send_webhook') {
    const url = (input.targetUrl || '').trim();
    if (!url) return 'Provide an HTTPS webhook URL for send_webhook actions.';
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') return 'Webhook URLs must use https://.';
    } catch {
      return 'Webhook URL is not valid.';
    }
  }
  return null;
}

export function createAutomationWorkflow(input: {
  name: string;
  description: string;
  trigger: AutomationTrigger;
  action: AutomationActionKind;
  targetUrl?: string;
  scheduleCron?: string;
}): AutomationWorkflow {
  const now = Date.now();
  return {
    id: `auto_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim(),
    description: input.description.trim(),
    trigger: input.trigger,
    action: input.action,
    targetUrl: input.targetUrl?.trim() || undefined,
    scheduleCron: input.scheduleCron?.trim() || undefined,
    enabled: true,
    createdAt: now,
    updatedAt: now,
    runs: [],
  };
}

export function recordDryRun(workflow: AutomationWorkflow): AutomationWorkflow {
  const now = Date.now();
  const isWebhook = workflow.action === 'send_webhook';
  const summary = !workflow.enabled
    ? 'Workflow is paused — skipped dry run.'
    : isWebhook
      ? `Validated HTTPS webhook target (${workflow.targetUrl}). External delivery is not executed during dry run.`
      : `Dry run validated trigger "${workflow.trigger}" → action "${workflow.action}".`;
  const log: AutomationRunLog = {
    id: `run_${now.toString(36)}`,
    ranAt: now,
    mode: 'dry-run',
    status: workflow.enabled ? 'passed' : 'skipped',
    summary,
  };
  return {
    ...workflow,
    updatedAt: now,
    lastRun: log,
    runs: [log, ...workflow.runs].slice(0, 15),
  };
}
