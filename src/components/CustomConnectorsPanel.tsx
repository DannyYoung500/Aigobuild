import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  Server,
  ShieldCheck,
  Trash2,
  Webhook,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import type {
  CustomConnectorAuthMethod,
  CustomConnectorKind,
  Project,
  PublicCustomConnector,
} from '../types';
import { RichSelect } from './RichSelect';

export function CustomConnectorsPanel({
  workspaceId,
  connectors,
  projects,
  onChange,
}: {
  workspaceId: string | null;
  connectors: PublicCustomConnector[];
  projects: Project[];
  onChange: (next: PublicCustomConnector[]) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CustomConnectorKind>('mcp');
  const [endpoint, setEndpoint] = useState('');
  const [authMethod, setAuthMethod] = useState<CustomConnectorAuthMethod>('bearer');
  const [headerName, setHeaderName] = useState('X-API-Key');
  const [secret, setSecret] = useState('');
  const [toolsInput, setToolsInput] = useState('');
  const [scopesInput, setScopesInput] = useState('read');
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        connector: PublicCustomConnector;
        probeOk: boolean;
        error?: string;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/custom-connectors`, {
        method: 'POST',
        body: {
          name: name.trim(),
          kind,
          endpoint: endpoint.trim(),
          authMethod,
          headerName: authMethod === 'api_key' ? headerName.trim() : undefined,
          secret: authMethod === 'none' ? undefined : secret.trim(),
          tools: toolsInput
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          scopes: scopesInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          enabled: true,
          projectIds: selectedProjectIds,
        },
      });
      onChange([...connectors, res.connector]);
      setFeedback({
        ok: res.probeOk,
        text: res.probeOk
          ? `${res.connector.name} verified and connected.`
          : `Saved with error: ${res.error || 'Connection probe failed.'}`,
      });
      if (res.probeOk) {
        setName('');
        setEndpoint('');
        setSecret('');
        setToolsInput('');
        setSelectedProjectIds([]);
        setShowForm(false);
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to create custom connector.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (connector: PublicCustomConnector) => {
    if (!workspaceId) return;
    setTestingId(connector.id);
    setFeedback(null);
    try {
      const res = await apiRequest<{ ok: boolean; connector: PublicCustomConnector; error?: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/custom-connectors/${encodeURIComponent(connector.id)}/test`,
        { method: 'POST' }
      );
      onChange(connectors.map((c) => (c.id === connector.id ? res.connector : c)));
      setFeedback({ ok: res.ok, text: res.ok ? `${connector.name} verified live.` : res.error || 'Probe failed.' });
    } catch (err) {
      const e2 = err as Error & { payload?: { connector?: PublicCustomConnector } };
      if (e2.payload?.connector) {
        onChange(connectors.map((c) => (c.id === connector.id ? e2.payload!.connector! : c)));
      }
      setFeedback({ ok: false, text: e2.message || 'Connection test failed.' });
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleEnabled = async (connector: PublicCustomConnector) => {
    if (!workspaceId) return;
    try {
      const res = await apiRequest<{ connector: PublicCustomConnector }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/custom-connectors/${encodeURIComponent(connector.id)}`,
        { method: 'PATCH', body: { enabled: !connector.enabled } }
      );
      onChange(connectors.map((c) => (c.id === connector.id ? res.connector : c)));
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Could not update connector.' });
    }
  };

  const handleDelete = async (connector: PublicCustomConnector) => {
    if (!workspaceId) return;
    try {
      await apiRequest(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/custom-connectors/${encodeURIComponent(connector.id)}`,
        { method: 'DELETE' }
      );
      onChange(connectors.filter((c) => c.id !== connector.id));
      setFeedback({ ok: true, text: `Removed ${connector.name} and deleted stored credentials.` });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Failed to remove connector.' });
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-semibold tracking-tight">Custom connectors</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Connect custom REST APIs or remote MCP servers over public HTTPS with encrypted credentials.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          {showForm ? 'Cancel' : 'Add connector'}
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-xs flex items-start gap-2">
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4"
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="cc-name" className="text-xs font-medium block">
                Connector name *
              </label>
              <input
                id="cc-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Internal Inventory MCP"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs focus:outline-none focus:border-zinc-500"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="cc-kind" className="text-xs font-medium block">
                Protocol
              </label>
              <RichSelect
                id="cc-kind"
                ariaLabel="Connector protocol"
                value={kind}
                onChange={(val) => setKind(val as CustomConnectorKind)}
                size="sm"
                triggerClassName="w-full"
                menuClassName="min-w-full"
                options={[
                  { value: 'mcp', label: 'MCP Server', description: 'JSON-RPC tools/list protocol' },
                  { value: 'rest', label: 'REST API', description: 'Standard HTTPS endpoint' },
                ]}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="cc-endpoint" className="text-xs font-medium block">
              Server / Endpoint URL *
            </label>
            <input
              id="cc-endpoint"
              type="url"
              required
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              placeholder="https://api.example.com/mcp"
              className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono focus:outline-none focus:border-zinc-500"
            />
            <p className="text-[11px] text-zinc-500">
              Public HTTPS only. Localhost and private network IP addresses are blocked.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="cc-auth" className="text-xs font-medium block">
                Authentication method
              </label>
              <RichSelect
                id="cc-auth"
                ariaLabel="Authentication method"
                value={authMethod}
                onChange={(val) => setAuthMethod(val as CustomConnectorAuthMethod)}
                size="sm"
                triggerClassName="w-full"
                menuClassName="min-w-full"
                options={[
                  { value: 'bearer', label: 'Bearer Token', description: 'Authorization: Bearer header' },
                  { value: 'api_key', label: 'Custom API Key Header', description: 'Configurable header name' },
                  { value: 'basic', label: 'Basic Auth', description: 'Username and password pair' },
                  { value: 'none', label: 'No Authentication', description: 'Public endpoint access' },
                ]}
              />
            </div>
            {authMethod === 'api_key' && (
              <div className="space-y-1">
                <label htmlFor="cc-header" className="text-xs font-medium block">
                  Header name
                </label>
                <input
                  id="cc-header"
                  type="text"
                  value={headerName}
                  onChange={(e) => setHeaderName(e.target.value)}
                  placeholder="X-API-Key"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                />
              </div>
            )}
          </div>

          {authMethod !== 'none' && (
            <div className="space-y-1">
              <label htmlFor="cc-secret" className="text-xs font-medium block">
                Credential / Secret *
              </label>
              <input
                id="cc-secret"
                type="password"
                required
                autoComplete="off"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="Encrypted at rest server-side"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
              />
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="cc-tools" className="text-xs font-medium block">
                Available tools (comma-separated)
              </label>
              <input
                id="cc-tools"
                type="text"
                value={toolsInput}
                onChange={(e) => setToolsInput(e.target.value)}
                placeholder="search_docs, get_order"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="cc-scopes" className="text-xs font-medium block">
                Permission scopes
              </label>
              <input
                id="cc-scopes"
                type="text"
                value={scopesInput}
                onChange={(e) => setScopesInput(e.target.value)}
                placeholder="read, query"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
              />
            </div>
          </div>

          {projects.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium">Available to projects (leave unchecked for all)</p>
              <div className="flex flex-wrap gap-1.5">
                {projects.map((p) => {
                  const active = selectedProjectIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setSelectedProjectIds((prev) =>
                          active ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                        )
                      }
                      className={`h-7 px-2.5 rounded-lg border text-[11px] transition-colors ${
                        active
                          ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving || !workspaceId}
            className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {saving ? 'Verifying endpoint…' : 'Test & save connector'}
          </button>
        </form>
      )}

      {connectors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-6 text-center text-xs text-zinc-500">
          No custom REST API or MCP connectors configured yet.
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
          {connectors.map((c) => {
            const Icon = c.kind === 'mcp' ? Server : Webhook;
            return (
              <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#1a1a1f] inline-flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-zinc-700 dark:text-zinc-200" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-semibold truncate">{c.name}</p>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                        {c.kind}
                      </span>
                      <span
                        className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded ${
                          c.status === 'connected' && c.enabled
                            ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                            : 'border border-zinc-300 dark:border-zinc-700 text-zinc-500'
                        }`}
                      >
                        {!c.enabled ? 'Disabled' : c.status}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-zinc-500 truncate">{c.endpoint}</p>
                    <p className="text-[11px] text-zinc-500">
                      Tools: {c.tools.length > 0 ? c.tools.slice(0, 4).join(', ') : 'General HTTP'} · Auth: {c.authMethod} ({c.hint})
                    </p>
                    {c.lastError && (
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-300">{c.lastError}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => void handleToggleEnabled(c)}
                    className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  >
                    {c.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTest(c)}
                    disabled={testingId === c.id}
                    className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {testingId === c.id ? 'Testing…' : 'Test'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(c)}
                    aria-label={`Remove ${c.name}`}
                    className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
