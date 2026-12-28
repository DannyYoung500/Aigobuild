import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import type { OwnerAiUsageResponse, OwnerDateRange } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { downloadOwnerExport } from '../../services/ownerExport';
import { ProviderLogo, displayBrandLabel } from '../ProviderLogo';
import { MonochromeAreaChart } from './OwnerCharts';

function fmtLatency(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)}ms`;
}

export function OwnerAiUsageView({ dateRange }: { dateRange: OwnerDateRange }) {
  const [data, setData] = useState<OwnerAiUsageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<OwnerAiUsageResponse>(`/api/owner/ai-usage?range=${dateRange}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI usage metrics.');
    } finally {
      setLoading(false);
    }
  }, [dateRange]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">AI Usage &amp; Operations</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Recorded requests, build activity, token volume, and failure logs. Provider spend is shown only when a verified billing export is connected.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            disabled={exporting}
            onClick={() => {
              setExporting(true);
              void downloadOwnerExport(
                `/api/owner/export/ai-usage?format=csv&range=${dateRange}`,
                `aigobuild-ai-usage-${dateRange}.csv`
              )
                .catch((err) => setError(err instanceof Error ? err.message : 'Export failed.'))
                .finally(() => setExporting(false));
            }}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => {
              setExporting(true);
              void downloadOwnerExport(
                `/api/owner/export/ai-usage?format=json&range=${dateRange}`,
                `aigobuild-ai-usage-${dateRange}.json`
              )
                .catch((err) => setError(err instanceof Error ? err.message : 'Export failed.'))
                .finally(() => setExporting(false));
            }}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            JSON
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5"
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

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {[
              { label: 'Total requests', value: data.totalRequests.toLocaleString() },
              { label: 'Succeeded', value: data.successRequests.toLocaleString() },
              { label: 'Failed', value: data.failedRequests.toLocaleString() },
              { label: 'Build runs', value: data.buildRequests.toLocaleString() },
              { label: 'Input tokens', value: data.inputTokens.toLocaleString() },
              { label: 'Output tokens', value: data.outputTokens.toLocaleString() },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4">
                <p className="text-xs text-zinc-500">{stat.label}</p>
                <p className="font-display text-xl font-semibold tabular-nums mt-1">{stat.value}</p>
              </div>
            ))}
          </div>

          {data.reliability && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[
                {
                  label: 'Success rate',
                  value: data.reliability.successRatePct !== null ? `${data.reliability.successRatePct}%` : '—',
                },
                { label: 'p50 latency', value: fmtLatency(data.reliability.p50LatencyMs) },
                { label: 'p95 latency', value: fmtLatency(data.reliability.p95LatencyMs) },
                {
                  label: 'Avg tokens / req',
                  value: data.reliability.avgTokensPerReq !== null ? data.reliability.avgTokensPerReq.toLocaleString() : '—',
                },
                {
                  label: 'Input : Output',
                  value: data.reliability.inputOutputRatio !== null ? `${data.reliability.inputOutputRatio}:1` : '—',
                },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0d0d10] p-3.5">
                  <p className="text-[11px] text-zinc-500">{stat.label}</p>
                  <p className="font-mono text-base font-semibold tabular-nums mt-1">{stat.value}</p>
                </div>
              ))}
            </div>
          )}

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Requests per day</h3>
              <span className="text-[11px] text-zinc-500">{data.costNote}</span>
            </div>
            <MonochromeAreaChart
              data={data.daily}
              height={210}
              primaryLabel="Succeeded"
              secondaryLabel="Failed"
              emptyMessage="No AI usage events recorded in this date window."
            />
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Model usage</h3>
              </div>
              {data.byModel.length === 0 ? (
                <p className="px-4 py-8 text-xs text-zinc-500 text-center">No model activity yet.</p>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Model</th>
                      <th className="px-3 py-2 font-medium text-right">Reqs</th>
                      <th className="px-4 py-2 font-medium text-right">Err</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {data.byModel.map((m) => (
                      <tr key={m.model}>
                        <td className="px-4 py-2.5">
                          <div className="inline-flex items-center gap-2 min-w-0">
                            <ProviderLogo providerId={m.model} size={15} bare />
                            <span className="font-mono text-[11px] truncate" title={displayBrandLabel(m.model)}>{m.model}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">{m.requests}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-500">{m.errors}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Usage by user</h3>
              </div>
              {data.byUser.length === 0 ? (
                <p className="px-4 py-8 text-xs text-zinc-500 text-center">No user usage recorded yet.</p>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                  {data.byUser.slice(0, 10).map((u) => (
                    <li key={u.ownerUid} className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <span className="truncate">{u.label}</span>
                      <span className="font-mono tabular-nums text-[11px] text-zinc-500 shrink-0">
                        {u.requests} req · {u.totalTokens.toLocaleString()} tok
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Usage by workspace</h3>
              </div>
              {data.byWorkspace.length === 0 ? (
                <p className="px-4 py-8 text-xs text-zinc-500 text-center">No workspace usage recorded yet.</p>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                  {data.byWorkspace.slice(0, 10).map((w) => (
                    <li key={w.workspaceId} className="px-4 py-2.5 flex items-center justify-between gap-2">
                      <span className="truncate">{w.label}</span>
                      <span className="font-mono tabular-nums text-[11px] text-zinc-500 shrink-0">
                        {w.requests} req · {w.totalTokens.toLocaleString()} tok
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {data.reliability && data.reliability.topErrors.length > 0 && (
            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Top error signatures</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Error signature</th>
                      <th className="px-4 py-2 font-medium text-right">Count</th>
                      <th className="px-4 py-2 font-medium text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {data.reliability.topErrors.map((sig) => (
                      <tr key={sig.message}>
                        <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300 font-mono text-[11px] max-w-xl">
                          {sig.message}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{sig.count}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-500">{sig.pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Error history ({data.errors.length})</h3>
            </div>
            {data.errors.length === 0 ? (
              <p className="px-4 py-8 text-xs text-zinc-500 text-center">No AI errors recorded in this date window.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Project</th>
                      <th className="px-4 py-2 font-medium">Model</th>
                      <th className="px-4 py-2 font-medium">Error</th>
                      <th className="px-4 py-2 font-medium text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {data.errors.map((e) => (
                      <tr key={e.id}>
                        <td className="px-4 py-2.5 font-medium">{e.projectName}</td>
                        <td className="px-4 py-2.5">
                          <div className="inline-flex items-center gap-1.5">
                            <ProviderLogo providerId={e.model} size={14} bare />
                            <span className="font-mono text-[11px] text-zinc-500">{e.model}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300 max-w-md">{e.errorMessage}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                          {new Date(e.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
