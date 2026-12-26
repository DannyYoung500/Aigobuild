import type { RecordedDeployment, UsageEvent } from './store.ts';

export type DateRangeKey = '7d' | '30d' | '90d' | 'all';

const DAY_MS = 24 * 60 * 60 * 1000;

export function getRangeStartMs(range: DateRangeKey, nowMs = Date.now()): number | null {
  switch (range) {
    case '7d':
      return nowMs - 7 * DAY_MS;
    case '30d':
      return nowMs - 30 * DAY_MS;
    case '90d':
      return nowMs - 90 * DAY_MS;
    case 'all':
      return null;
  }
}

export function filterByDateRange<T extends { createdAt: number }>(
  rows: T[],
  range: DateRangeKey,
  nowMs = Date.now()
): T[] {
  const start = getRangeStartMs(range, nowMs);
  if (start === null) return rows;
  return rows.filter((r) => r.createdAt >= start);
}

export interface DailyPoint {
  date: string; // YYYY-MM-DD
  label: string; // e.g. Dec 26
  count: number;
  secondaryCount?: number;
}

export function toUtcDateKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function formatDayLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function buildDailySeries(
  timestamps: number[],
  range: DateRangeKey,
  nowMs = Date.now(),
  secondaryTimestamps: number[] = []
): DailyPoint[] {
  const daysCount =
    range === '7d'
      ? 7
      : range === '30d'
      ? 30
      : range === '90d'
      ? 90
      : Math.max(
          7,
          Math.min(
            90,
            timestamps.length > 0
              ? Math.ceil((nowMs - Math.min(...timestamps, nowMs - 6 * DAY_MS)) / DAY_MS) + 1
              : 14
          )
        );

  const primaryCounts = new Map<string, number>();
  const secondaryCounts = new Map<string, number>();

  for (const ts of timestamps) {
    const key = toUtcDateKey(ts);
    primaryCounts.set(key, (primaryCounts.get(key) ?? 0) + 1);
  }
  for (const ts of secondaryTimestamps) {
    const key = toUtcDateKey(ts);
    secondaryCounts.set(key, (secondaryCounts.get(key) ?? 0) + 1);
  }

  const todayStart = Date.UTC(
    new Date(nowMs).getUTCFullYear(),
    new Date(nowMs).getUTCMonth(),
    new Date(nowMs).getUTCDate()
  );

  const series: DailyPoint[] = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    const ms = todayStart - i * DAY_MS;
    const key = toUtcDateKey(ms);
    series.push({
      date: key,
      label: formatDayLabel(key),
      count: primaryCounts.get(key) ?? 0,
      secondaryCount: secondaryCounts.get(key) ?? 0,
    });
  }
  return series;
}

export interface AiUsageSummary {
  totalRequests: number;
  successRequests: number;
  failedRequests: number;
  buildRequests: number;
  planRequests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  byModel: Array<{ model: string; requests: number; errors: number; inputTokens: number; outputTokens: number }>;
  byUser: Array<{ ownerUid: string; requests: number; errors: number; totalTokens: number }>;
  byWorkspace: Array<{ workspaceId: string; requests: number; errors: number; totalTokens: number }>;
  daily: DailyPoint[];
  errors: Array<{
    id: string;
    projectName: string;
    model: string;
    mode: string;
    errorMessage: string;
    ownerUid: string;
    workspaceId: string;
    createdAt: number;
  }>;
}

