import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, Search, X } from 'lucide-react';
import type { OwnerAuditLogRow } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { downloadOwnerExport } from '../../services/ownerExport';

function formatDetailsPretty(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function OwnerAuditLogsView() {
  const [logs, setLogs] = useState<OwnerAuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [outcome, setOutcome] = useState<'all' | 'success' | 'denied' | 'error'>('all');
  const [selectedLog, setSelectedLog] = useState<OwnerAuditLogRow | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ q, outcome });
      const res = await apiRequest<{ logs: OwnerAuditLogRow[] }>(`/api/owner/audit-logs?${qs.toString()}`);
      setLogs(res.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [q, outcome]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 160);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">Audit Logs</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Append-only administrative history recording actor, action, affected resource, outcome, and timestamp.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            disabled={exporting}
            onClick={() => {
              setExporting(true);
              const qs = new URLSearchParams({ format: 'csv', q, outcome });
              void downloadOwnerExport(`/api/owner/export/audit-logs?${qs.toString()}`, 'aigobuild-audit-logs.csv')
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
              const qs = new URLSearchParams({ format: 'json', q, outcome });
              void downloadOwnerExport(`/api/owner/export/audit-logs?${qs.toString()}`, 'aigobuild-audit-logs.json')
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

      <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by actor, action, or resource…"
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs"
          />
        </div>
        <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 self-start sm:self-auto">
          {(['all', 'success', 'denied', 'error'] as const).map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setOutcome(o)}
              aria-pressed={outcome === o}
              className={`h-7 px-2.5 rounded-md text-[11px] font-medium capitalize ${
                outcome === o
                  ? 'bg-white dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]'
                  : 'text-zinc-500'
              }`}
            >
              {o}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#111113] px-4 py-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Actor</th>
                <th className="px-4 py-2.5 font-medium">Resource</th>
                <th className="px-4 py-2.5 font-medium">Details</th>
                <th className="px-4 py-2.5 font-medium">Outcome</th>
                <th className="px-4 py-2.5 font-medium text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {loading && logs.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">Loading audit logs…</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">No audit records match your filters.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr
                    key={l.id}
                    onClick={() => setSelectedLog(l)}
                    className="cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
                  >
                    <td className="px-4 py-2.5 font-mono text-[11px] font-medium whitespace-nowrap">{l.action}</td>
                    <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">{l.actorEmail}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                      {l.resourceType} · {l.resourceId}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400 max-w-sm truncate" title={l.details}>
                      {l.details}
                    </td>
                    <td className="px-4 py-2.5 capitalize">{l.outcome}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedLog && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Audit log details">
          <button
            type="button"
            aria-label="Close audit log inspector"
            onClick={() => setSelectedLog(null)}
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 w-full max-w-lg h-full bg-white dark:bg-[#0d0d10] border-l border-zinc-200 dark:border-zinc-800 overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="min-w-0">
                <h3 className="font-mono text-sm font-semibold truncate">{selectedLog.action}</h3>
                <p className="text-[11px] text-zinc-500 mt-0.5 font-mono">{selectedLog.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-zinc-500">Actor email</dt>
                <dd className="font-mono text-[11px] mt-0.5 break-all">{selectedLog.actorEmail}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Outcome</dt>
                <dd className="capitalize font-medium mt-0.5">{selectedLog.outcome}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Resource</dt>
                <dd className="font-mono text-[11px] mt-0.5 break-all">
                  {selectedLog.resourceType} · {selectedLog.resourceId}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Timestamp</dt>
                <dd className="font-mono text-[11px] mt-0.5">{new Date(selectedLog.createdAt).toLocaleString()}</dd>
              </div>
            </dl>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold">Event payload &amp; details</p>
              <pre className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] text-[11px] font-mono whitespace-pre-wrap break-words overflow-x-auto">
                {formatDetailsPretty(selectedLog.details)}
              </pre>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
