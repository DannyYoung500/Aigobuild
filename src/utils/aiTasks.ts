export type AiTaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
export type AiTaskMode = 'plan' | 'build' | 'test' | 'security' | 'design';

export interface AiTaskLogEntry {
  at: number;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface AiTaskRecord {
  id: string;
  projectId: string | null;
  projectName: string;
  title: string;
  mode: AiTaskMode;
  status: AiTaskStatus;
  prompt: string;
  progress: number;
  logs: AiTaskLogEntry[];
  errorMessage?: string;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
}

const TASKS_STORAGE_KEY = 'aigobuild.aiTasks.v1';
const MAX_TASKS = 80;
const STALE_RUNNING_MS = 10 * 60 * 1000;

export function createAiTask(input: {
  projectId: string | null;
  projectName: string;
  title: string;
  mode: AiTaskMode;
  prompt: string;
  initialStatus?: AiTaskStatus;
  nowMs?: number;
}): AiTaskRecord {
  const now = input.nowMs ?? Date.now();
  const status = input.initialStatus ?? 'running';
  return {
    id: `task_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    projectId: input.projectId,
    projectName: input.projectName,
    title: input.title.trim().slice(0, 120) || 'AI task',
    mode: input.mode,
    status,
    prompt: input.prompt.slice(0, 2000),
    progress: status === 'completed' ? 100 : status === 'running' ? 10 : 0,
    logs: [{ at: now, level: 'info', message: `Task created (${input.mode} mode).` }],
    createdAt: now,
    startedAt: status === 'running' ? now : undefined,
    finishedAt: status === 'completed' || status === 'failed' || status === 'cancelled' ? now : undefined,
  };
}

/**
 * Marks any stale 'running' task (e.g., left behind after a browser crash/reload)
 * as failed so the UI never lies about a stopped task still running.
 */
export function reconcileStaleTasks(list: AiTaskRecord[], nowMs = Date.now()): AiTaskRecord[] {
  return list.map((task) => {
    if (task.status === 'running' && nowMs - (task.startedAt ?? task.createdAt) > STALE_RUNNING_MS) {
      return {
        ...task,
        status: 'failed',
        errorMessage: 'Task stopped responding or the session was reloaded before completion.',
        finishedAt: nowMs,
        logs: [
          ...task.logs,
          { at: nowMs, level: 'error', message: 'Marked failed: session ended while task was active.' },
        ],
      };
    }
    return task;
  });
}

export function listAiTasks(): AiTaskRecord[] {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AiTaskRecord[];
    if (!Array.isArray(parsed)) return [];
    return reconcileStaleTasks(parsed).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

function writeTasks(list: AiTaskRecord[]): void {
  try {
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_TASKS)));
  } catch {
    // ignore storage errors
  }
}

export function appendAiTask(task: AiTaskRecord): AiTaskRecord[] {
  const next = [task, ...listAiTasks()].slice(0, MAX_TASKS);
  writeTasks(next);
  return next;
}

export function updateAiTask(
  taskId: string,
  patch: Partial<Pick<AiTaskRecord, 'status' | 'progress' | 'errorMessage' | 'finishedAt' | 'startedAt'>>,
  log?: AiTaskLogEntry
): AiTaskRecord[] {
  const next = listAiTasks().map((task) => {
    if (task.id !== taskId) return task;
    return {
      ...task,
      ...patch,
      logs: log ? [...task.logs.slice(-39), log] : task.logs,
    };
  });
  writeTasks(next);
  return next;
}

export function removeAiTask(taskId: string): AiTaskRecord[] {
  const next = listAiTasks().filter((t) => t.id !== taskId);
  writeTasks(next);
  return next;
}

export function clearFinishedAiTasks(): AiTaskRecord[] {
  const next = listAiTasks().filter((t) => t.status === 'running' || t.status === 'pending');
  writeTasks(next);
  return next;
}
