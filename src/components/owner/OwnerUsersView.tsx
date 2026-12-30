import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, Save, Search, Shield, Trash2, UserCheck, UserX, X } from 'lucide-react';
import type { OwnerUserRiskFlag, OwnerUserRow } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { downloadOwnerExport } from '../../services/ownerExport';
import type { Project } from '../../types';
import { ConfirmActionModal } from './ConfirmActionModal';
import { RichSelect } from '../RichSelect';

interface UserDetailResponse {
  user: OwnerUserRow;
  memberships: Array<{ workspaceId: string; workspaceName: string; role: string; joinedAt: number }>;
  usageHistory: Array<{
    id: string;
    projectName: string;
    kind: string;
    model?: string;
    inputTokens: number;
    outputTokens: number;
    status: string;
    createdAt: number;
  }>;
  deployments: Array<{ id: string; projectName: string; provider: string; status: string; createdAt: number }>;
}

function fmtDate(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function OwnerUsersView({ projects }: { projects: Project[] }) {
  const [users, setUsers] = useState<OwnerUserRow[]>([]);
  const [supabaseConnected, setSupabaseConnected] = useState(false);
  const [supabaseError, setSupabaseError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended' | 'owners'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'activity' | 'email' | 'usage'>('recent');
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [detail, setDetail] = useState<UserDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [ctrlLimitInput, setCtrlLimitInput] = useState('');
  const [ctrlRisk, setCtrlRisk] = useState<OwnerUserRiskFlag>('normal');
  const [ctrlNotes, setCtrlNotes] = useState('');
  const [ctrlSaving, setCtrlSaving] = useState(false);
  const [ctrlNotice, setCtrlNotice] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    mode: 'suspend' | 'restore' | 'delete';
    user: OwnerUserRow;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ q: search, status: statusFilter, sort: sortBy });
      const res = await apiRequest<{
        users: OwnerUserRow[];
        supabaseAdminConnected: boolean;
        supabaseError: string | null;
      }>(`/api/owner/users?${qs.toString()}`);
      setUsers(res.users);
      setSupabaseConnected(res.supabaseAdminConnected);
      setSupabaseError(res.supabaseError);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sortBy]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadUsers(), 180);
    return () => window.clearTimeout(t);
  }, [loadUsers]);

  const openDetail = async (uid: string) => {
    setSelectedUid(uid);
    setDetail(null);
    setCtrlNotice(null);
    setDetailLoading(true);
    try {
      const res = await apiRequest<UserDetailResponse>(`/api/owner/users/${encodeURIComponent(uid)}`);
      setDetail(res);
      setCtrlLimitInput(res.user.dailyAiLimit !== null ? String(res.user.dailyAiLimit) : '');
      setCtrlRisk(res.user.riskFlag ?? 'normal');
      setCtrlNotes(res.user.ownerNotes ?? '');
    } catch {
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const saveUserControls = async () => {
    if (!detail) return;
    const trimmed = ctrlLimitInput.trim();
    let dailyAiLimit: number | null = null;
    if (trimmed !== '') {
      const parsed = Number(trimmed);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100000) {
        setCtrlNotice('Daily AI limit must be a whole number between 1 and 100000, or blank for unlimited.');
        return;
      }
      dailyAiLimit = parsed;
    }

    setCtrlSaving(true);
    setCtrlNotice(null);
    try {
      await apiRequest(`/api/owner/users/${encodeURIComponent(detail.user.uid)}/controls`, {
        method: 'PATCH',
        body: { dailyAiLimit, riskFlag: ctrlRisk, ownerNotes: ctrlNotes },
      });
      setCtrlNotice('Saved controls and recorded in audit log.');
      await loadUsers();
      await openDetail(detail.user.uid);
    } catch (err) {
      setCtrlNotice(err instanceof Error ? err.message : 'Unable to save controls.');
    } finally {
      setCtrlSaving(false);
    }
  };

  const handleConfirm = async ({ reason, matchText }: { reason: string; matchText: string }) => {
    if (!confirmState) return;
    setActionBusy(true);
    setActionError(null);
    setFeedback(null);
    try {
      const uid = confirmState.user.uid;
      if (confirmState.mode === 'suspend') {
        await apiRequest(`/api/owner/users/${encodeURIComponent(uid)}/suspend`, {
          method: 'POST',
          body: { reason, confirm: true },
        });
        setFeedback(`Suspended account ${confirmState.user.email}.`);
      } else if (confirmState.mode === 'restore') {
        await apiRequest(`/api/owner/users/${encodeURIComponent(uid)}/restore`, {
          method: 'POST',
        });
        setFeedback(`Restored account ${confirmState.user.email}.`);
      } else {
        const res = await apiRequest<{ note?: string }>(`/api/owner/users/${encodeURIComponent(uid)}`, {
          method: 'DELETE',
          body: { confirmEmail: matchText, reason, confirm: true },
        });
        setFeedback(res.note || `Deleted and revoked access for ${confirmState.user.email}.`);
      }
      setConfirmState(null);
      await loadUsers();
      if (selectedUid === uid) void openDetail(uid);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const projectCountByOwner = (uid: string) => projects.filter((p) => p.ownerId === uid).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">User Management</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Server-side directory of verified accounts, workspace memberships, project counts, and access controls.
            {!supabaseConnected ? ' Optional Supabase Auth Admin sync is not connected.' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            disabled={exporting}
            onClick={() => {
              setExporting(true);
              const qs = new URLSearchParams({ format: 'csv', status: statusFilter });
              void downloadOwnerExport(`/api/owner/export/users?${qs.toString()}`, 'aigobuild-users.csv')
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
              const qs = new URLSearchParams({ format: 'json', status: statusFilter });
              void downloadOwnerExport(`/api/owner/export/users?${qs.toString()}`, 'aigobuild-users.json')
                .catch((err) => setError(err instanceof Error ? err.message : 'Export failed.'))
                .finally(() => setExporting(false));
            }}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            JSON
          </button>
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {supabaseError && (
        <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#111113] px-4 py-3 text-xs text-zinc-600 dark:text-zinc-300">
          {supabaseError}
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-4 py-3 text-xs flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss notice">
            <X className="w-3.5 h-3.5 text-zinc-500" />
          </button>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-col md:flex-row gap-2.5 md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or UID…"
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            {(['all', 'active', 'suspended', 'owners'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                aria-pressed={statusFilter === st}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium capitalize ${
                  statusFilter === st
                    ? 'bg-white dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]'
                    : 'text-zinc-500'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <RichSelect
            ariaLabel="Sort users"
            value={sortBy}
            onChange={(val) => setSortBy(val as typeof sortBy)}
            size="xs"
            align="right"
            triggerClassName="min-w-[140px]"
            options={[
              { value: 'recent', label: 'Newest first' },
              { value: 'activity', label: 'Recent activity' },
              { value: 'usage', label: 'Highest AI usage' },
              { value: 'email', label: 'Email (A–Z)' },
            ]}
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#111113] px-4 py-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Account</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Health</th>
                <th className="px-4 py-2.5 font-medium text-right">Workspaces</th>
                <th className="px-4 py-2.5 font-medium text-right">Projects</th>
                <th className="px-4 py-2.5 font-medium text-right">AI reqs</th>
                <th className="px-4 py-2.5 font-medium">Last active</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-zinc-500">
                    Loading user directory…
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-zinc-500">
                    No accounts match your filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.uid} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void openDetail(u.uid)}
                        className="text-left group"
                      >
                        <p className="font-medium group-hover:underline text-[#09090b] dark:text-[#fafafa]">
                          {u.displayName}
                          {u.isPlatformOwner && (
                            <span className="ml-1.5 text-[11px] font-normal text-zinc-500 inline-flex items-center gap-1">
                              <Shield className="w-3 h-3" /> Owner
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-zinc-500">{u.email || u.uid}</p>
                      </button>
                    </td>
                    <td className="px-4 py-3 capitalize text-zinc-600 dark:text-zinc-300">
                      <span>{u.status}</span>
                      {!u.emailVerified ? <span className="text-zinc-400"> · unverified</span> : null}
                      {u.riskFlag && u.riskFlag !== 'normal' ? (
                        <span className="block text-[10px] font-mono uppercase text-zinc-500 mt-0.5">
                          flag: {u.riskFlag}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {typeof u.healthScore === 'number' ? (
                        <div title={u.healthReasons?.length ? u.healthReasons.join(' · ') : 'Healthy baseline'}>
                          <span className="font-medium">{u.healthScore}</span>
                          <span className="block text-[10px] uppercase text-zinc-400">
                            {(u.healthBand ?? 'healthy').replace('_', ' ')}
                          </span>
                        </div>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{u.workspaceCount}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{projectCountByOwner(u.uid)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <span>{u.aiRequests}</span>
                      {u.dailyAiLimit !== null && (
                        <span className="block text-[10px] text-zinc-400">
                          {u.dailyAiRequestsUsed}/{u.dailyAiLimit} ({Math.round((u.dailyAiRequestsUsed / u.dailyAiLimit) * 100)}%)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                      {fmtDate(u.lastActivityAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {u.isPlatformOwner ? (
                        <span className="text-[11px] text-zinc-400">Protected</span>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          {u.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setConfirmState({ mode: 'suspend', user: u });
                              }}
                              aria-label={`Suspend ${u.email}`}
                              className="h-7 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1"
                            >
                              <UserX className="w-3 h-3" /> Suspend
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setConfirmState({ mode: 'restore', user: u });
                              }}
                              aria-label={`Restore ${u.email}`}
                              className="h-7 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1"
                            >
                              <UserCheck className="w-3 h-3" /> Restore
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActionError(null);
                              setConfirmState({ mode: 'delete', user: u });
                            }}
                            aria-label={`Delete ${u.email}`}
                            className="h-7 w-7 rounded-md border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Inspector Slide-over */}
      {selectedUid && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="User details">
          <button
            type="button"
            aria-label="Close user inspector"
            onClick={() => setSelectedUid(null)}
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 w-full max-w-lg h-full bg-white dark:bg-[#0d0d10] border-l border-zinc-200 dark:border-zinc-800 overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="min-w-0">
                <h3 className="font-display text-base font-semibold truncate">
                  {detail?.user.displayName ?? 'Loading account…'}
                </h3>
                <p className="text-xs text-zinc-500 truncate mt-0.5">{detail?.user.email ?? selectedUid}</p>
              </div>
              <button type="button" onClick={() => setSelectedUid(null)} aria-label="Close" className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <p className="text-xs text-zinc-500">Loading account history…</p>
            ) : (
              <div className="space-y-6 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-zinc-500">Account status</p>
                    <p className="font-medium capitalize mt-0.5">{detail.user.status}</p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Registered</p>
                    <p className="font-mono tabular-nums mt-0.5">{fmtDate(detail.user.createdAt)}</p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Total AI requests</p>
                    <p className="font-mono tabular-nums mt-0.5">{detail.user.aiRequests}</p>
                  </div>
                  <div>
                    <p className="text-zinc-500">Total tokens</p>
                    <p className="font-mono tabular-nums mt-0.5">{detail.user.totalTokens.toLocaleString()}</p>
                  </div>
                </div>

                {/* Owner Controls: Quota override, risk flag & private notes */}
                <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#111113] p-4 space-y-3">
                  <h4 className="font-semibold">Quota Override &amp; Private Notes</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="owner-user-limit" className="text-[11px] text-zinc-500 block">
                        Daily AI request limit (blank = unlimited)
                      </label>
                      <input
                        id="owner-user-limit"
                        type="number"
                        min={1}
                        max={100000}
                        value={ctrlLimitInput}
                        onChange={(e) => setCtrlLimitInput(e.target.value)}
                        placeholder={`Used ${detail.user.dailyAiRequestsUsed} in 24h`}
                        className="w-full h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090b] text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="owner-user-risk" className="text-[11px] text-zinc-500 block">
                        Risk / review flag
                      </label>
                      <RichSelect
                        id="owner-user-risk"
                        ariaLabel="User risk level"
                        value={ctrlRisk}
                        onChange={(val) => setCtrlRisk(val as OwnerUserRiskFlag)}
                        size="xs"
                        triggerClassName="w-full bg-white dark:bg-[#09090b]"
                        options={[
                          { value: 'normal', label: 'Normal', statusDot: 'muted' },
                          { value: 'trusted', label: 'Trusted', statusDot: 'online' },
                          { value: 'watch', label: 'Watch', statusDot: 'muted' },
                          { value: 'restricted', label: 'Restricted', statusDot: 'offline' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="owner-user-notes" className="text-[11px] text-zinc-500 block">
                      Private owner notes (never visible to user)
                    </label>
                    <textarea
                      id="owner-user-notes"
                      rows={3}
                      maxLength={1000}
                      value={ctrlNotes}
                      onChange={(e) => setCtrlNotes(e.target.value)}
                      placeholder="Add billing context, support notes, or review reminders…"
                      className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090b] text-xs"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-500">{ctrlNotice ?? ''}</span>
                    <button
                      type="button"
                      disabled={ctrlSaving}
                      onClick={() => void saveUserControls()}
                      className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
                    >
                      <Save className="w-3 h-3" />
                      {ctrlSaving ? 'Saving…' : 'Save controls'}
                    </button>
                  </div>
                </section>

                <div>
                  <h4 className="font-semibold mb-2">Workspace memberships ({detail.memberships.length})</h4>
                  {detail.memberships.length === 0 ? (
                    <p className="text-zinc-500">No workspace memberships.</p>
                  ) : (
                    <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
                      {detail.memberships.map((m) => (
                        <li key={m.workspaceId} className="py-2 flex items-center justify-between">
                          <span>{m.workspaceName}</span>
                          <span className="font-mono text-[11px] text-zinc-500 capitalize">{m.role}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h4 className="font-semibold mb-2">Recent AI usage ({detail.usageHistory.length})</h4>
                  {detail.usageHistory.length === 0 ? (
                    <p className="text-zinc-500">No recorded AI usage for this account.</p>
                  ) : (
                    <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
                      {detail.usageHistory.slice(0, 12).map((u) => (
                        <li key={u.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-medium">{u.projectName}</p>
                            <p className="text-[11px] text-zinc-500 font-mono">
                              {u.model || 'unknown'} · {(u.inputTokens + u.outputTokens).toLocaleString()} tok
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-zinc-500 shrink-0">{u.status}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(confirmState)}
        title={
          confirmState?.mode === 'delete'
            ? 'Delete user & revoke access'
            : confirmState?.mode === 'suspend'
            ? 'Suspend user account'
            : 'Restore user account'
        }
        description={
          confirmState?.mode === 'delete'
            ? `This permanently revokes server access and workspace memberships for ${confirmState.user.email} and writes an audit log entry. Primary owner accounts remain protected.`
            : confirmState?.mode === 'suspend'
            ? `Suspending ${confirmState?.user.email} blocks authenticated API access until restored by a platform owner.`
            : `Restoring ${confirmState?.user.email} immediately re-enables account access.`
        }
        confirmLabel={
          confirmState?.mode === 'delete'
            ? 'Delete account'
            : confirmState?.mode === 'suspend'
            ? 'Suspend account'
            : 'Restore account'
        }
        destructive={confirmState?.mode !== 'restore'}
        requireReason={confirmState?.mode !== 'restore'}
        requireMatchText={confirmState?.mode === 'delete' ? confirmState.user.email : undefined}
        requireMatchLabel={confirmState?.mode === 'delete' ? `Type ${confirmState.user.email} to confirm` : undefined}
        busy={actionBusy}
        error={actionError}
        onCancel={() => setConfirmState(null)}
        onConfirm={(payload) => void handleConfirm(payload)}
      />
    </div>
  );
}
