import { AlertTriangle, ArrowRight, CheckCircle2, RefreshCw } from 'lucide-react';
import type { DailySeriesPoint, OwnerOverviewResponse, OwnerSection } from '../../ownerTypes';
import type { Project } from '../../types';
import { PageMediaBanner } from '../PageMediaBanner';
import { ProviderLogo } from '../ProviderLogo';
import ownerHeroPhoto from '../../assets/images/landing_hero_monolith_1798392391317.jpg';
import { MonochromeAreaChart, MonochromeBarChart } from './OwnerCharts';

function formatBytes(bytes: number | null): string {
  if (bytes === null || bytes === undefined) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtLatency(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)}ms`;
}

export function OwnerOverviewView({
  data,
  loading,
  error,
  projects,
  projectSeries,
  firestoreError,
  onRefresh,
  onNavigateSection,
}: {
  data: OwnerOverviewResponse | null;
  loading: boolean;
  error: string | null;
  projects: Project[];
  projectSeries: DailySeriesPoint[];
  firestoreError: string | null;
  onRefresh: () => void;
  onNavigateSection: (s: OwnerSection) => void;
}) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-64 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] animate-pulse" />
          <div className="h-64 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] p-6 space-y-3">
        <p className="text-sm font-medium">Unable to load overview metrics</p>
        <p className="text-xs text-zinc-500">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="h-8 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const kpis = [
    { label: 'Total users', value: data.metrics.totalUsers.toLocaleString(), sub: `${data.metrics.suspendedUsers} suspended`, section: 'users' as OwnerSection },
    { label: 'New users', value: data.metrics.newUsers.toLocaleString(), sub: `Last ${data.range === 'all' ? 'all time' : data.range}`, section: 'users' as OwnerSection },
    { label: 'Active users', value: data.metrics.activeUsers.toLocaleString(), sub: 'Seen in selected window', section: 'users' as OwnerSection },
    { label: 'Total workspaces', value: data.metrics.totalWorkspaces.toLocaleString(), sub: `${data.metrics.connectedIntegrations} connected tools`, section: 'workspaces' as OwnerSection },
    { label: 'Total projects', value: firestoreError ? 'Unavailable' : projects.length.toLocaleString(), sub: firestoreError ? 'Firestore rule error' : 'Saved in Cloud Firestore', section: 'projects' as OwnerSection },
    { label: 'AI requests', value: data.metrics.aiRequests.toLocaleString(), sub: `${data.metrics.aiSuccessRequests} ok · ${data.metrics.aiFailedRequests} failed`, section: 'ai-usage' as OwnerSection },
    { label: 'Total deployments', value: data.metrics.totalDeployments.toLocaleString(), sub: 'Vercel & GitHub syncs', section: 'deployments' as OwnerSection },
    { label: 'Failed deployments', value: data.metrics.failedDeployments.toLocaleString(), sub: 'Recorded error states', section: 'deployments' as OwnerSection },
    { label: 'Platform errors', value: data.metrics.platformErrors.toLocaleString(), sub: 'AI, deploy & security', section: 'security' as OwnerSection },
    { label: 'Operational store', value: formatBytes(data.metrics.storeBytes), sub: 'Server JSON store size', section: 'health' as OwnerSection },
  ];

  const healthRows = [
    { label: 'API Server', state: data.health.server === 'operational' ? 'Operational' : 'Degraded' },
    { label: 'AI Gateway', state: data.health.aiGateway === 'configured' ? 'Configured' : 'Not configured' },
    { label: 'Credential Encryption', state: data.health.encryption === 'persistent' ? 'Persistent key' : 'Ephemeral key' },
    { label: 'Supabase Admin', state: data.health.supabaseAdmin === 'connected' ? 'Connected' : 'Not connected' },
    { label: 'Stripe Billing', state: data.health.stripeBilling === 'connected' ? 'Connected' : 'Not connected' },
    { label: 'Maintenance Mode', state: data.health.maintenanceMode ? 'Active' : 'Off' },
  ];

  return (
    <div className="space-y-6">
      <PageMediaBanner
        compact
        eyebrow="Owner Console"
        title="Platform Overview"
        description={`Live metrics sourced from ${data.dataSources.authProvider} auth, Cloud Firestore, and the AigoBuild server store.${
          data.health.maintenanceMode ? ' Maintenance mode is currently active.' : ''
        }`}
        imageSrc={ownerHeroPhoto}
        imageAlt="Monochrome architectural studio monolith artwork"
        logos={['gemini', 'openai', 'anthropic', 'supabase', 'github', 'vercel', 'stripe', 'paystack']}
        actions={
          <button
            type="button"
            onClick={onRefresh}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigateSection(kpi.section)}
            className="text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
          >
            <p className="text-xs text-zinc-500 truncate">{kpi.label}</p>
            <p className="font-display text-2xl font-semibold tracking-tight tabular-nums mt-1.5 text-[#09090b] dark:text-[#fafafa]">
              {kpi.value}
            </p>
            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1 truncate">{kpi.sub}</p>
          </button>
        ))}
      </div>

      {/* Executive Operational Pulse */}
      {data.insights && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigateSection('recommendations')}
            className="text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors space-y-2"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-zinc-500">Readiness posture</span>
              <span className="font-mono text-[10px] uppercase text-zinc-400">
                {data.insights.readiness.grade}
              </span>
            </div>
            <p className="font-display text-2xl font-semibold tabular-nums">
              {data.insights.readiness.score}
              <span className="text-xs font-normal text-zinc-400">/100</span>
            </p>
            <div className="h-1 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-[#09090b] dark:bg-[#fafafa] transition-all duration-300"
                style={{ width: `${Math.max(4, Math.min(100, data.insights.readiness.score))}%` }}
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('ai-usage')}
            className="text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors space-y-1.5"
          >
            <span className="text-xs text-zinc-500">AI reliability ({data.range.toUpperCase()})</span>
            <p className="font-display text-2xl font-semibold tabular-nums">
              {data.insights.aiReliability?.successRatePct !== null &&
              data.insights.aiReliability?.successRatePct !== undefined
                ? `${data.insights.aiReliability.successRatePct}%`
                : '—'}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-zinc-400">
              p50 {fmtLatency(data.insights.aiReliability?.p50LatencyMs)} · p95 {fmtLatency(data.insights.aiReliability?.p95LatencyMs)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('users')}
            className="text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors space-y-1.5"
          >
            <span className="text-xs text-zinc-500">Quota pressure (24h)</span>
            <p className="font-display text-2xl font-semibold tabular-nums">
              {data.insights.quotaSummary
                ? `${data.insights.quotaSummary.atLimitUsers + data.insights.quotaSummary.nearLimitUsers}`
                : '0'}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-zinc-400">
              {data.insights.quotaSummary
                ? `${data.insights.quotaSummary.atLimitUsers} at limit · ${data.insights.quotaSummary.nearLimitUsers} near · ${data.insights.quotaSummary.limitedUsers} capped`
                : 'No rate-limited accounts'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('recommendations')}
            className="text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors space-y-1.5"
          >
            <span className="text-xs text-zinc-500">Account health</span>
            <p className="font-display text-2xl font-semibold tabular-nums">
              {data.insights.userHealthSummary?.averageScore !== null &&
              data.insights.userHealthSummary?.averageScore !== undefined
                ? `${data.insights.userHealthSummary.averageScore}/100`
                : '—'}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-zinc-400">
              {data.insights.userHealthSummary
                ? `${data.insights.userHealthSummary.healthy} ok · ${data.insights.userHealthSummary.watch} watch · ${data.insights.userHealthSummary.atRisk} risk`
                : 'No accounts yet'}
            </p>
          </button>
        </div>
      )}

      {/* Readiness, Anomalies & Recommendations */}
      {data.insights && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Platform readiness</h3>
                <p className="text-[11px] text-zinc-500 mt-0.5 capitalize">
                  {data.insights.readiness.grade} operational posture
                </p>
              </div>
              <span className="font-display text-2xl font-semibold tabular-nums">
                {data.insights.readiness.score}
                <span className="text-xs font-normal text-zinc-400">/100</span>
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-[#09090b] dark:bg-[#fafafa] transition-all duration-300"
                style={{ width: `${Math.max(4, Math.min(100, data.insights.readiness.score))}%` }}
              />
            </div>
            <ul className="space-y-1.5 text-xs">
              {data.insights.readiness.checks.slice(0, 5).map((chk) => (
                <li key={chk.id} className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateSection(chk.section)}
                    className="inline-flex items-center gap-2 min-w-0 text-left text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                  >
                    {chk.status === 'pass' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    )}
                    <span className="truncate">{chk.label}</span>
                  </button>
                  <span className="font-mono text-[10px] uppercase text-zinc-400 shrink-0">
                    {chk.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">Anomaly alerts</h3>
              <span className="text-[11px] font-mono text-zinc-500">
                {data.insights.anomalies.length} active
              </span>
            </div>
            {data.insights.anomalies.length === 0 ? (
              <div className="py-6 text-center space-y-1">
                <CheckCircle2 className="w-5 h-5 text-zinc-400 mx-auto" />
                <p className="text-xs text-zinc-500">No active anomalies detected.</p>
                <p className="text-[11px] text-zinc-400">
                  Monitoring AI errors, usage spikes, deployments, connectors, and blocked owner logins.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {data.insights.anomalies.map((alert) => (
                  <li key={alert.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">{alert.title}</span>
                      <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 shrink-0">
                        {alert.metric}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 leading-snug">{alert.detail}</p>
                    <button
                      type="button"
                      onClick={() => onNavigateSection(alert.section)}
                      className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline"
                    >
                      Investigate <ArrowRight className="w-3 h-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">Recommendations</h3>
              <button
                type="button"
                onClick={() => onNavigateSection('recommendations')}
                className="text-[11px] font-medium text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] inline-flex items-center gap-1"
              >
                Open Advisor ({data.insights.recommendations.length}) <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {data.insights.recommendations.length === 0 ? (
              <p className="py-8 text-xs text-zinc-500 text-center">All recommended checks are complete.</p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {data.insights.recommendations.slice(0, 4).map((rec) => (
                  <li key={rec.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">{rec.title}</span>
                      <span className="font-mono text-[10px] uppercase text-zinc-400 shrink-0">
                        {rec.priority}{rec.category ? ` · ${rec.category}` : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 leading-snug">{rec.description}</p>
                    <button
                      type="button"
                      onClick={() => onNavigateSection(rec.section)}
                      className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline"
                    >
                      {rec.actionLabel} <ArrowRight className="w-3 h-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">User growth</h3>
            <span className="text-[11px] font-mono text-zinc-500">{data.range.toUpperCase()}</span>
          </div>
          <MonochromeAreaChart
            data={data.charts.userGrowth}
            primaryLabel="New users"
            emptyMessage="No new user records in this period."
          />
        </section>

        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">Project creation</h3>
            <span className="text-[11px] font-mono text-zinc-500">Firestore</span>
          </div>
          <MonochromeBarChart
            data={projectSeries}
            emptyMessage={firestoreError ? 'Firestore project read unavailable.' : 'No projects created in this period.'}
          />
        </section>

        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">AI usage</h3>
            <span className="text-[11px] font-mono text-zinc-500">Success / Errors</span>
          </div>
          <MonochromeAreaChart
            data={data.charts.aiUsage}
            primaryLabel="Succeeded"
            secondaryLabel="Failed"
            emptyMessage="No AI requests recorded in this period."
          />
        </section>
      </div>

      {/* System Health + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold">System health</h3>
            <button
              type="button"
              onClick={() => onNavigateSection('health')}
              className="text-xs text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
            >
              Details
            </button>
          </div>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {healthRows.map((row) => {
              const logoId =
                row.label === 'Supabase Admin'
                  ? 'supabase'
                  : row.label === 'Stripe Billing'
                  ? 'stripe'
                  : row.label === 'AI Gateway'
                  ? 'gemini'
                  : null;
              return (
                <li key={row.label} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                    {logoId && <ProviderLogo providerId={logoId} size={14} bare />}
                    {row.label}
                  </span>
                  <span className="font-mono text-[11px] text-[#09090b] dark:text-[#fafafa]">{row.state}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="lg:col-span-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent platform activity</h3>
            <button
              type="button"
              onClick={() => onNavigateSection('audit-logs')}
              className="text-xs text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
            >
              Audit logs
            </button>
          </div>
          {data.recentActivity.length === 0 ? (
            <p className="px-5 py-10 text-xs text-zinc-500 text-center">No workspace activity recorded yet.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {data.recentActivity.slice(0, 7).map((act) => (
                <li key={act.id} className="px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                  <div className="min-w-0">
                    <span className="font-medium text-[#09090b] dark:text-[#fafafa]">{act.actorEmail || 'System'}</span>{' '}
                    <span className="text-zinc-500">{act.action}</span>{' '}
                    <span className="text-zinc-700 dark:text-zinc-300">{act.target}</span>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-400 shrink-0 tabular-nums">
                    {formatDate(act.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent Registrations & Deployments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent registrations</h3>
            <button
              type="button"
              onClick={() => onNavigateSection('users')}
              className="text-xs text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
            >
              Manage
            </button>
          </div>
          {data.recentRegistrations.length === 0 ? (
            <p className="px-5 py-8 text-xs text-zinc-500 text-center">No registered accounts recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                  <tr>
                    <th className="px-5 py-2 font-medium">User</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-5 py-2 font-medium text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {data.recentRegistrations.map((u) => (
                    <tr key={u.uid}>
                      <td className="px-5 py-2.5">
                        <p className="font-medium truncate max-w-[200px]">{u.displayName}</p>
                        <p className="text-[11px] text-zinc-500 truncate max-w-[200px]">{u.email}</p>
                      </td>
                      <td className="px-4 py-2.5 capitalize text-zinc-600 dark:text-zinc-400">
                        {u.isPlatformOwner ? 'Owner' : u.status}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                        {formatDate(u.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent deployments</h3>
            <button
              type="button"
              onClick={() => onNavigateSection('deployments')}
              className="text-xs text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
            >
              View all
            </button>
          </div>
          {data.recentDeployments.length === 0 ? (
            <p className="px-5 py-8 text-xs text-zinc-500 text-center">No deployments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                  <tr>
                    <th className="px-5 py-2 font-medium">Project</th>
                    <th className="px-4 py-2 font-medium">Provider</th>
                    <th className="px-5 py-2 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {data.recentDeployments.map((d) => (
                    <tr key={d.id}>
                      <td className="px-5 py-2.5 font-medium truncate max-w-[180px]">{d.projectName}</td>
                      <td className="px-4 py-2.5 capitalize text-zinc-500">
                        <span className="inline-flex items-center gap-1.5">
                          <ProviderLogo providerId={d.provider} size={14} bare />
                          {d.provider}
                        </span>
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono text-[11px]">{d.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
