import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import type {
  OwnerCatalogProviderRow,
  OwnerConnectorRow,
  OwnerCustomConnectorRow,
} from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { ProviderLogo } from '../ProviderLogo';

export function OwnerIntegrationsView() {
  const [connectors, setConnectors] = useState<OwnerConnectorRow[]>([]);
  const [customConnectors, setCustomConnectors] = useState<OwnerCustomConnectorRow[]>([]);
  const [catalog, setCatalog] = useState<OwnerCatalogProviderRow[]>([]);
  const [summary, setSummary] = useState({ total: 0, connected: 0, errored: 0, disabledProviders: 0 });
  const [catalogCount, setCatalogCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        connectors: OwnerConnectorRow[];
        customConnectors: OwnerCustomConnectorRow[];
        catalog?: OwnerCatalogProviderRow[];
        catalogCount: number;
        summary: { total: number; connected: number; errored: number; disabledProviders?: number };
      }>('/api/owner/integrations');
      setConnectors(res.connectors);
      setCustomConnectors(res.customConnectors);
      setCatalog(res.catalog ?? []);
      setCatalogCount(res.catalogCount);
      setSummary({
        total: res.summary.total,
        connected: res.summary.connected,
        errored: res.summary.errored,
        disabledProviders: res.summary.disabledProviders ?? 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load integrations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(() => {
    const set = new Set(catalog.map((c) => c.category));
    return ['All', ...Array.from(set)];
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [catalog, category, search]);

  const handleToggleProvider = async (item: OwnerCatalogProviderRow) => {
    setTogglingId(item.id);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/owner/integrations/providers/${item.id}`, {
        method: 'PATCH',
        body: { enabled: !item.enabled },
      });
      setCatalog((prev) =>
        prev.map((c) => (c.id === item.id ? { ...c, enabled: !item.enabled } : c))
      );
      setSummary((prev) => ({
        ...prev,
        disabledProviders: prev.disabledProviders + (item.enabled ? 1 : -1),
      }));
      setNotice(
        `${item.name} is now ${!item.enabled ? 'enabled' : 'disabled'} in the user integration catalog.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update provider availability.');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">Integrations &amp; Connectors</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Control which providers appear in the user catalog and audit connected workspace records. Secret tokens remain encrypted on the server.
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
          { label: 'Disabled by owner', value: summary.disabledProviders },
          { label: 'Connected records', value: summary.connected },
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
      {notice && (
        <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-4 py-3 text-xs">
          {notice}
        </div>
      )}

      {/* Owner Provider Control Plane */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
        <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">Provider Catalog Controls ({filteredCatalog.length})</h3>
            <p className="text-[11px] text-zinc-500">
              Disable a provider to hide it from the customer integration directory immediately.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter providers…"
                className="h-8 pl-8 pr-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs w-44"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter provider category"
              className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-4 py-2.5 font-medium">Provider</th>
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 font-medium">Auth</th>
                <th className="px-4 py-2.5 font-medium text-right">Active</th>
                <th className="px-4 py-2.5 font-medium text-right">Docs</th>
                <th className="px-4 py-2.5 font-medium text-right">Catalog</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {filteredCatalog.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                    {loading ? 'Loading catalog…' : 'No matching providers.'}
                  </td>
                </tr>
              ) : (
                filteredCatalog.map((item) => {
                  const safeDocs = /^https:\/\//i.test(item.docsUrl) ? item.docsUrl : null;
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <ProviderLogo providerId={item.id} size={28} />
                          <div className="min-w-0">
                            <p className="font-medium truncate">{item.name}</p>
                            <p className="text-[11px] font-mono text-zinc-500">{item.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-zinc-500 whitespace-nowrap">{item.category}</td>
                      <td className="px-4 py-3 text-zinc-500 whitespace-nowrap">{item.authMethod}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {item.connectedCount}
                        {item.errorCount > 0 ? ` (${item.errorCount} err)` : ''}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {safeDocs ? (
                          <a
                            href={safeDocs}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                          >
                            Docs
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={togglingId === item.id}
                          onClick={() => void handleToggleProvider(item)}
                          className={`h-7 px-3 rounded-md border text-[11px] font-medium transition-colors disabled:opacity-50 ${
                            item.enabled
                              ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-[#09090b] dark:border-[#fafafa]'
                              : 'border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                          }`}
                        >
                          {item.enabled ? 'Enabled' : 'Disabled'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Connected Workspace Records */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <h3 className="text-sm font-semibold">Connected workspace records ({connectors.length})</h3>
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
                        <ProviderLogo providerId={c.provider} size={28} />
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

      {customConnectors.length > 0 && (
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
            <h3 className="text-sm font-semibold">Custom REST &amp; MCP connectors ({customConnectors.length})</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Connector</th>
                  <th className="px-4 py-2.5 font-medium">Workspace</th>
                  <th className="px-4 py-2.5 font-medium">Type</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {customConnectors.map((cc) => (
                  <tr key={cc.id}>
                    <td className="px-4 py-3 font-medium">{cc.name}</td>
                    <td className="px-4 py-3 text-zinc-500">{cc.workspaceName}</td>
                    <td className="px-4 py-3 uppercase font-mono text-[11px]">{cc.kind}</td>
                    <td className="px-4 py-3 capitalize">{cc.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
