import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Mail,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AuthGatePanel } from '../components/AuthGatePanel';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { RichSelect } from '../components/RichSelect';
import teamPhoto from '../assets/images/build_business_mono_1798392392048.jpg';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';
import type {
  CollaborationEvent,
  ProjectAccessRule,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceSummary,
} from '../types';

interface WorkspaceDetailResponse {
  workspace: WorkspaceSummary;
  members: WorkspaceMember[];
  invitations: WorkspaceInvitation[];
  projectAccess: ProjectAccessRule[];
  activity: CollaborationEvent[];
}

export function TeamPage() {
  const {
    user,
    projects,
    workspaces,
    activeWorkspaceId,
    setActiveWorkspaceId,
    pendingInvites,
    refreshWorkspaces,
  } = useApp();

  const [detail, setDetail] = useState<WorkspaceDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newWsName, setNewWsName] = useState('');
  const [newWsDesc, setNewWsDesc] = useState('');
  const [createBusy, setCreateBusy] = useState(false);

  const [renameDraft, setRenameDraft] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'editor' | 'viewer'>('editor');
  const [inviteBusy, setInviteBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!user || !activeWorkspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<WorkspaceDetailResponse>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}`
      );
      setDetail(res);
      setRenameDraft(res.workspace.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load workspace details.');
    } finally {
      setLoading(false);
    }
  }, [user, activeWorkspaceId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const canManage = detail?.workspace.role === 'owner' || detail?.workspace.role === 'admin';

  const handleCreateWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreateBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ workspace: WorkspaceSummary }>('/api/workspaces', {
        method: 'POST',
        body: { name: newWsName.trim(), description: newWsDesc.trim() },
      });
      setNewWsName('');
      setNewWsDesc('');
      await refreshWorkspaces();
      setActiveWorkspaceId(res.workspace.id);
      setNotice(`Created workspace "${res.workspace.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace.');
    } finally {
      setCreateBusy(false);
    }
  };

  const handleRenameWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !renameDraft.trim()) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/workspaces/${encodeURIComponent(activeWorkspaceId)}`, {
        method: 'PATCH',
        body: { name: renameDraft.trim() },
      });
      await refreshWorkspaces();
      await loadDetail();
      setNotice('Workspace name updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rename workspace.');
    }
  };

  const handleAcceptInvite = async (inviteId: string) => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ ok: boolean; workspaceId: string }>(
        `/api/workspaces/invites/${encodeURIComponent(inviteId)}/accept`,
        { method: 'POST' }
      );
      await refreshWorkspaces();
      setActiveWorkspaceId(res.workspaceId);
      setNotice('Invitation accepted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept invitation.');
    }
  };

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !inviteEmail.trim()) return;
    setInviteBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/invites`, {
        method: 'POST',
        body: { email: inviteEmail.trim(), role: inviteRole },
      });
      setInviteEmail('');
      setNotice('Invitation recorded. Share the workspace with that email once they sign in.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send invitation.');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      await apiRequest(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/invites/${encodeURIComponent(inviteId)}`,
        { method: 'DELETE' }
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke invitation.');
    }
  };

  const handleRoleChange = async (memberUid: string, role: 'admin' | 'editor' | 'viewer') => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      await apiRequest(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/members/${encodeURIComponent(memberUid)}`,
        { method: 'PATCH', body: { role } }
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update role.');
    }
  };

  const handleRemoveMember = async (memberUid: string) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      await apiRequest(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/members/${encodeURIComponent(memberUid)}`,
        { method: 'DELETE' }
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove member.');
    }
  };

  const handleProjectAccess = async (projectId: string, projectName: string, minRole: WorkspaceRole) => {
    if (!activeWorkspaceId) return;
    setError(null);
    try {
      await apiRequest(`/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/project-access`, {
        method: 'PUT',
        body: { projectId, projectName, minRole },
      });
      await loadDetail();
      setNotice(`Updated access for "${projectName}" to ${minRole}+.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update project access.');
    }
  };

  const accessByProject = new Map<string, WorkspaceRole>();
  for (const r of detail?.projectAccess ?? []) {
    accessByProject.set(r.projectId, r.minRole);
  }

  return (
    <AppShell
      title="Workspace & Team"
      subtitle="Create workspaces, invite collaborators, manage server-enforced roles (Owner, Admin, Editor, Viewer), and control project access."
      actions={
        user && (
          <button
            type="button"
            onClick={() => {
              void refreshWorkspaces();
              void loadDetail();
            }}
            disabled={loading}
            className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )
      }
    >
      <div className="mb-6">
        <PageMediaBanner
          compact
          eyebrow="Collaboration"
          title="Shared workspaces & role access"
          description="Invite teammates with server-enforced Owner, Admin, Editor, or Viewer permissions and govern project visibility across your organization."
          imageSrc={teamPhoto}
          imageAlt="Monochrome architectural workspace representing team collaboration"
          logos={['slack', 'discord', 'linear', 'notion', 'github']}
        />
      </div>
      {!user ? (
        <AuthGatePanel
          title="Sign in to collaborate in workspaces"
          description="Workspace membership, invitations, and role-based access rules are validated cryptographically on the server."
        />
      ) : (
        <div className="space-y-6">
          {/* Pending invites for current user */}
          {pendingInvites.length > 0 && (
            <section className="border border-[#09090b] dark:border-[#fafafa] bg-zinc-50 dark:bg-zinc-900 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4" />
                <h2 className="text-sm font-semibold">Pending invitations for {user.email}</h2>
              </div>
              <ul className="space-y-2">
                {pendingInvites.map((inv) => (
                  <li
                    key={inv.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113]"
                  >
                    <div className="text-xs">
                      <p className="font-medium">
                        Invited by {inv.invitedByEmail || 'workspace admin'}
                      </p>
                      <p className="text-zinc-500 font-mono">Role: {inv.role}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleAcceptInvite(inv.id)}
                      className="h-8 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {error && (
            <div className="p-3.5 rounded-xl border border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-900 text-xs">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs">
              {notice}
            </div>
          )}

          {/* Workspaces list + Create workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-5">
            <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-zinc-500" />
                <h2 className="text-sm font-semibold">Your workspaces ({workspaces.length})</h2>
              </div>
              <div className="space-y-2">
                {workspaces.map((ws) => (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => setActiveWorkspaceId(ws.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                      ws.id === activeWorkspaceId
                        ? 'border-[#09090b] dark:border-[#fafafa] bg-zinc-50 dark:bg-zinc-900'
                        : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{ws.name}</p>
                      <p className="text-[11px] text-zinc-500 font-mono">
                        {ws.memberCount ?? 1} member{(ws.memberCount ?? 1) === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-md border border-zinc-300 dark:border-zinc-700 capitalize shrink-0">
                      {ws.role}
                    </span>
                  </button>
                ))}
              </div>

              {detail && canManage && (
                <form
                  onSubmit={(e) => void handleRenameWorkspace(e)}
                  className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex gap-2"
                >
                  <input
                    type="text"
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    placeholder="Workspace name"
                    className="flex-1 h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  >
                    Rename
                  </button>
                </form>
              )}
            </section>

            <form
              onSubmit={(e) => void handleCreateWorkspace(e)}
              className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-zinc-500" />
                <h2 className="text-sm font-semibold">Create workspace</h2>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium block">Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={newWsName}
                  onChange={(e) => setNewWsName(e.target.value)}
                  placeholder="e.g. Acme Product Studio"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium block">Description (optional)</label>
                <input
                  type="text"
                  value={newWsDesc}
                  onChange={(e) => setNewWsDesc(e.target.value)}
                  placeholder="Shared apps, connectors, and deployments"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={createBusy || !newWsName.trim()}
                className="h-10 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-40"
              >
                {createBusy ? 'Creating…' : 'Create workspace'}
              </button>
            </form>
          </div>

          {/* Members & Invitations */}
          {detail && (
            <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-5">
              <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Members ({detail.members.length})</h2>
                  <span className="text-[11px] font-mono text-zinc-500 capitalize">
                    Your role: {detail.workspace.role}
                  </span>
                </div>
                <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {detail.members.map((m) => (
                    <li key={m.uid} className="px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">
                          {m.displayName || m.email}
                          {m.uid === user.uid ? ' (you)' : ''}
                        </p>
                        <p className="text-[11px] text-zinc-500 font-mono truncate">{m.email}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {m.role === 'owner' || !canManage ? (
                          <span className="text-[11px] font-mono px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 capitalize">
                            {m.role}
                          </span>
                        ) : (
                          <RichSelect
                            ariaLabel={`Role for ${m.email}`}
                            value={m.role}
                            onChange={(val) =>
                              void handleRoleChange(m.uid, val as 'admin' | 'editor' | 'viewer')
                            }
                            size="xs"
                            align="right"
                            triggerClassName="font-mono min-w-[96px]"
                            options={[
                              { value: 'admin', label: 'admin', description: 'Manage connectors & team' },
                              { value: 'editor', label: 'editor', description: 'Build & deploy apps' },
                              { value: 'viewer', label: 'viewer', description: 'Read-only access' },
                            ]}
                          />
                        )}
                        {m.role !== 'owner' && (canManage || m.uid === user.uid) && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveMember(m.uid)}
                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                            aria-label={`Remove ${m.email}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-zinc-500" />
                  <h2 className="text-sm font-semibold">Invite member</h2>
                </div>
                <form onSubmit={(e) => void handleInvite(e)} className="space-y-3">
                  <input
                    type="email"
                    required
                    disabled={!canManage}
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@company.com"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs disabled:opacity-40"
                  />
                  <div className="flex gap-2">
                    <RichSelect
                      ariaLabel="Invitation role"
                      value={inviteRole}
                      disabled={!canManage}
                      onChange={(val) => setInviteRole(val as 'admin' | 'editor' | 'viewer')}
                      size="md"
                      triggerClassName="flex-1 min-w-0 font-mono"
                      menuClassName="min-w-[220px]"
                      options={[
                        { value: 'viewer', label: 'viewer', description: 'Read only' },
                        { value: 'editor', label: 'editor', description: 'Build & deploy' },
                        { value: 'admin', label: 'admin', description: 'Manage connectors & team' },
                      ]}
                    />
                    <button
                      type="submit"
                      disabled={!canManage || inviteBusy || !inviteEmail.trim()}
                      className="h-10 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-40"
                    >
                      {inviteBusy ? 'Saving…' : 'Invite'}
                    </button>
                  </div>
                </form>

                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                    Pending invitations ({detail.invitations.length})
                  </p>
                  {detail.invitations.length === 0 ? (
                    <p className="text-xs text-zinc-500">No pending invitations.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {detail.invitations.map((inv) => (
                        <li
                          key={inv.id}
                          className="flex items-center justify-between gap-2 text-xs py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="font-mono truncate">{inv.email}</p>
                            <p className="text-[10px] text-zinc-500">{inv.role}</p>
                          </div>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => void handleRevokeInvite(inv.id)}
                              className="text-[11px] text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] underline"
                            >
                              Revoke
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* Project Access Controls & Activity */}
          {detail && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-zinc-500" />
                  <h2 className="text-sm font-semibold">Project access rules</h2>
                </div>
                {projects.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500">
                    Create a project first to assign minimum workspace role requirements.
                  </div>
                ) : (
                  <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {projects.map((p) => {
                      const currentRole = accessByProject.get(p.id) ?? 'viewer';
                      return (
                        <li
                          key={p.id}
                          className="px-5 py-3 flex items-center justify-between gap-3"
                        >
                          <span className="text-xs font-medium truncate">{p.name}</span>
                          <RichSelect
                            ariaLabel={`Minimum role for ${p.name}`}
                            disabled={!canManage}
                            value={currentRole}
                            onChange={(val) =>
                              void handleProjectAccess(p.id, p.name, val as WorkspaceRole)
                            }
                            size="xs"
                            align="right"
                            triggerClassName="font-mono min-w-[104px]"
                            options={[
                              { value: 'viewer', label: 'viewer+' },
                              { value: 'editor', label: 'editor+' },
                              { value: 'admin', label: 'admin+' },
                              { value: 'owner', label: 'owner only' },
                            ]}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
                  <h2 className="text-sm font-semibold">Collaboration activity</h2>
                </div>
                {detail.activity.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500">No workspace events yet.</div>
                ) : (
                  <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-80 overflow-y-auto">
                    {detail.activity.map((act) => (
                      <li key={act.id} className="px-5 py-3 text-xs space-y-0.5">
                        <p>
                          <span className="font-medium">{act.actorEmail || 'Member'}</span>{' '}
                          <span className="text-zinc-500">{act.action}</span>{' '}
                          <span className="font-mono">{act.target}</span>
                        </p>
                        <p className="text-[10px] font-mono text-zinc-400">
                          {new Date(act.createdAt).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
