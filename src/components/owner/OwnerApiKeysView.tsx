import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Copy, KeyRound, Plus, RefreshCw, Trash2, Webhook } from 'lucide-react';
import type {
  OwnerApiKeyRow,
  OwnerWebhookDeliveryRow,
  OwnerWebhookEndpointRow,
} from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { ConfirmActionModal } from './ConfirmActionModal';

export function OwnerApiKeysView() {
  const [tab, setTab] = useState<'keys' | 'webhooks'>('keys');
  const [keys, setKeys] = useState<OwnerApiKeyRow[]>([]);
  const [allowedScopes, setAllowedScopes] = useState<string[]>([]);
  const [endpoints, setEndpoints] = useState<OwnerWebhookEndpointRow[]>([]);
  const [deliveries, setDeliveries] = useState<OwnerWebhookDeliveryRow[]>([]);
  const [availableEvents, setAvailableEvents] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [keyName, setKeyName] = useState('');
  const [keyScopes, setKeyScopes] = useState<string[]>(['projects:read']);
  const [keyExpiryDays, setKeyExpiryDays] = useState('90');
  const [createdKeyOnce, setCreatedKeyOnce] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<OwnerApiKeyRow | null>(null);

  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [whEvents, setWhEvents] = useState<string[]>(['deployment.succeeded']);
  const [createdSecretOnce, setCreatedSecretOnce] = useState<string | null>(null);
  const [deleteWhTarget, setDeleteWhTarget] = useState<OwnerWebhookEndpointRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [keysRes, whRes] = await Promise.all([
        apiRequest<{ keys: OwnerApiKeyRow[]; allowedScopes: string[] }>('/api/owner/api-keys'),
        apiRequest<{
          endpoints: OwnerWebhookEndpointRow[];
          deliveries: OwnerWebhookDeliveryRow[];
          availableEvents: string[];
        }>('/api/owner/webhooks'),
      ]);
      setKeys(keysRes.keys);
      setAllowedScopes(keysRes.allowedScopes);
      setEndpoints(whRes.endpoints);
      setDeliveries(whRes.deliveries);
      setAvailableEvents(whRes.availableEvents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load API keys and webhooks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateKey = async (e: FormEvent) => {
    e.preventDefault();
    if (!keyName.trim() || keyScopes.length === 0) return;
    setError(null);
    setNotice(null);
    try {
      const days = keyExpiryDays.trim() === '' ? null : Number(keyExpiryDays);
      const res = await apiRequest<{ plainTextKey: string }>('/api/owner/api-keys', {
        method: 'POST',
        body: {
          name: keyName.trim(),
          scopes: keyScopes,
          expiresInDays: Number.isFinite(days) && days && days > 0 ? Math.round(days) : null,
        },
      });
      setCreatedKeyOnce(res.plainTextKey);
      setKeyName('');
      setNotice('API key created. Copy the secret now—it will never be displayed again.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create API key.');
    }
  };

  const handleRevokeKey = async () => {
    if (!revokeTarget) return;
    setError(null);
    try {
      await apiRequest(`/api/owner/api-keys/${revokeTarget.id}/revoke`, {
        method: 'POST',
        body: { reason: 'Revoked from Owner Control Center' },
      });
      setRevokeTarget(null);
      setNotice(`Revoked key "${revokeTarget.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke API key.');
    }
  };

  const handleCreateWebhook = async (e: FormEvent) => {
    e.preventDefault();
    if (!whName.trim() || !whUrl.trim() || whEvents.length === 0) return;
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ signingSecret: string }>('/api/owner/webhooks', {
        method: 'POST',
        body: {
          name: whName.trim(),
          url: whUrl.trim(),
          events: whEvents,
        },
      });
      setCreatedSecretOnce(res.signingSecret);
      setWhName('');
      setWhUrl('');
      setNotice('Webhook endpoint registered. Copy the signing secret now—it is stored encrypted.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register webhook endpoint.');
    }
  };

  const handleToggleWebhook = async (ep: OwnerWebhookEndpointRow) => {
    setError(null);
    try {
      await apiRequest(`/api/owner/webhooks/${ep.id}`, {
        method: 'PATCH',
        body: { enabled: !ep.enabled },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update webhook.');
    }
  };

  const handleDeleteWebhook = async () => {
    if (!deleteWhTarget) return;
    setError(null);
    try {
      await apiRequest(`/api/owner/webhooks/${deleteWhTarget.id}`, { method: 'DELETE' });
      setDeleteWhTarget(null);
      setNotice(`Deleted webhook "${deleteWhTarget.name}".`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete webhook.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">API Keys &amp; Webhooks</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Scoped platform keys are stored as SHA-256 hashes only. Outgoing webhook endpoints require public HTTPS URLs.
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

      <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => setTab('keys')}
          className={`h-8 px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
            tab === 'keys' ? 'bg-white dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]' : 'text-zinc-500'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          Platform API Keys ({keys.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('webhooks')}
          className={`h-8 px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
            tab === 'webhooks' ? 'bg-white dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]' : 'text-zinc-500'
          }`}
        >
          <Webhook className="w-3.5 h-3.5" />
          Webhook Endpoints ({endpoints.length})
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

      {tab === 'keys' && (
        <div className="space-y-5">
          {createdKeyOnce && (
            <div className="rounded-xl border border-zinc-400 dark:border-zinc-600 bg-zinc-50 dark:bg-[#111113] p-4 space-y-2">
              <p className="text-xs font-semibold">Copy your new API key now</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-xs font-mono px-3 py-2 rounded-lg bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 overflow-x-auto">
                  {createdKeyOnce}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(createdKeyOnce);
                    setNotice('API key copied to clipboard.');
                  }}
                  className="h-9 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
              <button
                type="button"
                onClick={() => setCreatedKeyOnce(null)}
                className="text-[11px] text-zinc-500 underline"
              >
                I have stored it safely — hide
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => void handleCreateKey(e)}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4"
          >
            <h3 className="text-sm font-semibold">Create Scoped API Key</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder="Key name (e.g. CI Deploy Bot)"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs sm:col-span-2"
              />
              <input
                type="number"
                min={1}
                max={3650}
                value={keyExpiryDays}
                onChange={(e) => setKeyExpiryDays(e.target.value)}
                placeholder="Expiry days (blank = never)"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {allowedScopes.map((scope) => {
                const active = keyScopes.includes(scope);
                return (
                  <button
                    key={scope}
                    type="button"
                    onClick={() =>
                      setKeyScopes((prev) =>
                        prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
                      )
                    }
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors ${
                      active
                        ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-[#09090b] dark:border-[#fafafa]'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                    }`}
                  >
                    {scope}
                  </button>
                );
              })}
            </div>
            <button
              type="submit"
              disabled={!keyName.trim() || keyScopes.length === 0}
              className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Generate key
            </button>
          </form>

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-zinc-50 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Name</th>
                    <th className="px-4 py-2.5 font-medium">Masked key</th>
                    <th className="px-4 py-2.5 font-medium">Scopes</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Expires</th>
                    <th className="px-4 py-2.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {keys.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-zinc-500">
                        No platform API keys created yet.
                      </td>
                    </tr>
                  ) : (
                    keys.map((k) => {
                      const expired = Boolean(k.expiresAt && k.expiresAt < Date.now());
                      const status = k.revokedAt ? 'Revoked' : expired ? 'Expired' : 'Active';
                      return (
                        <tr key={k.id}>
                          <td className="px-4 py-3 font-medium">{k.name}</td>
                          <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">{k.prefix}</td>
                          <td className="px-4 py-3 font-mono text-[10px] text-zinc-500 max-w-xs truncate">
                            {k.scopes.join(', ')}
                          </td>
                          <td className="px-4 py-3 font-medium">{status}</td>
                          <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">
                            {k.expiresAt ? new Date(k.expiresAt).toLocaleDateString() : 'Never'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {!k.revokedAt && (
                              <button
                                type="button"
                                onClick={() => setRevokeTarget(k)}
                                className="h-7 px-2.5 rounded border border-zinc-200 dark:border-zinc-800 text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-900"
                              >
                                Revoke
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'webhooks' && (
        <div className="space-y-5">
          {createdSecretOnce && (
            <div className="rounded-xl border border-zinc-400 dark:border-zinc-600 bg-zinc-50 dark:bg-[#111113] p-4 space-y-2">
              <p className="text-xs font-semibold">Copy your webhook signing secret</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-xs font-mono px-3 py-2 rounded-lg bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 overflow-x-auto">
                  {createdSecretOnce}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(createdSecretOnce);
                    setNotice('Signing secret copied.');
                  }}
                  className="h-9 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
              <button
                type="button"
                onClick={() => setCreatedSecretOnce(null)}
                className="text-[11px] text-zinc-500 underline"
              >
                Hide secret
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => void handleCreateWebhook(e)}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4"
          >
            <h3 className="text-sm font-semibold">Register Outgoing Webhook</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={whName}
                onChange={(e) => setWhName(e.target.value)}
                placeholder="Endpoint name"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs"
              />
              <input
                type="url"
                required
                value={whUrl}
                onChange={(e) => setWhUrl(e.target.value)}
                placeholder="https://example.com/webhooks/aigobuild"
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] text-xs sm:col-span-2"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {availableEvents.map((ev) => {
                const active = whEvents.includes(ev);
                return (
                  <button
                    key={ev}
                    type="button"
                    onClick={() =>
                      setWhEvents((prev) =>
                        prev.includes(ev) ? prev.filter((s) => s !== ev) : [...prev, ev]
                      )
                    }
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors ${
                      active
                        ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-[#09090b] dark:border-[#fafafa]'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                    }`}
                  >
                    {ev}
                  </button>
                );
              })}
            </div>
            <button
              type="submit"
              disabled={!whName.trim() || !whUrl.trim() || whEvents.length === 0}
              className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Register endpoint
            </button>
          </form>

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-zinc-50 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Endpoint</th>
                    <th className="px-4 py-2.5 font-medium">Events</th>
                    <th className="px-4 py-2.5 font-medium">Secret hint</th>
                    <th className="px-4 py-2.5 font-medium">State</th>
                    <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {endpoints.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-zinc-500">
                        No outgoing webhook endpoints registered yet.
                      </td>
                    </tr>
                  ) : (
                    endpoints.map((ep) => (
                      <tr key={ep.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium">{ep.name}</p>
                          <p className="text-[11px] font-mono text-zinc-500 truncate max-w-xs">{ep.url}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-[10px] text-zinc-500 max-w-xs truncate">
                          {ep.events.join(', ')}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-zinc-500">{ep.signingSecretHint}</td>
                        <td className="px-4 py-3">{ep.enabled ? 'Enabled' : 'Paused'}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleWebhook(ep)}
                            className="h-7 px-2.5 rounded border border-zinc-200 dark:border-zinc-800 text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-900"
                          >
                            {ep.enabled ? 'Pause' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteWhTarget(ep)}
                            className="h-7 px-2 rounded border border-zinc-200 dark:border-zinc-800 text-[11px] hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center"
                            aria-label={`Delete ${ep.name}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-2">
            <h3 className="text-sm font-semibold">Recent Deliveries ({deliveries.length})</h3>
            {deliveries.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4">No outgoing deliveries logged yet.</p>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                {deliveries.slice(0, 12).map((d) => (
                  <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-mono">{d.event}</span>
                    <span className="text-zinc-500">{d.outcome} · {d.statusCode ?? '—'}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(revokeTarget)}
        title="Revoke API key"
        description={`Immediately invalidate "${revokeTarget?.name ?? ''}"? Any client using this key will be rejected.`}
        confirmLabel="Revoke key"
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => void handleRevokeKey()}
      />
      <ConfirmActionModal
        open={Boolean(deleteWhTarget)}
        title="Delete webhook endpoint"
        description={`Delete "${deleteWhTarget?.name ?? ''}" and stop delivering events to it?`}
        confirmLabel="Delete endpoint"
        onCancel={() => setDeleteWhTarget(null)}
        onConfirm={() => void handleDeleteWebhook()}
      />
    </div>
  );
}
