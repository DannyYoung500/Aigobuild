import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import type { OwnerWorkspaceRow } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';

function fmtDate(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function OwnerWorkspacesView() {
  const [workspaces, setWorkspaces] = useState<OwnerWorkspaceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<OwnerWorkspaceRow | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ workspaces: OwnerWorkspaceRow[] }>('/api/owner/workspaces');
      setWorkspaces(res.workspaces);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspaces.');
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
          <h2 className="font-display text-xl font-semibold tracking-tight">Workspaces</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Inspect every workspace, owner, member role, pending invitation, and recent activity.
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

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#111113] px-4 py-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Workspace</th>
                <th className="px-4 py-2.5 font-medium">Owner</th>
                <th className="px-4 py-2.5 font-medium text-right">Members</th>
                <th className="px-4 py-2.5 font-medium text-right">Invites</th>
                <th className="px-4 py-2.5 font-medium text-right">Connectors</th>
                <th className="px-4 py-2.5 font-medium text-right">Deployments</th>
                <th className="px-4 py-2.5 font-medium text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {loading && workspaces.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-zinc-500">Loading workspaces…</td></tr>
              ) : workspaces.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-zinc-500">No workspaces recorded yet.</td></tr>
              ) : (
                workspaces.map((ws) => (
                  <tr
                    key={ws.id}
                    onClick={() => setSelected(ws)}
                    className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#09090b] dark:text-[#fafafa]">{ws.name}</p>
                      <p className="text-[11px] font-mono text-zinc-500">{ws.id}</p>
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">{ws.ownerEmail}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{ws.members.length}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {ws.invitations.filter((i) => i.status === 'pending').length}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{ws.connectorCount}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{ws.deploymentCount}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                      {fmtDate(ws.updatedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Workspace details">
          <button type="button" aria-label="Close overlay" onClick={() => setSelected(null)} className="fixed inset-0 bg-black/60" />
          <aside className="relative z-10 w-full max-w-lg h-full bg-white dark:bg-[#0d0d10] border-l border-zinc-200 dark:border-zinc-800 overflow-y-auto p-6 space-y-6 text-xs">
            <div className="flex items-start justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold">{selected.name}</h3>
                <p className="font-mono text-[11px] text-zinc-500 mt-0.5">{selected.id}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close" className="p-1.5 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Members ({selected.members.length})</h4>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
                {selected.members.map((m) => (
                  <li key={m.uid} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{m.displayName}</p>
                      <p className="text-[11px] text-zinc-500 truncate">{m.email}</p>
                    </div>
                    <span className="font-mono text-[11px] capitalize text-zinc-500 shrink-0">{m.role}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-2">Invitations ({selected.invitations.length})</h4>
              {selected.invitations.length === 0 ? (
                <p className="text-zinc-500">No invitations sent.</p>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
                  {selected.invitations.map((inv) => (
                    <li key={inv.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="truncate">{inv.email}</span>
                      <span className="font-mono text-[11px] text-zinc-500 shrink-0">
                        {inv.role} · {inv.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h4 className="font-semibold mb-2">Recent activity ({selected.recentActivity.length})</h4>
              {selected.recentActivity.length === 0 ? (
                <p className="text-zinc-500">No recorded workspace activity.</p>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
                  {selected.recentActivity.map((a) => (
                    <li key={a.id} className="py-2 space-y-0.5">
                      <p><span className="font-medium">{a.actorEmail}</span> {a.action} <span className="text-zinc-500">{a.target}</span></p>
                      <p className="font-mono text-[10px] text-zinc-400">{fmtDate(a.createdAt)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
