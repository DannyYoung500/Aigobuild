import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AuthGatePanel } from '../components/AuthGatePanel';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';
import { PageMediaBanner } from '../components/PageMediaBanner';
import analyticsPhoto from '../assets/images/template_analytics_mono_1798229342857.jpg';

interface AnalyticsResponse {
  totals: {
    aiRequests: number;
    builds: number;
    deployments: number;
    databaseOps: number;
    inputTokens: number;
    outputTokens: number;
    errorCount: number;
  };
  byProject: Array<{
    projectId: string;
    projectName: string;
    aiRequests: number;
    builds: number;
    deployments: number;
    tokens: number;
  }>;
  daily: Array<{
    date: string;
    requests: number;
    builds: number;
    deployments: number;
  }>;
  recentEvents: Array<{
    id: string;
    projectId: string;
    projectName: string;
    kind: string;
    model?: string;
    inputTokens: number;
    outputTokens: number;
    status: string;
    errorMessage?: string;
    durationMs: number;
    createdAt: number;
  }>;
  limits: {
    maxConnectorsPerWorkspace: number;
    connectedConnectors: number;
    recordedEvents: number;
    externalQuotaNote: string;
  };
}

export function AnalyticsPage() {
  const { user, activeWorkspaceId, activeWorkspace } = useApp();
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (!user || !activeWorkspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AnalyticsResponse>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/analytics`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load usage analytics.');
    } finally {
      setLoading(false);
    }
  }, [user, activeWorkspaceId]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const totalTokens = (data?.totals.inputTokens ?? 0) + (data?.totals.outputTokens ?? 0);

  const maxDailyCount = useMemo(() => {
    if (!data?.daily.length) return 1;
    return Math.max(
      1,
      ...data.daily.map((d) => d.requests + d.builds + d.deployments)
    );
  }, [data]);

  return (
    <AppShell
      title="Usage Analytics"
      subtitle="Recorded platform activity across AI requests, builds, deployments, and token usage. Zero estimated or simulated metrics."
      actions={
        user && (
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            disabled={loading}
            className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )
      }
    >
      <div className="mb-6">
        <PageMediaBanner
          compact
          eyebrow="Platform Telemetry"
          title="Verified usage & activity"
          description="Inspect real server-recorded AI requests, builds, deployments, and token volumes across every workspace project with zero simulated figures."
          imageSrc={analyticsPhoto}
          imageAlt="Monochrome architectural analytics grid artwork"
          logos={['groq', 'gemini', 'openai', 'anthropic', 'supabase', 'vercel', 'analytics']}
        />
      </div>
      {!user ? (
        <AuthGatePanel
          title="Sign in to view recorded usage analytics"
          description="Usage metrics are aggregated strictly from verified server events inside your active workspace."
        />
      ) : (
        <div className="space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs">
              {error}
            </div>
          )}

          {/* KPI row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'AI Requests',
                value: data?.totals.aiRequests ?? 0,
                hint: data?.totals.errorCount ? `${data.totals.errorCount} failed` : 'Recorded calls',
              },
              {
                label: 'Build Runs',
                value: data?.totals.builds ?? 0,
                hint: 'Generated builds',
              },
              {
                label: 'Deployments',
                value: data?.totals.deployments ?? 0,
                hint: 'Vercel releases',
              },
              {
                label: 'Recorded Tokens',
                value: totalTokens.toLocaleString(),
                hint: `${(data?.totals.inputTokens ?? 0).toLocaleString()} in · ${(
                  data?.totals.outputTokens ?? 0
                ).toLocaleString()} out`,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 space-y-1.5"
              >
                <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                  {kpi.label}
                </p>
                <p className="font-display text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums">
                  {loading && !data ? '—' : kpi.value}
                </p>
                <p className="text-[11px] text-zinc-500">{kpi.hint}</p>
              </div>
            ))}
          </div>

          {/* Daily activity chart */}
          <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-sm font-semibold">Activity over time (last 14 active days)</h2>
                <p className="text-xs text-zinc-500">
                  Workspace: {activeWorkspace?.name ?? 'Personal'} · {data?.limits.recordedEvents ?? 0} total recorded event{(data?.limits.recordedEvents ?? 0) === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#09090b] dark:bg-[#fafafa]" /> AI
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-zinc-500" /> Build
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-zinc-300 dark:bg-zinc-700" /> Deploy
                </span>
              </div>
            </div>

            {!data || data.daily.length === 0 ? (
              <div className="border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl py-12 px-4 text-center space-y-2">
                <Activity className="w-5 h-5 text-zinc-400 mx-auto" />
                <p className="text-xs font-medium">No activity recorded yet</p>
                <p className="text-[11px] text-zinc-500 max-w-sm mx-auto">
                  Start an AI chat, inspect a database schema, or deploy a project to see real daily metrics populate here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <svg
                  viewBox={`0 0 ${Math.max(420, data.daily.length * 48)} 190`}
                  className="w-full min-w-[420px] h-48"
                  role="img"
                  aria-label="Daily platform activity bar chart"
                >
                  <line x1="0" y1="150" x2={Math.max(420, data.daily.length * 48)} y2="150" className="stroke-zinc-200 dark:stroke-zinc-800" strokeWidth="1" />
                  {data.daily.map((d, idx) => {
                    const slotW = Math.max(420, data.daily.length * 48) / data.daily.length;
                    const barW = Math.min(28, slotW * 0.55);
                    const x = idx * slotW + (slotW - barW) / 2;
                    const scale = 128 / maxDailyCount;
                    const hReq = d.requests * scale;
                    const hBld = d.builds * scale;
                    const hDep = d.deployments * scale;
                    return (
                      <g key={d.date}>
                        <rect
                          x={x}
                          y={150 - hReq}
                          width={barW}
                          height={hReq}
                          rx="2"
                          className="fill-[#09090b] dark:fill-[#fafafa]"
                        />
                        <rect
                          x={x}
                          y={150 - hReq - hBld}
                          width={barW}
                          height={hBld}
                          rx="2"
                          className="fill-zinc-500"
                        />
                        <rect
                          x={x}
                          y={150 - hReq - hBld - hDep}
                          width={barW}
                          height={hDep}
                          rx="2"
                          className="fill-zinc-300 dark:fill-zinc-700"
                        />
                        <text
                          x={x + barW / 2}
                          y="170"
                          textAnchor="middle"
                          className="fill-zinc-500 text-[10px] font-mono"
                        >
                          {d.date.slice(5)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-5">
            {/* Usage by project */}
            <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
                <h2 className="text-sm font-semibold">Usage by project</h2>
              </div>
              {!data || data.byProject.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">No project usage recorded yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40">
                        <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">Project</th>
                        <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500 text-right">AI</th>
                        <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500 text-right">Builds</th>
                        <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500 text-right">Deploy</th>
                        <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500 text-right">Tokens</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {data.byProject.map((p) => (
                        <tr key={p.projectId}>
                          <td className="px-4 py-2.5 text-xs font-medium truncate max-w-[180px]">
                            {p.projectName}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-mono text-right tabular-nums">{p.aiRequests}</td>
                          <td className="px-4 py-2.5 text-xs font-mono text-right tabular-nums">{p.builds}</td>
                          <td className="px-4 py-2.5 text-xs font-mono text-right tabular-nums">{p.deployments}</td>
                          <td className="px-4 py-2.5 text-xs font-mono text-right tabular-nums">
                            {p.tokens.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Account limits */}
            <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-semibold">Workspace limits & quotas</h2>
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-200 dark:border-zinc-800">
                  <span className="text-zinc-500">Connected integrations</span>
                  <span className="font-mono font-medium">
                    {data?.limits.connectedConnectors ?? 0} / {data?.limits.maxConnectorsPerWorkspace ?? 11}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-200 dark:border-zinc-800">
                  <span className="text-zinc-500">Database operations</span>
                  <span className="font-mono font-medium">{data?.totals.databaseOps ?? 0}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-200 dark:border-zinc-800">
                  <span className="text-zinc-500">Total recorded events</span>
                  <span className="font-mono font-medium">{data?.limits.recordedEvents ?? 0}</span>
                </div>
                <p className="text-[11px] text-zinc-500 leading-relaxed pt-1">
                  {data?.limits.externalQuotaNote ??
                    'Gemini, Supabase, and Vercel enforce usage quotas directly inside your connected provider accounts.'}
                </p>
              </div>
            </section>
          </div>

          {/* Recent events */}
          <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="text-sm font-semibold">Recent recorded events</h2>
            </div>
            {!data || data.recentEvents.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">No events recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40">
                      <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">Time</th>
                      <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">Type</th>
                      <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">Project</th>
                      <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">Model</th>
                      <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500 text-right">Tokens</th>
                      <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500 text-right">Duration</th>
                      <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {data.recentEvents.map((ev) => (
                      <tr key={ev.id}>
                        <td className="px-4 py-2.5 text-[11px] font-mono text-zinc-500 whitespace-nowrap">
                          {new Date(ev.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-mono">{ev.kind}</td>
                        <td className="px-4 py-2.5 text-xs truncate max-w-[160px]">{ev.projectName}</td>
                        <td className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">
                          {ev.model || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-mono text-right tabular-nums">
                          {ev.inputTokens + ev.outputTokens > 0
                            ? (ev.inputTokens + ev.outputTokens).toLocaleString()
                            : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-mono text-right tabular-nums text-zinc-500">
                          {ev.durationMs}ms
                        </td>
                        <td className="px-4 py-2.5 text-[11px] font-mono" title={ev.errorMessage}>
                          {ev.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