export function summarizeAiUsage(
  events: UsageEvent[],
  range: DateRangeKey,
  nowMs = Date.now()
): AiUsageSummary {
  const aiEvents = filterByDateRange(
    events.filter((e) => e.kind === 'ai_request' || e.kind === 'build'),
    range,
    nowMs
  );

  let successRequests = 0;
  let failedRequests = 0;
  let buildRequests = 0;
  let planRequests = 0;
  let inputTokens = 0;
  let outputTokens = 0;

  const modelMap = new Map<
    string,
    { model: string; requests: number; errors: number; inputTokens: number; outputTokens: number }
  >();
  const userMap = new Map<string, { ownerUid: string; requests: number; errors: number; totalTokens: number }>();
  const wsMap = new Map<string, { workspaceId: string; requests: number; errors: number; totalTokens: number }>();

  for (const ev of aiEvents) {
    if (ev.status === 'success') successRequests += 1;
    else failedRequests += 1;

    if (ev.kind === 'build' || ev.mode === 'build') buildRequests += 1;
    else planRequests += 1;

    const inTok = Math.max(0, Number(ev.inputTokens || 0));
    const outTok = Math.max(0, Number(ev.outputTokens || 0));
    inputTokens += inTok;
    outputTokens += outTok;

    const modelKey = ev.model || 'unknown';
    const modelRow = modelMap.get(modelKey) ?? {
      model: modelKey,
      requests: 0,
      errors: 0,
      inputTokens: 0,
      outputTokens: 0,
    };
    modelRow.requests += 1;
    if (ev.status === 'error') modelRow.errors += 1;
    modelRow.inputTokens += inTok;
    modelRow.outputTokens += outTok;
    modelMap.set(modelKey, modelRow);

    const userRow = userMap.get(ev.ownerUid) ?? {
      ownerUid: ev.ownerUid,
      requests: 0,
      errors: 0,
      totalTokens: 0,
    };
    userRow.requests += 1;
    if (ev.status === 'error') userRow.errors += 1;
    userRow.totalTokens += inTok + outTok;
    userMap.set(ev.ownerUid, userRow);

    const wsRow = wsMap.get(ev.workspaceId) ?? {
      workspaceId: ev.workspaceId,
      requests: 0,
      errors: 0,
      totalTokens: 0,
    };
    wsRow.requests += 1;
    if (ev.status === 'error') wsRow.errors += 1;
    wsRow.totalTokens += inTok + outTok;
    wsMap.set(ev.workspaceId, wsRow);
  }

  const daily = buildDailySeries(
    aiEvents.filter((e) => e.status === 'success').map((e) => e.createdAt),
    range,
    nowMs,
    aiEvents.filter((e) => e.status === 'error').map((e) => e.createdAt)
  );

  const errors = aiEvents
    .filter((e) => e.status === 'error')
    .slice(0, 50)
    .map((e) => ({
      id: e.id,
      projectName: e.projectName,
      model: e.model || 'unknown',
      mode: e.mode || e.kind,
      errorMessage: e.errorMessage || 'Unknown AI request failure',
      ownerUid: e.ownerUid,
      workspaceId: e.workspaceId,
      createdAt: e.createdAt,
    }));

  return {
    totalRequests: aiEvents.length,
    successRequests,
    failedRequests,
    buildRequests,
    planRequests,
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    byModel: [...modelMap.values()].sort((a, b) => b.requests - a.requests),
    byUser: [...userMap.values()].sort((a, b) => b.requests - a.requests),
    byWorkspace: [...wsMap.values()].sort((a, b) => b.requests - a.requests),
    daily,
    errors,
  };
}

export function isFailedDeploymentStatus(status: string): boolean {
  const s = status.toLowerCase();
  return s === 'error' || s === 'failed' || s === 'canceled' || s === 'cancelled';
}

export function countDeploymentOutcomes(deployments: RecordedDeployment[]): {
  total: number;
  failed: number;
  succeeded: number;
  inProgress: number;
} {
  let failed = 0;
  let succeeded = 0;
  let inProgress = 0;
  for (const d of deployments) {
    const s = d.status.toLowerCase();
    if (isFailedDeploymentStatus(s)) failed += 1;
    else if (s === 'ready' || s === 'success' || s === 'succeeded' || s === 'deployed' || s === 'synced') succeeded += 1;
    else inProgress += 1;
  }
  return { total: deployments.length, failed, succeeded, inProgress };
}
