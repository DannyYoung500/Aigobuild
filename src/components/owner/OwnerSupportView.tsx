import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, LifeBuoy, Plus, RefreshCw } from 'lucide-react';
import type { OwnerIncidentRow, OwnerSupportCaseRow } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { ProviderLogo } from '../ProviderLogo';

export function OwnerSupportView() {
  const [cases, setCases] = useState<OwnerSupportCaseRow[]>([]);
  const [incidents, setIncidents] = useState<OwnerIncidentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [caseEmail, setCaseEmail] = useState('');
  const [caseSubject, setCaseSubject] = useState('');
  const [casePriority, setCasePriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');
  const [caseNote, setCaseNote] = useState('');

  const [incTitle, setIncTitle] = useState('');
  const [incSeverity, setIncSeverity] = useState<'minor' | 'major' | 'critical'>('minor');
  const [incService, setIncService] = useState('AI Gateway');
  const [incSummary, setIncSummary] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ cases: OwnerSupportCaseRow[]; incidents: OwnerIncidentRow[] }>(
        '/api/owner/support'
      );
      setCases(res.cases);
      setIncidents(res.incidents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load support queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateCase = async (e: FormEvent) => {
    e.preventDefault();
    if (!caseEmail.trim() || !caseSubject.trim()) return;
    setError(null);
    try {
      await apiRequest('/api/owner/support/cases', {
        method: 'POST',
        body: {
          userEmail: caseEmail.trim(),
          subject: caseSubject.trim(),
          priority: casePriority,
          internalNote: caseNote.trim() || undefined,
        },
      });
      setCaseEmail('');
      setCaseSubject('');
      setCaseNote('');
      setNotice('Support case logged and recorded in the audit log.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create support case.');
    }
  };

  const handleUpdateCaseStatus = async (id: string, status: OwnerSupportCaseRow['status']) => {
    setError(null);
    try {
      await apiRequest(`/api/owner/support/cases/${id}`, {
        method: 'PATCH',
        body: { status },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update case.');
    }
  };

  const handleCreateIncident = async (e: FormEvent) => {
    e.preventDefault();
    if (!incTitle.trim() || !incService.trim()) return;
    setError(null);
    try {
      await apiRequest('/api/owner/support/incidents', {
        method: 'POST',
        body: {
          title: incTitle.trim(),
          severity: incSeverity,
          affectedService: incService.trim(),
          summary: incSummary.trim() || undefined,
        },
      });
      setIncTitle('');
      setIncSummary('');
      setNotice('Incident logged and recorded in the audit log.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log incident.');
    }
  };

  const handleUpdateIncident = async (id: string, status: OwnerIncidentRow['status']) => {
    setError(null);
    try {
      await apiRequest(`/api/owner/support/incidents/${id}`, {
        method: 'PATCH',
        body: { status },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update incident.');
    }
  };

  const openCases = cases.filter((c) => c.status !== 'resolved').length;
  const activeIncidents = incidents.filter((i) => i.status !== 'resolved').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">Support &amp; Incidents</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Internal customer case tracking and service incident response log. Every update is audit-recorded.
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
          { label: 'Open cases', value: openCases },
          { label: 'Total cases', value: cases.length },
          { label: 'Active incidents', value: activeIncidents },
          { label: 'Total incidents', value: incidents.length },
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

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Support Cases */}
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-zinc-400" />
            <h3 className="text-sm font-semibold">Support Cases</h3>
          </div>
          <form onSubmit={(e) => void handleCreateCase(e)} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="email"
                required
                value={caseEmail}
                onChange={(e) => setCaseEmail(e.target.value)}
                placeholder="customer@email.com"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
              />
              <select
                value={casePriority}
                onChange={(e) => setCasePriority(e.target.value as OwnerSupportCaseRow['priority'])}
                aria-label="Case priority"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
              >
                <option value="low">Low priority</option>
                <option value="normal">Normal priority</option>
                <option value="high">High priority</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={caseSubject}
              onChange={(e) => setCaseSubject(e.target.value)}
              placeholder="Case subject"
              className="w-full h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
            />
            <input
              type="text"
              value={caseNote}
              onChange={(e) => setCaseNote(e.target.value)}
              placeholder="Internal note (staff only)"
              className="w-full h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
            />
            <button
              type="submit"
              disabled={!caseEmail.trim() || !caseSubject.trim()}
              className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Log case
            </button>
          </form>

          <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2">
            {cases.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No support cases logged.</p>
            ) : (
              cases.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-[#0d0d10] space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{c.subject}</p>
                      <p className="text-[11px] font-mono text-zinc-500 truncate">
                        {c.userEmail} · {c.priority}
                      </p>
                    </div>
                    <select
                      aria-label={`Status for ${c.subject}`}
                      value={c.status}
                      onChange={(e) =>
                        void handleUpdateCaseStatus(c.id, e.target.value as OwnerSupportCaseRow['status'])
                      }
                      className="h-7 px-2 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#111113] text-[11px]"
                    >
                      <option value="open">Open</option>
                      <option value="investigating">Investigating</option>
                      <option value="waiting">Waiting</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  {c.internalNote && <p className="text-[11px] text-zinc-500">{c.internalNote}</p>}
                </div>
              ))
            )}
          </div>
        </section>

        {/* System Incidents */}
        <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-zinc-400" />
            <h3 className="text-sm font-semibold">Service Incidents</h3>
          </div>
          <form onSubmit={(e) => void handleCreateIncident(e)} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={incService}
                onChange={(e) => setIncService(e.target.value)}
                aria-label="Affected service"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
              >
                <option value="AI Gateway">AI Gateway</option>
                <option value="Supabase">Supabase</option>
                <option value="Firebase">Firebase</option>
                <option value="Vercel">Vercel</option>
                <option value="GitHub">GitHub</option>
                <option value="Stripe">Stripe</option>
                <option value="Paystack">Paystack</option>
              </select>
              <select
                value={incSeverity}
                onChange={(e) => setIncSeverity(e.target.value as OwnerIncidentRow['severity'])}
                aria-label="Incident severity"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
              >
                <option value="minor">Minor</option>
                <option value="major">Major</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="Incident headline"
              className="w-full h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
            />
            <input
              type="text"
              value={incSummary}
              onChange={(e) => setIncSummary(e.target.value)}
              placeholder="Impact & mitigation notes"
              className="w-full h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
            />
            <button
              type="submit"
              disabled={!incTitle.trim()}
              className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Declare incident
            </button>
          </form>

          <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2">
            {incidents.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No incidents declared.</p>
            ) : (
              incidents.map((inc) => (
                <div
                  key={inc.id}
                  className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-[#0d0d10] space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ProviderLogo providerId={inc.affectedService} size={18} bare />
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{inc.title}</p>
                        <p className="text-[11px] text-zinc-500">
                          {inc.affectedService} · {inc.severity}
                        </p>
                      </div>
                    </div>
                    <select
                      aria-label={`Status for ${inc.title}`}
                      value={inc.status}
                      onChange={(e) =>
                        void handleUpdateIncident(inc.id, e.target.value as OwnerIncidentRow['status'])
                      }
                      className="h-7 px-2 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#111113] text-[11px]"
                    >
                      <option value="investigating">Investigating</option>
                      <option value="identified">Identified</option>
                      <option value="monitoring">Monitoring</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  {inc.summary && <p className="text-[11px] text-zinc-500">{inc.summary}</p>}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
