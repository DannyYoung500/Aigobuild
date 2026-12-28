import { useEffect, useState } from 'react';
import { ArrowRight, Download, RefreshCw } from 'lucide-react';
import type { OwnerHealthResponse, OwnerSection } from '../../ownerTypes';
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<OwnerHealthResponse>('/api/owner/health');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check system health.');
    } finally {
      setLoading(false);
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
