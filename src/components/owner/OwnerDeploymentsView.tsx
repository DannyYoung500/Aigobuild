import { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import type { OwnerDeploymentRow } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { ProviderLogo } from '../ProviderLogo';

export function OwnerDeploymentsView() {
  const [deployments, setDeployments] = useState<OwnerDeploymentRow[]>([]);
  const [counts, setCounts] = useState({ total: 0, succeeded: 0, failed: 0, inProgress: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        deployments: OwnerDeploymentRow[];
        counts: { total: number; succeeded: number; failed: number; inProgress: number };
      }>('/api/owner/deployments');
      setDeployments(res.deployments);
      setCounts(res.counts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load deployments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">Deployments</h2>
          <p className="text-xs text-zinc-500 mt-1">
            History across connected Vercel deployments and GitHub repository syncs.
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
          { label: 'Total', value: counts.total },
          { label: 'Succeeded', value: counts.succeeded },
          { label: 'In progress', value: counts.inProgress },
          { label: 'Failed', value: counts.failed },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4">
            <p className="text-xs text-zinc-500">{c.label}</p>
            <p className="font-display text-2xl font-semibold tabular-nums mt-1">{c.value}</p>
          </div>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#111113] px-4 py-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-zinc-50 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Project</th>
                <th className="px-4 py-2.5 font-medium">Workspace</th>
                <th className="px-4 py-2.5 font-medium">Provider</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">URL / Details</th>
                <th className="px-4 py-2.5 font-medium text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {loading && deployments.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">Loading deployments…</td></tr>
              ) : deployments.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">No deployments recorded yet.</td></tr>
              ) : (
                deployments.map((d) => {
                  const safeHref = d.url && /^https:\/\//i.test(d.url) ? d.url : null;
                  return (
                    <tr key={d.id}>
                      <td className="px-4 py-3 font-medium">{d.projectName}</td>
                      <td className="px-4 py-3 text-zinc-500">{d.workspaceName}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-2 capitalize">
                          <ProviderLogo providerId={d.provider} size={15} bare />
                          {d.provider}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">{d.status}</td>
                      <td className="px-4 py-3 max-w-xs truncate">
                        {safeHref ? (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 hover:underline text-[#09090b] dark:text-[#fafafa]"
                          >
                            {safeHref.replace(/^https:\/\//i, '')}
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-zinc-500">{d.errorMessage || '—'}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                        {new Date(d.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
