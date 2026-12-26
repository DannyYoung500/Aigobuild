import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { OwnerConnectorRow, OwnerCustomConnectorRow } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { ProviderLogo } from '../ProviderLogo';

export function OwnerIntegrationsView() {
  const [connectors, setConnectors] = useState<OwnerConnectorRow[]>([]);
  const [customConnectors, setCustomConnectors] = useState<OwnerCustomConnectorRow[]>([]);
  const [summary, setSummary] = useState({ total: 0, connected: 0, errored: 0 });
  const [catalogCount, setCatalogCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        connectors: OwnerConnectorRow[];
        customConnectors: OwnerCustomConnectorRow[];
        catalogCount: number;
        summary: { total: number; connected: number; errored: number };
      }>('/api/owner/integrations');
      setConnectors(res.connectors);
      setCustomConnectors(res.customConnectors);
      setCatalogCount(res.catalogCount);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load integrations.');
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
          <h2 className="font-display text-xl font-semibold tracking-tight">Connected Integrations</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Metadata-only audit across workspace integrations. Secret tokens and API keys are encrypted at rest and never exposed here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Catalog providers', value: catalogCount },
          { label: 'Configured records', value: summary.total },
          { label: 'Connected', value: summary.connected },
          { label: 'Errors / Expired', value: summary.errored },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4">
            <p className="text-xs text-zinc-500">{s.label}</p>
            <p className="font-display text-2xl font-semibold tabular-nums mt-1">{s.value}</p>
          </div>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#111113] px-4 py-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <h3 className="text-sm font-semibold">Provider connections ({connectors.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-4 py-2.5 font-medium">Provider</th>
                <th className="px-4 py-2.5 font-medium">Workspace</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Credential hint</th>
                <th className="px-4 py-2.5 font-medium">Last verified</th>
                <th className="px-4 py-2.5 font-medium">Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {loading && connectors.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">Loading connections…</td></tr>
              ) : connectors.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">No workspace providers connected yet.</td></tr>
              ) : (
                connectors.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <ProviderLogo providerId={c.provider} size={30} />
                        <div className="min-w-0">
                          <p className="font-medium truncate">{c.label}</p>
                          <p className="text-[11px] font-mono text-zinc-500">{c.provider}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-zinc-500">{c.workspaceName}</td>
                    <td className="px-4 py-3 capitalize font-medium">{c.status}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">{c.hint || '—'}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                      {c.lastVerifiedAt ? new Date(c.lastVerifiedAt).toLocaleString() : 'Never'}
                    </td>
                    <td className="px-4 py-3 text-zinc-500 max-w-xs truncate">{c.lastError || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <h3 className="text-sm font-semibold">Custom REST &amp; MCP connectors ({customConnectors.length})</h3>
        </div>
        {customConnectors.length === 0 ? (
          <p className="px-4 py-8 text-xs text-zinc-500 text-center">No custom connectors registered yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Connector</th>
                  <th className="px-4 py-2.5 font-medium">Type</th>
                  <th className="px-4 py-2.5 font-medium">Workspace</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Tools</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {customConnectors.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{c.name}</p>
                      <p className="text-[11px] font-mono text-zinc-500 truncate max-w-xs">{c.endpoint}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] uppercase">{c.kind}</td>
                    <td className="px-4 py-3 text-zinc-500">{c.workspaceName}</td>
                    <td className="px-4 py-3 capitalize">{c.enabled ? c.status : 'disabled'}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">{c.tools.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
