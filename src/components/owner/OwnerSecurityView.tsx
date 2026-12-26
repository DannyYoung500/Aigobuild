import { useEffect, useState } from 'react';
import { Download, RefreshCw, ShieldCheck } from 'lucide-react';
import type { OwnerSecurityEvent } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { downloadOwnerExport } from '../../services/ownerExport';

interface SecurityPayload {
  ownerAllowlist: string[];
  events: OwnerSecurityEvent[];
  summary: {
    totalEvents: number;
    deniedAttempts: number;
    unverifiedAttempts: number;
    suspensions: number;
    deletions: number;
  };
  controls: {
    serverAllowlistEnforced: boolean;
    emailVerificationRequired: boolean;
    firestoreRulesEnforced: boolean;
    persistentEncryption: boolean;
    supabaseMigrationReady: boolean;
  };
}

export function OwnerSecurityView() {
  const [data, setData] = useState<SecurityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<SecurityPayload>('/api/owner/security');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security logs.');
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
          <h2 className="font-display text-xl font-semibold tracking-tight">Security</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Owner allowlist enforcement, failed privileged access attempts, suspensions, and security posture.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            disabled={exporting}
            onClick={() => {
              setExporting(true);
              void downloadOwnerExport('/api/owner/export/security?format=csv', 'aigobuild-security-events.csv')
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
              void downloadOwnerExport('/api/owner/export/security?format=json', 'aigobuild-security-events.json')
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
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              { label: 'Total events', value: data.summary.totalEvents },
              { label: 'Denied attempts', value: data.summary.deniedAttempts },
              { label: 'Unverified attempts', value: data.summary.unverifiedAttempts },
              { label: 'Suspensions', value: data.summary.suspensions },
              { label: 'Deletions', value: data.summary.deletions },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4">
                <p className="text-xs text-zinc-500">{s.label}</p>
                <p className="font-display text-2xl font-semibold tabular-nums mt-1">{s.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-zinc-500" />
                <h3 className="text-sm font-semibold">Protected owner allowlist</h3>
              </div>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                {data.ownerAllowlist.map((email) => (
                  <li key={email} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="font-mono">{email}</span>
                    <span className="text-zinc-500 text-[11px]">Immutable owner</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
              <h3 className="text-sm font-semibold">Enforced safeguards</h3>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                {[
                  { label: 'Server-side owner allowlist', value: data.controls.serverAllowlistEnforced ? 'Active' : 'Off' },
                  { label: 'Verified email claim required', value: data.controls.emailVerificationRequired ? 'Active' : 'Off' },
                  { label: 'Firestore owner read rules', value: data.controls.firestoreRulesEnforced ? 'Deployed' : 'Pending' },
                  { label: 'Persistent credential encryption', value: data.controls.persistentEncryption ? 'Configured' : 'Ephemeral key' },
                  { label: 'PostgreSQL RLS migration SQL', value: data.controls.supabaseMigrationReady ? 'Ready' : 'Missing' },
                ].map((row) => (
                  <li key={row.label} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-zinc-600 dark:text-zinc-400">{row.label}</span>
                    <span className="font-mono text-[11px]">{row.value}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-semibold">Security event stream ({data.events.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Severity</th>
                    <th className="px-4 py-2.5 font-medium">Actor</th>
                    <th className="px-4 py-2.5 font-medium">Event</th>
                    <th className="px-4 py-2.5 font-medium">Route</th>
                    <th className="px-4 py-2.5 font-medium text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {data.events.length === 0 ? (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-500">No security events recorded yet.</td></tr>
                  ) : (
                    data.events.map((e) => (
                      <tr key={e.id}>
                        <td className="px-4 py-2.5 capitalize font-medium">{e.severity}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-500">{e.actorEmail}</td>
                        <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300 max-w-md">{e.message}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-500">{e.route}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                          {new Date(e.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
