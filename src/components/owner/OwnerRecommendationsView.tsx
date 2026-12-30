import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { RichSelect } from '../RichSelect';
import type {
  OwnerAdvisorResponse,
  OwnerRecommendationCategory,
  OwnerSection,
} from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { downloadOwnerExport } from '../../services/ownerExport';

const CATEGORIES: Array<{ id: 'all' | OwnerRecommendationCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'security', label: 'Security' },
  { id: 'reliability', label: 'Reliability' },
  { id: 'cost', label: 'Cost' },
  { id: 'configuration', label: 'Config' },
  { id: 'growth', label: 'Growth' },
];

function fmtDate(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function fmtLatency(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)}ms`;
}

function readSnoozedIds(storageKey: string): string[] {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function OwnerRecommendationsView({
  ownerEmail,
  onNavigateSection,
}: {
  ownerEmail: string;
  onNavigateSection: (s: OwnerSection) => void;
}) {
  const storageKey = `aigobuild-owner-snoozed-recs:${(ownerEmail || 'owner').toLowerCase()}`;
  const [data, setData] = useState<OwnerAdvisorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [category, setCategory] = useState<'all' | OwnerRecommendationCategory>('all');
  const [priority, setPriority] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [query, setQuery] = useState('');
  const [showSnoozed, setShowSnoozed] = useState(false);
  const [snoozedIds, setSnoozedIds] = useState<string[]>(() => readSnoozedIds(storageKey));

  useEffect(() => {
    setSnoozedIds(readSnoozedIds(storageKey));
  }, [storageKey]);

  const persistSnoozed = useCallback(
    (next: string[]) => {
      setSnoozedIds(next);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    },
    [storageKey]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<OwnerAdvisorResponse>('/api/owner/recommendations');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load advisor recommendations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const snoozedSet = useMemo(() => new Set(snoozedIds), [snoozedIds]);

  const counts = useMemo(() => {
    const recs = data?.recommendations ?? [];
    return {
      critical: recs.filter((r) => r.priority === 'critical').length,
      warning: recs.filter((r) => r.priority === 'warning').length,
      info: recs.filter((r) => r.priority === 'info').length,
      snoozed: recs.filter((r) => r.dismissible !== false && snoozedSet.has(r.id)).length,
    };
  }, [data, snoozedSet]);

  const filteredRecs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.recommendations ?? []).filter((rec) => {
      const isSnoozed = rec.dismissible !== false && snoozedSet.has(rec.id);
      if (!showSnoozed && isSnoozed) return false;
      if (category !== 'all' && rec.category !== category) return false;
      if (priority !== 'all' && rec.priority !== priority) return false;
      if (q) {
        const hay = `${rec.title} ${rec.description} ${rec.category ?? ''} ${rec.section}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, category, priority, query, showSnoozed, snoozedSet]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">Advisor &amp; Recommendations</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Prioritized operational guidance, readiness checks, AI reliability signals, and account health derived strictly from live platform data.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            disabled={exporting}
            onClick={() => {
              setExporting(true);
              void downloadOwnerExport(
                '/api/owner/export/readiness',
                'aigobuild-readiness-report.json'
              )
                .catch((err) => setError(err instanceof Error ? err.message : 'Report export failed.'))
                .finally(() => setExporting(false));
            }}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export Report JSON
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#111113] px-4 py-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* Executive Posture Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs text-zinc-500">Readiness score</p>
                <span className="text-[11px] font-mono uppercase text-zinc-400">
                  {data.readiness.grade}
                </span>
              </div>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {data.readiness.score}
                <span className="text-xs font-normal text-zinc-400">/100</span>
              </p>
              <div className="h-1 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-[#09090b] dark:bg-[#fafafa] transition-all duration-300"
                  style={{ width: `${Math.max(4, Math.min(100, data.readiness.score))}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-1.5">
              <p className="text-xs text-zinc-500">Open recommendations</p>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {data.recommendations.length}
              </p>
              <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                {counts.critical} crit · {counts.warning} warn · {counts.info} info
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-1.5">
              <p className="text-xs text-zinc-500">AI reliability</p>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {data.aiReliability.successRatePct !== null
                  ? `${data.aiReliability.successRatePct}%`
                  : '—'}
              </p>
              <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                p95 {fmtLatency(data.aiReliability.p95LatencyMs)} · {data.anomalies.length} alert{data.anomalies.length === 1 ? '' : 's'}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-1.5">
              <p className="text-xs text-zinc-500">Account health</p>
              <p className="font-display text-2xl font-semibold tabular-nums">
                {data.userHealthSummary.averageScore !== null
                  ? `${data.userHealthSummary.averageScore}/100`
                  : '—'}
              </p>
              <p className="text-[11px] text-zinc-400 font-mono tabular-nums">
                {data.userHealthSummary.healthy} ok · {data.userHealthSummary.watch} watch · {data.userHealthSummary.atRisk} risk
              </p>
            </div>
          </div>

          {/* Active Anomalies */}
          {data.anomalies.length > 0 && (
            <section className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Active anomalies requiring attention</h3>
                <span className="text-[11px] font-mono text-zinc-500">
                  {data.anomalies.length} detected
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.anomalies.map((alert) => (
                  <div
                    key={alert.id}
                    className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0d0d10] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">{alert.title}</span>
                      <span className="font-mono text-[10px] uppercase text-zinc-500 shrink-0">
                        {alert.severity} · {alert.metric}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 leading-relaxed">{alert.detail}</p>
                    <button
                      type="button"
                      onClick={() => onNavigateSection(alert.section)}
                      className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline"
                    >
                      Investigate <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recommendations Filter & Cards */}
          <section className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Recommendation category filter">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={category === cat.id}
                    onClick={() => setCategory(cat.id)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors ${
                      category === cat.id
                        ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                        : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter recommendations…"
                    aria-label="Filter recommendations"
                    className="h-8 w-48 pl-8 pr-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                  />
                </div>
                <RichSelect
                  ariaLabel="Priority filter"
                  value={priority}
                  onChange={(val) => setPriority(val as 'all' | 'critical' | 'warning' | 'info')}
                  size="xs"
                  align="right"
                  triggerClassName="min-w-[128px]"
                  options={[
                    { value: 'all', label: 'All priorities' },
                    { value: 'critical', label: 'Critical', statusDot: 'offline' },
                    { value: 'warning', label: 'Warning', statusDot: 'muted' },
                    { value: 'info', label: 'Info', statusDot: 'online' },
                  ]}
                />
                <button
                  type="button"
                  onClick={() => setShowSnoozed((prev) => !prev)}
                  className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs text-zinc-600 dark:text-zinc-400 inline-flex items-center gap-1.5 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                >
                  {showSnoozed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showSnoozed ? 'Hide snoozed' : `Snoozed (${counts.snoozed})`}
                </button>
                {counts.snoozed > 0 && (
                  <button
                    type="button"
                    onClick={() => persistSnoozed([])}
                    className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs text-zinc-600 dark:text-zinc-400 inline-flex items-center gap-1 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore
                  </button>
                )}
              </div>
            </div>

            {filteredRecs.length === 0 ? (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-10 text-center space-y-1.5">
                <CheckCircle2 className="w-5 h-5 text-zinc-400 mx-auto" />
                <p className="text-xs font-medium">No recommendations match your current filters.</p>
                <p className="text-[11px] text-zinc-500">
                  {counts.snoozed > 0 && !showSnoozed
                    ? `${counts.snoozed} snoozed item(s) are hidden.`
                    : 'Everything checked in this category looks solid.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {filteredRecs.map((rec) => {
                  const isSnoozed = rec.dismissible !== false && snoozedSet.has(rec.id);
                  const pinned = rec.dismissible === false;
                  return (
                    <article
                      key={rec.id}
                      className={`rounded-xl border bg-white dark:bg-[#111113] p-4 flex flex-col justify-between gap-3 ${
                        rec.priority === 'critical'
                          ? 'border-zinc-400 dark:border-zinc-600'
                          : 'border-zinc-200 dark:border-zinc-800'
                      } ${isSnoozed ? 'opacity-65' : ''}`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wide text-zinc-500">
                          <span>
                            {rec.priority} · {rec.category ?? 'general'} · {rec.impact ?? 'medium'} impact
                          </span>
                          {pinned && <span className="text-zinc-700 dark:text-zinc-300">Pinned</span>}
                        </div>
                        <h3 className="text-sm font-semibold text-[#09090b] dark:text-[#fafafa]">
                          {rec.title}
                        </h3>
                        <p className="text-xs text-zinc-500 leading-relaxed">{rec.description}</p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/70">
                        <button
                          type="button"
                          onClick={() => onNavigateSection(rec.section)}
                          className="text-xs font-medium inline-flex items-center gap-1 hover:underline"
                        >
                          {rec.actionLabel}
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        {!pinned && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isSnoozed) {
                                persistSnoozed(snoozedIds.filter((id) => id !== rec.id));
                              } else {
                                persistSnoozed([...snoozedIds, rec.id]);
                              }
                            }}
                            className="text-[11px] text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                          >
                            {isSnoozed ? 'Restore' : 'Snooze'}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Full Readiness Checklist */}
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Weighted readiness checklist</h3>
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                Score {data.readiness.score}/100
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                  <tr>
                    <th className="px-5 py-2 font-medium">Check</th>
                    <th className="px-4 py-2 font-medium text-right">Weight</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium">Detail</th>
                    <th className="px-5 py-2 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {data.readiness.checks.map((chk) => (
                    <tr key={chk.id}>
                      <td className="px-5 py-2.5 font-medium whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          {chk.status === 'pass' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          )}
                          {chk.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-500">
                        {chk.weight > 0 ? `${chk.weight}%` : 'Opt'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] uppercase text-zinc-600 dark:text-zinc-300">
                        {chk.status}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-500 max-w-md">{chk.detail}</td>
                      <td className="px-5 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onNavigateSection(chk.section)}
                          className="text-xs font-medium hover:underline"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Account Health Watchlist */}
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Account health watchlist</h3>
              <button
                type="button"
                onClick={() => onNavigateSection('users')}
                className="text-xs text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
              >
                Manage users
              </button>
            </div>
            {data.userHealth.length === 0 ? (
              <p className="px-5 py-8 text-xs text-zinc-500 text-center">
                No user accounts recorded yet. Health scores appear automatically as accounts sign in.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                    <tr>
                      <th className="px-5 py-2 font-medium">Account</th>
                      <th className="px-4 py-2 font-medium text-right">Score</th>
                      <th className="px-4 py-2 font-medium">Signals</th>
                      <th className="px-4 py-2 font-medium text-right">AI 24h</th>
                      <th className="px-4 py-2 font-medium text-right">Quota</th>
                      <th className="px-4 py-2 font-medium text-right">Error 7d</th>
                      <th className="px-5 py-2 font-medium text-right">Last active</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {data.userHealth.slice(0, 15).map((u) => (
                      <tr key={u.uid}>
                        <td className="px-5 py-2.5">
                          <p className="font-medium truncate max-w-[200px]">{u.displayName}</p>
                          <p className="text-[11px] text-zinc-500 truncate max-w-[200px]">{u.email || u.uid}</p>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-medium">{u.score}</span>
                          <span className="text-zinc-400"> · {u.band.replace('_', ' ')}</span>
                        </td>
                        <td className="px-4 py-2.5 text-zinc-500 max-w-xs">
                          {u.reasons.length > 0 ? u.reasons.join(' · ') : 'Healthy baseline'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{u.aiRequests24h}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-500">
                          {u.quotaPct !== null ? `${u.quotaPct}%` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-500">
                          {u.errorRatePct !== null ? `${u.errorRatePct}%` : '—'}
                        </td>
                        <td className="px-5 py-2.5 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                          {fmtDate(u.lastActivityAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
