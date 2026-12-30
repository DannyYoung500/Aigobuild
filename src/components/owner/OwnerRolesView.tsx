import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Lock, Plus, RefreshCw, Shield, Trash2 } from 'lucide-react';
import type { OwnerRolesResponse, PlatformStaffRoleId } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { ConfirmActionModal } from './ConfirmActionModal';
import { RichSelect } from '../RichSelect';

const ROLE_META: Record<PlatformStaffRoleId, { label: string; desc: string }> = {
  owner: { label: 'Owner', desc: 'Immutable full platform control' },
  admin: { label: 'Admin', desc: 'Delegated operations & settings' },
  support: { label: 'Support', desc: 'Customer lookup & cases' },
  finance: { label: 'Finance', desc: 'Billing, plans & credit adjustments' },
  analyst: { label: 'Analyst', desc: 'Read-only metrics & audits' },
};

const EDITABLE_ROLES: Array<Exclude<PlatformStaffRoleId, 'owner'>> = [
  'admin',
  'support',
  'finance',
  'analyst',
];

function prettyPermission(key: string): string {
  return key.replace(/\./g, ' · ').replace(/_/g, ' ');
}

export function OwnerRolesView() {
  const [data, setData] = useState<OwnerRolesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<Exclude<PlatformStaffRoleId, 'owner'>>('support');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const [revokeTarget, setRevokeTarget] = useState<{ id: string; email: string } | null>(null);
  const [savingPermKey, setSavingPermKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<OwnerRolesResponse>('/api/owner/roles');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load roles and permissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/owner/roles/assignments', {
        method: 'POST',
        body: {
          email: email.trim(),
          displayName: displayName.trim() || undefined,
          role,
          note: note.trim() || undefined,
        },
      });
      setEmail('');
      setDisplayName('');
      setNote('');
      setNotice('Staff role saved and recorded in the audit log.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign staff role.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePermission = async (
    targetRole: Exclude<PlatformStaffRoleId, 'owner'>,
    permKey: string
  ) => {
    if (!data) return;
    const current = data.permissions[targetRole] ?? [];
    const next = current.includes(permKey)
      ? current.filter((p) => p !== permKey)
      : [...current, permKey];
    setSavingPermKey(`${targetRole}:${permKey}`);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/owner/roles/permissions/${targetRole}`, {
        method: 'PATCH',
        body: { permissions: next },
      });
      setData({
        ...data,
        permissions: { ...data.permissions, [targetRole]: next },
      });
      setNotice(`Updated ${ROLE_META[targetRole].label} permissions.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update permission.');
    } finally {
      setSavingPermKey(null);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/owner/roles/assignments/${revokeTarget.id}`, {
        method: 'DELETE',
      });
      setNotice(`Revoked staff access for ${revokeTarget.email}.`);
      setRevokeTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke access.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">Roles &amp; Permissions</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Server-enforced platform staff roles and least-privilege capability matrix. Primary owner accounts stay immutable.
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
      {notice && (
        <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-4 py-3 text-xs">
          {notice}
        </div>
      )}

      {data && (
        <>
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-zinc-400" />
              <h3 className="text-sm font-semibold">Protected Platform Owners</h3>
            </div>
            <p className="text-xs text-zinc-500">
              Verified emails on the server allowlist hold full immutable owner access and cannot be downgraded or revoked here.
            </p>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {data.ownerAllowlist.map((ownerEmail) => (
                <div key={ownerEmail} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <span className="font-mono truncate">{ownerEmail}</span>
                  <span className="px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-[10px] font-medium shrink-0">
                    Owner · Locked
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold">Assign Delegated Staff Role</h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Assign least-privilege staff roles. Note: delegated staff route access activates after Supabase Auth migration approval.
              </p>
            </div>
            <form onSubmit={(e) => void handleAssign(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@company.com"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
              />
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display name"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
              />
              <RichSelect
                ariaLabel="Staff role"
                value={role}
                onChange={(val) => setRole(val as Exclude<PlatformStaffRoleId, 'owner'>)}
                size="sm"
                triggerClassName="min-w-[140px] bg-zinc-50 dark:bg-[#09090b]"
                menuClassName="min-w-[230px]"
                options={EDITABLE_ROLES.map((r) => ({
                  value: r,
                  label: ROLE_META[r].label,
                  description: ROLE_META[r].desc,
                }))}
              />
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Reason / scope note"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
              />
              <button
                type="submit"
                disabled={saving || !email.trim()}
                className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                {saving ? 'Saving…' : 'Assign role'}
              </button>
            </form>

            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
              {data.assignments.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">No delegated staff accounts assigned yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Member</th>
                        <th className="py-2 px-3 font-medium">Role</th>
                        <th className="py-2 px-3 font-medium">Note</th>
                        <th className="py-2 px-3 font-medium">Assigned by</th>
                        <th className="py-2 pl-3 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                      {data.assignments.map((a) => (
                        <tr key={a.id}>
                          <td className="py-2.5 pr-3">
                            <p className="font-medium">{a.displayName}</p>
                            <p className="text-[11px] font-mono text-zinc-500">{a.email}</p>
                          </td>
                          <td className="py-2.5 px-3 capitalize font-medium">{ROLE_META[a.role]?.label ?? a.role}</td>
                          <td className="py-2.5 px-3 text-zinc-500 max-w-xs truncate">{a.note || '—'}</td>
                          <td className="py-2.5 px-3 text-zinc-500 font-mono text-[11px]">{a.assignedBy}</td>
                          <td className="py-2.5 pl-3 text-right">
                            <button
                              type="button"
                              onClick={() => setRevokeTarget({ id: a.id, email: a.email })}
                              className="h-7 px-2.5 rounded border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" />
                              Revoke
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
              <Shield className="w-4 h-4 text-zinc-400" />
              <div>
                <h3 className="text-sm font-semibold">Permission Matrix</h3>
                <p className="text-[11px] text-zinc-500">
                  Toggle individual capabilities per role. Every change is audit-logged.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-zinc-50 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Permission</th>
                    <th className="px-3 py-2.5 font-medium text-center">Owner</th>
                    {EDITABLE_ROLES.map((r) => (
                      <th key={r} className="px-3 py-2.5 font-medium text-center">
                        {ROLE_META[r].label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {data.permissionKeys.map((perm) => (
                    <tr key={perm}>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{prettyPermission(perm)}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="inline-flex w-5 h-5 items-center justify-center rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-500">
                          <Check className="w-3 h-3" />
                        </span>
                      </td>
                      {EDITABLE_ROLES.map((r) => {
                        const enabled = (data.permissions[r] ?? []).includes(perm);
                        const busy = savingPermKey === `${r}:${perm}`;
                        return (
                          <td key={r} className="px-3 py-2.5 text-center">
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Toggle ${perm} for ${r}`}
                              aria-pressed={enabled}
                              onClick={() => void handleTogglePermission(r, perm)}
                              className={`inline-flex w-5 h-5 items-center justify-center rounded border transition-colors ${
                                enabled
                                  ? 'bg-[#09090b] dark:bg-[#fafafa] border-[#09090b] dark:border-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                                  : 'border-zinc-300 dark:border-zinc-700 text-transparent hover:border-zinc-500'
                              }`}
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <ConfirmActionModal
        open={Boolean(revokeTarget)}
        title="Revoke staff access"
        description={`Remove delegated staff access for ${revokeTarget?.email ?? ''}? This action is recorded in the audit log.`}
        confirmLabel="Revoke role"
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => void handleRevoke()}
      />
    </div>
  );
}
