import { useEffect, useState } from 'react';
import { Activity, ArrowRight, CheckCircle2, Download, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import type {
  OwnerAiDiagnosticsResponse,
  OwnerAiProbeResponse,
  OwnerHealthResponse,
  OwnerSection,
} from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { downloadOwnerExport } from '../../services/ownerExport';
import { ProviderLogo } from '../ProviderLogo';

function formatBytes(bytes: number | null): string {
  if (bytes === null || bytes === undefined) return 'Unavailable';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function OwnerHealthView({
  onNavigateSection,
}: {
  onNavigateSection?: (s: OwnerSection) => void;
}) {
  const [data, setData] = useState<OwnerHealthResponse | null>(null);
  const [aiDiag, setAiDiag] = useState<OwnerAiDiagnosticsResponse | null>(null);
  const [probe, setProbe] = useState<OwnerAiProbeResponse | null>(null);
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, diag] = await Promise.all([
        apiRequest<OwnerHealthResponse>('/api/owner/health'),
        apiRequest<OwnerAiDiagnosticsResponse>('/api/owner/ai/diagnostics').catch(() => null),
      ]);
      setData(res);
      if (diag) setAiDiag(diag);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check system health.');
    } finally {
      setLoading(false);
    }
  };

  const runLiveProbe = async () => {
    setProbing(true);
    setProbeError(null);
    try {
      const res = await apiRequest<OwnerAiProbeResponse>('/api/owner/ai/diagnostics/probe', {
        method: 'POST',
      });
      setProbe(res);
      const diag = await apiRequest<OwnerAiDiagnosticsResponse>('/api/owner/ai/diagnostics').catch(() => null);
      if (diag) setAiDiag(diag);
    } catch (err) {
      setProbeError(err instanceof Error ? err.message : 'Live diagnostics probe failed.');
    } finally {
      setProbing(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">System Health</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Live runtime status, memory utilization, service checks, and AI provider configuration state.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            disabled={downloading}
            onClick={() => {
              setDownloading(true);
              void downloadOwnerExport('/api/owner/export/diagnostics', 'aigobuild-diagnostics.json')
                .catch((err) => setError(err instanceof Error ? err.message : 'Diagnostics download failed.'))
                .finally(() => setDownloading(false));
            }}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Diagnostics JSON
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Re-check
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
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Platform status', value: data.status === 'operational' ? 'Operational' : 'Maintenance' },
              { label: 'Process uptime', value: formatUptime(data.runtime.uptimeSeconds) },
              { label: 'Heap used', value: formatBytes(data.runtime.heapUsedBytes) },
              { label: 'Errors (24h)', value: data.recentErrorCount.toLocaleString() },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4">
                <p className="text-xs text-zinc-500">{stat.label}</p>
                <p className="font-display text-xl font-semibold tabular-nums mt-1">{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Services &amp; Infrastructure</h3>
              </div>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                {data.services.map((s) => (
                  <li key={s.id} className="px-4 py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="mt-0.5 shrink-0">
                        <ProviderLogo providerId={s.name} size={18} bare />
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-[#09090b] dark:text-[#fafafa]">{s.name}</p>
                        <p className="text-[11px] text-zinc-500 mt-0.5">{s.detail}</p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300 shrink-0 capitalize">
                      {s.status.replace('_', ' ')}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">AI Providers &amp; Runtime</h3>
              </div>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                {data.aiProviders.map((p) => (
                  <li key={p.id} className="px-4 py-3 flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <ProviderLogo providerId={p.id} size={16} bare />
                      {p.name}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500">
                      {p.configured ? 'Server key set' : 'Not configured'}
                    </span>
                  </li>
                ))}
                <li className="px-4 py-3 flex items-center justify-between">
                  <span className="text-zinc-500">Node.js runtime</span>
                  <span className="font-mono text-[11px]">{data.runtime.nodeVersion} · {data.runtime.platform}</span>
                </li>
                <li className="px-4 py-3 flex items-center justify-between">
                  <span className="text-zinc-500">Memory RSS / Store</span>
                  <span className="font-mono text-[11px] tabular-nums">
                    {formatBytes(data.runtime.rssBytes)} · {formatBytes(data.runtime.storeBytes)}
                  </span>
                </li>
              </ul>
            </section>
          </div>

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <Activity className="w-4 h-4 text-zinc-500 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">AI Router &amp; Free Auto Diagnostics</h3>
                  <p className="text-[11px] text-zinc-500">
                    Zero-cost metadata check against Groq models API. Never spends tokens, credits, or exposes secrets.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={probing}
                onClick={() => void runLiveProbe()}
                className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-auto disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
                {probing ? 'Probing...' : 'Run Live Diagnostics'}
              </button>
            </div>

            <div className="p-4 space-y-4">
              {probeError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                  {probeError}
                </div>
              )}

              {probe && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0d0d10] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-xs font-medium">
                      <ProviderLogo providerId="groq" size={16} bare />
                      <span>Groq Connectivity Probe</span>
                      {probe.groq.configured && probe.groq.reachable && probe.groq.authenticated ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 text-[11px]">
                          <XCircle className="w-3.5 h-3.5" />{' '}
                          {!probe.groq.configured
                            ? 'Key missing'
                            : !probe.groq.reachable
                            ? 'Unreachable'
                            : 'Auth error'}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-zinc-500 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> Zero credits · Secrets redacted
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-2.5">
                      <span className="text-[10px] text-zinc-500 block">Latency</span>
                      <span className="font-mono font-medium">
                        {probe.groq.latencyMs !== null ? `${probe.groq.latencyMs} ms` : '—'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-2.5">
                      <span className="text-[10px] text-zinc-500 block">Pool Available</span>
                      <span className="font-mono font-medium">
                        {probe.groq.availablePoolModels.length} /{' '}
                        {probe.groq.availablePoolModels.length + probe.groq.unavailablePoolModels.length}
                      </span>
                    </div>
                    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-2.5">
                      <span className="text-[10px] text-zinc-500 block">Rate Limit Left</span>
                      <span className="font-mono font-medium">
                        {probe.groq.rateLimitRemaining !== null
                          ? probe.groq.rateLimitRemaining.toLocaleString()
                          : '—'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-2.5">
                      <span className="text-[10px] text-zinc-500 block">Reset Window</span>
                      <span className="font-mono font-medium truncate block">
                        {probe.groq.rateLimitReset || '—'}
                      </span>
                    </div>
                  </div>

                  {probe.groq.error && (
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 font-mono break-words">
                      {probe.groq.errorCategory ? `[${probe.groq.errorCategory}] ` : ''}
                      {probe.groq.error}
                    </p>
                  )}
                </div>
              )}

              {aiDiag && (
                <div className="space-y-3">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Free Auto Pool (Groq · Zero Paid Fallback)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {aiDiag.freePoolModels.map((m) => {
                      const inCooldown = Boolean(m.health.cooldownUntil && m.health.cooldownUntil > Date.now());
                      const probeAvailable = probe
                        ? probe.groq.availablePoolModels.includes(m.id)
                        : null;
                      return (
                        <div
                          key={m.id}
                          className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-[#0d0d10] p-3 flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            <span className="mt-0.5 shrink-0">
                              <ProviderLogo providerId={m.provider} size={15} bare />
                            </span>
                            <div className="min-w-0">
                              <p className="font-medium truncate">{m.label}</p>
                              <p className="text-[10px] font-mono text-zinc-500 truncate">{m.id}</p>
                              <p className="text-[10px] text-zinc-500 mt-1 tabular-nums">
                                Ok {m.health.successCount} · Fail {m.health.failureCount} · 429s {m.health.rateLimitHits}
                                {m.health.avgLatencyMs !== null ? ` · ${m.health.avgLatencyMs}ms` : ''}
                              </p>
                              {inCooldown && m.health.cooldownReason && (
                                <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 truncate">
                                  Cooldown: {m.health.cooldownReason}
                                </p>
                              )}
                              {!inCooldown && m.health.lastError && (
                                <p className="text-[10px] text-zinc-500 mt-0.5 truncate">
                                  Last: {m.health.lastErrorCategory || 'error'} — {m.health.lastError}
                                </p>
                              )}
                            </div>
                          </div>
                          <span className="font-mono text-[10px] shrink-0 text-right">
                            {inCooldown ? (
                              <span className="text-amber-600 dark:text-amber-400">Cooldown</span>
                            ) : probeAvailable === true ? (
                              <span className="text-emerald-600 dark:text-emerald-400">Available</span>
                            ) : probeAvailable === false ? (
                              <span className="text-zinc-500">Unavailable</span>
                            ) : aiDiag.configured.groq ? (
                              <span className="text-zinc-400">Ready</span>
                            ) : (
                              <span className="text-zinc-500">Key req.</span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>

          {onNavigateSection && (
            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">Operational readiness actions</h3>
                <span className="text-[11px] text-zinc-500">Jump straight to remediation controls</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {[
                  { id: 'recommendations' as OwnerSection, title: 'Open Advisor', desc: 'Prioritized checks & account health' },
                  { id: 'security' as OwnerSection, title: 'Review Security', desc: 'Allowlist, encryption & blocked hits' },
                  { id: 'integrations' as OwnerSection, title: 'Inspect Connectors', desc: 'Check failing or expired tokens' },
                  { id: 'settings' as OwnerSection, title: 'Manage Settings', desc: 'Maintenance mode & feature flags' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigateSection(item.id)}
                    className="text-left rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0d0d10] p-3 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors space-y-1"
                  >
                    <span className="text-xs font-medium inline-flex items-center gap-1">
                      {item.title} <ArrowRight className="w-3 h-3" />
                    </span>
                    <p className="text-[11px] text-zinc-500">{item.desc}</p>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
