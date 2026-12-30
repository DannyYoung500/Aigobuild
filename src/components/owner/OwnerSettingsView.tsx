import { useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import type { OwnerPlatformSettings, OwnerSettingsResponse } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { ProviderLogo } from '../ProviderLogo';
import { ConfirmActionModal } from './ConfirmActionModal';
import { RichSelect } from '../RichSelect';

const FEATURE_LABELS: Array<{
  key: keyof OwnerPlatformSettings['features'];
  label: string;
  desc: string;
}> = [
  { key: 'aiBuild', label: 'AI Build Mode', desc: 'Allow users to generate and overwrite application files.' },
  { key: 'mcpTools', label: 'MCP Tool Execution', desc: 'Allow live JSON-RPC calls to enabled MCP servers from the composer.' },
  { key: 'githubSync', label: 'GitHub Sync', desc: 'Allow repository diff previews and commits from Deployments.' },
  { key: 'vercelDeploy', label: 'Vercel Deployments', desc: 'Allow one-click Vercel production deployments.' },
  { key: 'customConnectors', label: 'Custom Connectors', desc: 'Allow workspace admins to register custom REST/MCP integrations.' },
  { key: 'templateGallery', label: 'Template Gallery', desc: 'Expose public starter templates and live sandboxed previews.' },
];

export function OwnerSettingsView({ onSettingsUpdated }: { onSettingsUpdated: () => void }) {
  const [data, setData] = useState<OwnerSettingsResponse | null>(null);
  const [draft, setDraft] = useState<OwnerPlatformSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [confirmMaintenance, setConfirmMaintenance] = useState(false);
  const [confirmAnnouncement, setConfirmAnnouncement] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<OwnerSettingsResponse>('/api/owner/settings');
      setData(res);
      setDraft(res.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const persist = async (patch: Partial<OwnerPlatformSettings>) => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await apiRequest<{ ok: boolean; settings: OwnerPlatformSettings }>('/api/owner/settings', {
        method: 'PATCH',
        body: patch,
      });
      setDraft(res.settings);
      setData((prev) => (prev ? { ...prev, settings: res.settings } : prev));
      setSuccess('Platform settings saved and recorded in the audit log.');
      onSettingsUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save platform settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !draft) {
    return <p className="text-xs text-zinc-500 py-8">Loading platform settings…</p>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">Owner Settings</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Review immutable owner accounts, toggle maintenance mode, manage feature availability, and inspect configuration.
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
      {success && (
        <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] px-4 py-3 text-xs">
          {success}
        </div>
      )}

      {data && draft && (
        <>
          {/* Authorized Owner Accounts */}
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold">Authorized Platform Owners</h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Both accounts hold full owner privileges and are locked in server code, Firestore rules, and the PostgreSQL RLS migration.
              </p>
            </div>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
              {data.ownerAllowlist.map((email) => (
                <li key={email} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono">{email}</span>
                  <span className="text-[11px] text-zinc-500">Full owner · protected</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Maintenance Mode */}
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold">Maintenance Mode</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Signals maintenance state across the platform status API. Enabling or disabling requires confirmation and is audit-logged.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.maintenanceMode}
                disabled={saving}
                onClick={() => setConfirmMaintenance(true)}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  draft.maintenanceMode ? 'bg-[#09090b] dark:bg-[#fafafa]' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full transition-transform ${
                    draft.maintenanceMode
                      ? 'translate-x-5 bg-[#fafafa] dark:bg-[#09090b]'
                      : 'translate-x-0 bg-white dark:bg-zinc-300'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="owner-maint-msg" className="text-xs font-medium block">
                Maintenance message
              </label>
              <textarea
                id="owner-maint-msg"
                rows={2}
                value={draft.maintenanceMessage}
                onChange={(e) => setDraft({ ...draft, maintenanceMessage: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800/70">
              <div>
                <p className="text-xs font-medium">Allow new user registrations</p>
                <p className="text-[11px] text-zinc-500">Exposed on public platform status configuration.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.allowNewSignups}
                onClick={() => setDraft({ ...draft, allowNewSignups: !draft.allowNewSignups })}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  draft.allowNewSignups ? 'bg-[#09090b] dark:bg-[#fafafa]' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full transition-transform ${
                    draft.allowNewSignups
                      ? 'translate-x-5 bg-[#fafafa] dark:bg-[#09090b]'
                      : 'translate-x-0 bg-white dark:bg-zinc-300'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* Global Status / Incident Announcement Banner */}
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold">Global Status Banner</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Broadcast a monochrome incident, maintenance, or release notice to all studio users or owners only.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Enable global status banner"
                aria-checked={draft.announcement.enabled}
                onClick={() =>
                  setDraft({
                    ...draft,
                    announcement: { ...draft.announcement, enabled: !draft.announcement.enabled },
                  })
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  draft.announcement.enabled ? 'bg-[#09090b] dark:bg-[#fafafa]' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full transition-transform ${
                    draft.announcement.enabled
                      ? 'translate-x-5 bg-[#fafafa] dark:bg-[#09090b]'
                      : 'translate-x-0 bg-white dark:bg-zinc-300'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="owner-ann-severity" className="text-xs font-medium block">
                  Severity
                </label>
                <RichSelect
                  id="owner-ann-severity"
                  ariaLabel="Announcement severity"
                  value={draft.announcement.severity}
                  onChange={(val) =>
                    setDraft({
                      ...draft,
                      announcement: {
                        ...draft.announcement,
                        severity: val as 'info' | 'warning' | 'critical',
                      },
                    })
                  }
                  size="sm"
                  triggerClassName="w-full"
                  menuClassName="min-w-full"
                  options={[
                    { value: 'info', label: 'Info', description: 'General update notice', statusDot: 'online' },
                    { value: 'warning', label: 'Warning / Degraded', description: 'Partial service impact', statusDot: 'muted' },
                    { value: 'critical', label: 'Critical / Incident', description: 'Major outage or alert', statusDot: 'offline' },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="owner-ann-target" className="text-xs font-medium block">
                  Audience
                </label>
                <RichSelect
                  id="owner-ann-target"
                  ariaLabel="Announcement audience"
                  value={draft.announcement.target}
                  onChange={(val) =>
                    setDraft({
                      ...draft,
                      announcement: {
                        ...draft.announcement,
                        target: val as 'all' | 'owners_only',
                      },
                    })
                  }
                  size="sm"
                  triggerClassName="w-full"
                  menuClassName="min-w-full"
                  options={[
                    { value: 'all', label: 'All users', description: 'Shown on Home & studio bar' },
                    { value: 'owners_only', label: 'Owners only', description: 'Internal Owner Console notice' },
                  ]}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="owner-ann-msg" className="text-xs font-medium block">
                Banner message
              </label>
              <textarea
                id="owner-ann-msg"
                rows={2}
                maxLength={320}
                placeholder="e.g., AI provider latency is currently elevated. We are monitoring closely."
                value={draft.announcement.message}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    announcement: { ...draft.announcement, message: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs"
              />
            </div>

            {draft.announcement.enabled && draft.announcement.message.trim() && (
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#151518] px-3 py-2 text-xs flex items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 shrink-0">
                  {draft.announcement.severity}
                </span>
                <span className="truncate">{draft.announcement.message}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-zinc-500">
                {draft.announcement.updatedBy
                  ? `Updated by ${draft.announcement.updatedBy}`
                  : 'No banner published yet.'}
              </span>
              <div className="flex items-center gap-2">
                {draft.announcement.enabled && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void persist({
                        announcement: {
                          enabled: false,
                          severity: draft.announcement.severity,
                          message: '',
                          target: draft.announcement.target,
                          updatedBy: null,
                          updatedAt: 0,
                        },
                      })
                    }
                    className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  >
                    Clear banner
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    if (draft.announcement.enabled && draft.announcement.target === 'all') {
                      setConfirmAnnouncement(true);
                    } else {
                      void persist({ announcement: draft.announcement });
                    }
                  }}
                  className="h-8 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  Save banner
                </button>
              </div>
            </div>
          </section>

          {/* Feature Availability */}
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4">
            <h3 className="text-sm font-semibold">Feature Availability</h3>
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {FEATURE_LABELS.map((f) => {
                const enabled = draft.features[f.key];
                return (
                  <li key={f.key} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium">{f.label}</p>
                      <p className="text-[11px] text-zinc-500">{f.desc}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          features: { ...draft.features, [f.key]: !enabled },
                        })
                      }
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                        enabled ? 'bg-[#09090b] dark:bg-[#fafafa]' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full transition-transform ${
                          enabled
                            ? 'translate-x-5 bg-[#fafafa] dark:bg-[#09090b]'
                            : 'translate-x-0 bg-white dark:bg-zinc-300'
                        }`}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center justify-between gap-3 pt-2">
              <span className="text-[11px] text-zinc-500">
                {draft.updatedBy
                  ? `Last updated by ${draft.updatedBy} on ${new Date(draft.updatedAt).toLocaleString()}`
                  : 'Using default platform settings.'}
              </span>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void persist({
                    maintenanceMessage: draft.maintenanceMessage,
                    allowNewSignups: draft.allowNewSignups,
                    features: draft.features,
                  })
                }
                className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </section>

          {/* Platform Configuration Summary */}
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Platform Configuration</h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                { k: 'Authentication provider', v: data.configSummary.authProvider, logos: ['firebase'] },
                { k: 'Active primary database', v: data.configSummary.primaryDatabase, logos: ['firebase'] },
                { k: 'Supabase Admin sync', v: data.configSummary.supabaseAdminConfigured ? 'Configured' : 'Not configured', logos: ['supabase'] },
                { k: 'Stripe Billing API', v: data.configSummary.stripeConfigured ? 'Configured' : 'Not configured', logos: ['stripe'] },
                { k: 'Persistent AES-256 key', v: data.configSummary.persistentEncryption ? 'Configured' : 'Ephemeral fallback', logos: [] },
                { k: 'Gemini / OpenAI / Claude keys', v: `${data.configSummary.geminiConfigured ? 'Yes' : 'No'} / ${data.configSummary.openaiConfigured ? 'Yes' : 'No'} / ${data.configSummary.anthropicConfigured ? 'Yes' : 'No'}`, logos: ['gemini', 'openai', 'anthropic'] },
              ].map((item) => (
                <div key={item.k} className="flex justify-between items-center gap-2 py-1.5 border-b border-zinc-100 dark:border-zinc-800/70">
                  <dt className="inline-flex items-center gap-2 text-zinc-500 min-w-0">
                    {item.logos.length > 0 && (
                      <span className="inline-flex items-center gap-1 shrink-0">
                        {item.logos.map((lid) => (
                          <ProviderLogo key={lid} providerId={lid} size={13} bare />
                        ))}
                      </span>
                    )}
                    <span className="truncate">{item.k}</span>
                  </dt>
                  <dd className="font-mono text-[11px] shrink-0">{item.v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <ConfirmActionModal
            open={confirmMaintenance}
            title={draft.maintenanceMode ? 'Disable maintenance mode?' : 'Enable maintenance mode?'}
            description={
              draft.maintenanceMode
                ? 'This restores normal platform status reporting across AigoBuild.'
                : 'This marks AigoBuild as under scheduled maintenance in the platform status API and records a warning security event.'
            }
            confirmLabel={draft.maintenanceMode ? 'Disable maintenance mode' : 'Enable maintenance mode'}
            destructive={!draft.maintenanceMode}
            busy={saving}
            onCancel={() => setConfirmMaintenance(false)}
            onConfirm={() => {
              setConfirmMaintenance(false);
              void persist({ maintenanceMode: !draft.maintenanceMode });
            }}
          />

          <ConfirmActionModal
            open={confirmAnnouncement}
            title="Publish public status banner?"
            description="This banner will immediately appear to all AigoBuild users across the studio header until cleared."
            confirmLabel="Publish banner"
            destructive={draft.announcement.severity === 'critical'}
            busy={saving}
            onCancel={() => setConfirmAnnouncement(false)}
            onConfirm={() => {
              setConfirmAnnouncement(false);
              void persist({ announcement: draft.announcement });
            }}
          />
        </>
      )}
    </div>
  );
}
