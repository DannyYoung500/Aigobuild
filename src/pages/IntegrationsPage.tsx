import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { CustomConnectorsPanel } from '../components/CustomConnectorsPanel';
import { GoogleWorkspacePanel, type GoogleServiceKind } from '../components/GoogleWorkspacePanel';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { ProviderLogo } from '../components/ProviderLogo';
import { RichSelect } from '../components/RichSelect';
import integrationsPhoto from '../assets/images/build_portals_mono_1798392392623.jpg';
import { UserAvatar } from '../components/UserAvatar';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';
import {
  loadActivityFromFirestore,
  loadConnectorMetadataFromFirestore,
  removeConnectorMetadataFromFirestore,
  syncActivityToFirestore,
  syncConnectorMetadataToFirestore,
  type PersistedConnectorMeta,
} from '../services/connectorSync';
import {
  clearGoogleWorkspaceSession,
  getGoogleWorkspaceProfile,
  getGoogleWorkspaceToken,
  subscribeGoogleWorkspace,
  type GoogleWorkspaceProfile,
} from '../services/googleWorkspace';
import type {
  CollaborationEvent,
  ConnectorCatalogItem,
  ConnectorScopeType,
  PublicConnector,
  PublicCustomConnector,
} from '../types';

const GOOGLE_LIVE_IDS = new Set<string>(['gmail', 'gdrive', 'gdocs', 'gsheets']);

const SCOPE_LABELS: Record<ConnectorScopeType, string> = {
  workspace: 'Personal workspace',
  project: 'Project-specific',
  end_user: 'End-user app',
};

const SCOPE_DESCRIPTIONS: Record<ConnectorScopeType, string> = {
  workspace: 'Available to you across projects in this workspace (never exposed to published end users).',
  project: 'Restricted to only the specific projects selected below.',
  end_user: 'Reserved for your published app configuration; never exposed automatically to the AI builder.',
};

export function IntegrationsPage() {
  const { user, activeWorkspaceId, activeWorkspace, projects, route } = useApp();
  const [catalog, setCatalog] = useState<ConnectorCatalogItem[]>([]);
  const [connectors, setConnectors] = useState<PublicConnector[]>([]);
  const [customConnectors, setCustomConnectors] = useState<PublicCustomConnector[]>([]);
  const [activity, setActivity] = useState<CollaborationEvent[]>([]);
  const [persistedMeta, setPersistedMeta] = useState<PersistedConnectorMeta[]>([]);
  const [persistentEncryption, setPersistentEncryption] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  // Connected-app settings / connect workflow view
  const [detailProviderId, setDetailProviderId] = useState<string | null>(null);
  const lastAutoOpenedProviderId = useRef<string | null>(null);
  const [activeConnectorId, setActiveConnectorId] = useState<string | null>(null);
  const [addAccountMode, setAddAccountMode] = useState(false);

  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [accountLabel, setAccountLabel] = useState('');
  const [scopeType, setScopeType] = useState<ConnectorScopeType>('workspace');
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [useInAiBuilder, setUseInAiBuilder] = useState(true);

  const [connectBusy, setConnectBusy] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [googleToken, setGoogleToken] = useState<string | null>(() => getGoogleWorkspaceToken());
  const [googleProfile, setGoogleProfile] = useState<GoogleWorkspaceProfile | null>(() =>
    getGoogleWorkspaceProfile()
  );

  useEffect(() => {
    return subscribeGoogleWorkspace(() => {
      setGoogleToken(getGoogleWorkspaceToken());
      setGoogleProfile(getGoogleWorkspaceProfile());
    });
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const catRes = await apiRequest<{ catalog: ConnectorCatalogItem[] }>('/api/connectors/catalog', {
        requireAuth: false,
      });
      setCatalog(catRes.catalog);

      if (user && activeWorkspaceId) {
        const conRes = await apiRequest<{
          connectors: PublicConnector[];
          customConnectors?: PublicCustomConnector[];
          activity?: CollaborationEvent[];
          persistentEncryption: boolean;
        }>(`/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/connectors`);
        const liveConnectors = conRes.connectors;
        const liveCustom = conRes.customConnectors ?? [];
        const liveActivity = conRes.activity ?? [];
        setConnectors(liveConnectors);
        setCustomConnectors(liveCustom);
        setPersistentEncryption(conRes.persistentEncryption);

        // Mirror strictly non-secret metadata and activity to Firestore
        void syncConnectorMetadataToFirestore(user.uid, activeWorkspaceId, liveConnectors, liveCustom);
        if (liveActivity.length > 0) {
          setActivity(liveActivity);
          void syncActivityToFirestore(user.uid, liveActivity);
        } else {
          void loadActivityFromFirestore(user.uid, activeWorkspaceId).then((cached) => {
            if (cached.length > 0) setActivity(cached);
          });
        }
        void loadConnectorMetadataFromFirestore(user.uid, activeWorkspaceId).then((meta) => {
          setPersistedMeta(meta);
        });
      } else {
        setConnectors([]);
        setCustomConnectors([]);
        setActivity([]);
        setPersistedMeta([]);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load connected tools.');
    } finally {
      setLoading(false);
    }
  }, [user, activeWorkspaceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeProvider = useMemo(
    () => (detailProviderId ? catalog.find((item) => item.id === detailProviderId) ?? null : null),
    [catalog, detailProviderId]
  );

  const providerAccounts = useMemo(() => {
    if (!detailProviderId) return [];
    return connectors.filter((c) => c.provider === detailProviderId);
  }, [connectors, detailProviderId]);

  const activeConnector = useMemo(() => {
    if (!activeConnectorId) return providerAccounts[0] ?? null;
    return providerAccounts.find((c) => c.id === activeConnectorId) ?? providerAccounts[0] ?? null;
  }, [providerAccounts, activeConnectorId]);

  const connectedByProvider = useMemo(() => {
    const map = new Map<string, PublicConnector[]>();
    for (const c of connectors) {
      const list = map.get(c.provider) ?? [];
      list.push(c);
      map.set(c.provider, list);
    }
    return map;
  }, [connectors]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All', 'Connected']);
    for (const item of catalog) set.add(item.category);
    set.add('Custom');
    return Array.from(set);
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      if (category === 'Custom') return false;
      if (category === 'Connected') {
        const isGoogleLive = GOOGLE_LIVE_IDS.has(item.id) && Boolean(googleToken);
        const hasServer = (connectedByProvider.get(item.id) ?? []).some((c) => c.status === 'connected');
        if (!isGoogleLive && !hasServer) return false;
      } else if (category !== 'All' && item.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [catalog, search, category, googleToken, connectedByProvider]);

  const groupedByCategory = useMemo(() => {
    const groups = new Map<string, ConnectorCatalogItem[]>();
    for (const item of filteredCatalog) {
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries());
  }, [filteredCatalog]);

  const totalConnectedAccounts = useMemo(() => {
    let count = connectors.filter((c) => c.status === 'connected').length;
    if (googleToken) count += GOOGLE_LIVE_IDS.size;
    count += customConnectors.filter((c) => c.status === 'connected' && c.enabled).length;
    return count;
  }, [connectors, googleToken, customConnectors]);

  const openProvider = (item: ConnectorCatalogItem, connId: string | null = null, startAdd = false) => {
    const initial: Record<string, string> = {};
    for (const f of item.fields) initial[f.key] = '';
    setFieldValues(initial);
    setAccountLabel('');
    const existing = connId ? connectors.find((c) => c.id === connId) : connectors.find((c) => c.provider === item.id);
    if (existing && !startAdd) {
      setScopeType(existing.scopeType ?? 'workspace');
      setSelectedProjectIds(existing.projectIds ?? []);
      setUseInAiBuilder(existing.useInAiBuilder);
    } else {
      setScopeType('workspace');
      setSelectedProjectIds([]);
      setUseInAiBuilder(true);
    }
    setActiveConnectorId(startAdd ? null : existing?.id ?? null);
    setAddAccountMode(startAdd);
    setConnectError(null);
    setFeedback(null);
    setDetailProviderId(item.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Deep-link from an AI connector request after both the catalogue and account list load.
  // Open each requested provider once so background refreshes cannot reset an active setup form.
  useEffect(() => {
    const requestedProviderId = route.connectorProviderId;
    if (!requestedProviderId) {
      lastAutoOpenedProviderId.current = null;
      return;
    }
    if (loading || catalog.length === 0 || lastAutoOpenedProviderId.current === requestedProviderId) return;
    const item = catalog.find((provider) => provider.id === requestedProviderId);
    lastAutoOpenedProviderId.current = requestedProviderId;
    if (item) {
      openProvider(item);
    } else {
      setLoadError('That connector is not available in this workspace.');
    }
    // openProvider is a local state initializer; route/catalog/loading changes are the intended triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.connectorProviderId, catalog, loading]);

  const handleConnectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeProvider || !activeWorkspaceId) return;
    setConnectBusy(true);
    setConnectError(null);
    setFeedback(null);
    try {
      const res = await apiRequest<{ connector: PublicConnector }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/connectors/${encodeURIComponent(activeProvider.id)}/connect`,
        {
          method: 'POST',
          body: {
            credentials: fieldValues,
            useInAiBuilder: scopeType === 'end_user' ? false : useInAiBuilder,
            scopeType,
            projectIds: scopeType === 'project' ? selectedProjectIds : [],
            accountLabel: accountLabel.trim() || undefined,
            connectorId: !addAccountMode && activeConnector ? activeConnector.id : undefined,
            addNew: addAccountMode,
          },
        }
      );
      setConnectors((prev) => [
        ...prev.filter((c) => c.id !== res.connector.id),
        res.connector,
      ]);
      setActiveConnectorId(res.connector.id);
      setAddAccountMode(false);
      setFieldValues({});
      setFeedback({ ok: true, text: `${res.connector.label} verified and connected.` });
      void loadData();
    } catch (err) {
      setConnectError(
        err instanceof Error ? err.message : 'Verification failed. Account was not marked connected.'
      );
    } finally {
      setConnectBusy(false);
    }
  };

  const handleUpdateSettings = async (
    connector: PublicConnector,
    updates: { scopeType?: ConnectorScopeType; projectIds?: string[]; useInAiBuilder?: boolean }
  ) => {
    if (!activeWorkspaceId) return;
    try {
      const res = await apiRequest<{ connector: PublicConnector }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/connectors/${encodeURIComponent(connector.id)}/permissions`,
        { method: 'PATCH', body: updates }
      );
      setConnectors((prev) => prev.map((c) => (c.id === connector.id ? res.connector : c)));
      setFeedback({ ok: true, text: 'Connection settings saved.' });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Could not update settings.' });
    }
  };

  const handleTest = async (connectorId: string) => {
    if (!activeWorkspaceId) return;
    setTestingId(connectorId);
    setFeedback(null);
    try {
      const res = await apiRequest<{ ok: boolean; connector: PublicConnector }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/connectors/${encodeURIComponent(connectorId)}/test`,
        { method: 'POST' }
      );
      setConnectors((prev) => prev.map((c) => (c.id === connectorId ? res.connector : c)));
      setFeedback({ ok: true, text: 'Connection verified live.' });
    } catch (err) {
      const e2 = err as Error & { payload?: { connector?: PublicConnector } };
      if (e2.payload?.connector) {
        setConnectors((prev) => prev.map((c) => (c.id === connectorId ? e2.payload!.connector! : c)));
      }
      setFeedback({ ok: false, text: e2.message || 'Verification failed.' });
    } finally {
      setTestingId(null);
    }
  };

  const handleDisconnect = async (connector: PublicConnector) => {
    if (!activeWorkspaceId) return;
    try {
      await apiRequest(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/connectors/${encodeURIComponent(connector.id)}`,
        { method: 'DELETE' }
      );
      setConnectors((prev) => prev.filter((c) => c.id !== connector.id));
      setPersistedMeta((prev) => prev.filter((m) => m.id !== connector.id));
      if (user) {
        void removeConnectorMetadataFromFirestore(user.uid, connector.id);
      }
      if (activeConnectorId === connector.id) setActiveConnectorId(null);
      setFeedback({ ok: true, text: `Disconnected ${connector.label} and removed stored credentials.` });
      void loadData();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Failed to disconnect account.' });
    }
  };

  // =========================================================================
  // PROVIDER SETTINGS & CONNECTION FLOW VIEW (ChatGPT / Lovable style)
  // =========================================================================
  if (activeProvider) {
    const isGoogleLiveService = GOOGLE_LIVE_IDS.has(activeProvider.id);
    const providerActivity = activity.filter((a) =>
      a.target.toLowerCase().includes(activeProvider.name.toLowerCase())
    );
    const showingForm = addAccountMode || (!activeConnector && !isGoogleLiveService && !activeProvider.requiresOAuthSetup);

    return (
      <AppShell
        title={activeProvider.name}
        subtitle={activeProvider.category}
        actions={
          <a
            href={activeProvider.docsUrl}
            target="_blank"
            rel="noreferrer"
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900"
          >
            Docs <ExternalLink className="w-3.5 h-3.5" />
          </a>
        }
      >
        <div className="max-w-3xl mx-auto space-y-6 pb-24">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setDetailProviderId(null);
                setAddAccountMode(false);
                setFeedback(null);
                setConnectError(null);
              }}
              className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to connected tools
            </button>
            <span className="text-[11px] font-mono text-zinc-500">{activeProvider.authMethod}</span>
          </div>

          {/* Header */}
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3.5 min-w-0">
              <ProviderLogo providerId={activeProvider.id} size={48} />
              <div className="min-w-0">
                <h2 className="font-display text-xl font-semibold tracking-tight">{activeProvider.name}</h2>
                <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {activeProvider.description}
                </p>
              </div>
            </div>
            {activeProvider.supportsMultipleAccounts && providerAccounts.length > 0 && !activeProvider.requiresOAuthSetup && (
              <button
                type="button"
                onClick={() => openProvider(activeProvider, null, true)}
                className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add account
              </button>
            )}
          </div>

          {feedback && (
            <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2.5 text-xs flex items-start gap-2">
              {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Account switcher if multiple accounts are connected */}
          {providerAccounts.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {providerAccounts.map((acc) => {
                const selected = !addAccountMode && activeConnector?.id === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      setAddAccountMode(false);
                      setActiveConnectorId(acc.id);
                      setScopeType(acc.scopeType ?? 'workspace');
                      setSelectedProjectIds(acc.projectIds ?? []);
                    }}
                    className={`h-8 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {acc.accountLabel || acc.accountInfo.email || acc.accountInfo.login || acc.hint}
                  </button>
                );
              })}
            </div>
          )}

          {/* Live Google Workspace OAuth Panel */}
          {isGoogleLiveService ? (
            <GoogleWorkspacePanel service={activeProvider.id as GoogleServiceKind} />
          ) : activeProvider.requiresOAuthSetup ? (
            <div className="rounded-2xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#111113] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Lock className="w-4 h-4" />
                Configuration required
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {activeProvider.name} requires read-only OAuth permissions ({activeProvider.scopes.join(', ')}) to be enabled before authorization can begin. No connection is active yet.
              </p>
            </div>
          ) : activeConnector && !addAccountMode ? (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-5">
              {/* Identity */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    photoUrl={activeConnector.accountInfo.avatarUrl}
                    name={
                      activeConnector.accountInfo.name ||
                      activeConnector.accountInfo.login ||
                      activeConnector.accountInfo.username ||
                      activeConnector.accountLabel ||
                      activeProvider.name
                    }
                    email={activeConnector.accountInfo.email}
                    size={40}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">
                      {activeConnector.accountInfo.name ||
                        activeConnector.accountInfo.login ||
                        activeConnector.accountInfo.username ||
                        activeConnector.accountLabel ||
                        activeProvider.name}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">
                      {activeConnector.accountInfo.email || `Credential ${activeConnector.hint}`}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]">
                  {activeConnector.status === 'connected' ? 'Verified' : activeConnector.status}
                </span>
              </div>

              {/* Scope assignment */}
              <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800/80 space-y-2.5">
                <p className="text-xs font-semibold">Connection scope</p>
                <div className="grid sm:grid-cols-3 gap-2">
                  {(['workspace', 'project', 'end_user'] as ConnectorScopeType[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void handleUpdateSettings(activeConnector, { scopeType: s })}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        activeConnector.scopeType === s
                          ? 'border-[#09090b] dark:border-[#fafafa] bg-zinc-50 dark:bg-zinc-900'
                          : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
                      }`}
                    >
                      <p className="text-xs font-medium">{SCOPE_LABELS[s]}</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5 leading-snug">
                        {SCOPE_DESCRIPTIONS[s]}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Connected projects */}
              {activeConnector.scopeType === 'project' && projects.length > 0 && (
                <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 space-y-2">
                  <p className="text-xs font-semibold">Connected projects</p>
                  <div className="flex flex-wrap gap-1.5">
                    {projects.map((p) => {
                      const included = (activeConnector.projectIds ?? []).includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            const next = included
                              ? activeConnector.projectIds.filter((id) => id !== p.id)
                              : [...activeConnector.projectIds, p.id];
                            void handleUpdateSettings(activeConnector, { projectIds: next });
                          }}
                          className={`h-7 px-2.5 rounded-lg border text-[11px] ${
                            included
                              ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* AI Builder access toggle */}
              {activeConnector.scopeType !== 'end_user' && (
                <label className="flex items-center justify-between gap-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 cursor-pointer">
                  <div>
                    <p className="text-xs font-medium">Available inside AigoBuild AI chat</p>
                    <p className="text-[11px] text-zinc-500">
                      Allows the AI workspace selector to read authorized context. Secrets are never exposed.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={activeConnector.useInAiBuilder}
                    onChange={() =>
                      void handleUpdateSettings(activeConnector, {
                        useInAiBuilder: !activeConnector.useInAiBuilder,
                      })
                    }
                    className="w-4 h-4 accent-[#09090b] dark:accent-[#fafafa]"
                  />
                </label>
              )}

              <div className="flex items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex-wrap">
                <button
                  type="button"
                  onClick={() => void handleTest(activeConnector.id)}
                  disabled={testingId === activeConnector.id}
                  className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {testingId === activeConnector.id ? 'Verifying…' : 'Verify connection'}
                </button>
                <button
                  type="button"
                  onClick={() => setAddAccountMode(true)}
                  className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-900"
                >
                  Reauthorize / rotate key
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnect(activeConnector)}
                  className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] inline-flex items-center gap-1.5 ml-auto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              </div>
            </div>
          ) : null}

          {/* Connect / Reauthorize Form */}
          {showingForm && (
            <form
              onSubmit={(e) => void handleConnectSubmit(e)}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4"
            >
              <div>
                <h3 className="text-sm font-semibold">
                  {addAccountMode && activeConnector
                    ? `Add or rotate ${activeProvider.name} credentials`
                    : `Connect ${activeProvider.name}`}
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Credentials are verified live against {activeProvider.name} before saving and encrypted server-side.
                </p>
              </div>

              <div className="space-y-1">
                <label htmlFor="acc-label" className="text-xs font-medium block">
                  Account label (optional)
                </label>
                <input
                  id="acc-label"
                  type="text"
                  value={accountLabel}
                  onChange={(e) => setAccountLabel(e.target.value)}
                  placeholder="e.g. Work GitHub or Production Supabase"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                />
              </div>

              {activeProvider.fields.map((field) => (
                <div key={field.key} className="space-y-1">
                  <label htmlFor={`fld-${field.key}`} className="text-xs font-medium block">
                    {field.label}
                    {field.required ? ' *' : ' (optional)'}
                  </label>
                  <input
                    id={`fld-${field.key}`}
                    type={field.type}
                    required={field.required}
                    autoComplete="off"
                    value={fieldValues[field.key] ?? ''}
                    onChange={(e) =>
                      setFieldValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder={field.placeholder}
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                  />
                  {field.helper && <p className="text-[11px] text-zinc-500">{field.helper}</p>}
                </div>
              ))}

              <div className="space-y-1.5">
                <label htmlFor="scope-select" className="text-xs font-medium block">
                  Where should this connection be used?
                </label>
                <RichSelect
                  id="scope-select"
                  ariaLabel="Connection scope"
                  value={scopeType}
                  onChange={(val) => setScopeType(val as ConnectorScopeType)}
                  size="sm"
                  triggerClassName="w-full"
                  menuClassName="min-w-full"
                  options={[
                    { value: 'workspace', label: 'Personal workspace', description: 'Available to AI across workspace' },
                    { value: 'project', label: 'Project-specific', description: 'Restrict to selected projects' },
                    { value: 'end_user', label: 'End-user app config', description: 'Isolated from AI builder' },
                  ]}
                />
              </div>

              {connectError && (
                <div className="rounded-lg border border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-900 px-3 py-2 text-xs">
                  {connectError}
                </div>
              )}

              <button
                type="submit"
                disabled={connectBusy}
                className="w-full h-10 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {connectBusy ? 'Verifying with provider…' : `Verify & connect ${activeProvider.name}`}
              </button>
            </form>
          )}

          {/* Permissions, Capabilities & Setup */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-2.5">
              <h3 className="text-xs font-semibold">Required permissions &amp; capabilities</h3>
              <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                {(activeProvider.aiCapabilities ?? activeProvider.highlights ?? []).map((cap, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-400" />
                    <span>{cap}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-1 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                {activeProvider.scopes.map((scope) => (
                  <span
                    key={scope}
                    className="text-[10px] font-mono px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500"
                  >
                    {scope}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-2.5">
              <h3 className="text-xs font-semibold">Setup guide</h3>
              <ol className="list-decimal list-inside space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {activeProvider.setupInstructions.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          </div>

          {/* Recent activity for this provider */}
          {providerActivity.length > 0 && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-2">
              <h3 className="text-xs font-semibold">Recent activity</h3>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {providerActivity.slice(0, 6).map((ev) => (
                  <div key={ev.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-600 dark:text-zinc-300 truncate">
                      {ev.actorEmail} {ev.action} {ev.target}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                      {new Date(ev.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </AppShell>
    );
  }

  // =========================================================================
  // MAIN CONNECTED APPS VIEW ("Connect your tools")
  // =========================================================================
  return (
    <AppShell
      title="Connect your tools"
      subtitle="Connect the services you already use. Give AigoBuild AI access to the tools, information and workflows that help you build better applications."
      actions={
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-[11px] font-mono text-zinc-500">
            {totalConnectedAccounts} connected
          </span>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      }
    >
      <div className="max-w-4xl mx-auto space-y-7 pb-24">
        <PageMediaBanner
          compact
          eyebrow="Connected Ecosystem"
          title="Plug in your live stack"
          description="Authorize Google Workspace, GitHub, Vercel, Supabase, Figma, Slack, Stripe, and Paystack with encrypted server-side credential storage."
          imageSrc={integrationsPhoto}
          imageAlt="Minimal monochrome architectural portals representing connected integrations"
          logos={['google', 'github', 'vercel', 'supabase', 'figma', 'slack', 'stripe', 'paystack']}
        />
        {user && !persistentEncryption && (
          <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 px-4 py-3 flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Set <code className="font-mono px-1 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800">AIGOBUILD_ENCRYPTION_KEY</code> in server Secrets so encrypted provider credentials persist across server restarts.
            </span>
          </div>
        )}

        {loadError && (
          <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 px-4 py-3 text-xs">
            {loadError}
          </div>
        )}

        {/* Connected Accounts Section (real accounts only — never fake profiles) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold tracking-tight">Connected accounts</h2>
            <span className="text-[11px] font-mono text-zinc-500">
              {activeWorkspace?.name ?? 'Personal workspace'}
            </span>
          </div>

          {persistedMeta.some(
            (m) =>
              m.kind === 'provider' &&
              !connectors.some((c) => c.id === m.id) &&
              !GOOGLE_LIVE_IDS.has(m.provider)
          ) && (
            <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/60 px-4 py-3 space-y-2">
              <p className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                Saved connection history (reconnect to restore server credentials)
              </p>
              <div className="flex flex-wrap gap-2">
                {persistedMeta
                  .filter(
                    (m) =>
                      m.kind === 'provider' &&
                      !connectors.some((c) => c.id === m.id) &&
                      !GOOGLE_LIVE_IDS.has(m.provider)
                  )
                  .map((m) => {
                    const cat = catalog.find((item) => item.id === m.provider);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => cat && openProvider(cat, null, true)}
                        className="h-8 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-xs inline-flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <ProviderLogo providerId={m.provider} size={18} />
                        <span>{m.label}</span>
                        <span className="text-[10px] font-mono text-zinc-500">Reconnect</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {!googleToken && connectors.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 px-5 py-6 text-xs text-zinc-500">
              No accounts connected yet. Select any tool below to review its permissions and authorize access.
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
              {googleToken &&
                (['gmail', 'gdrive', 'gdocs', 'gsheets'] as GoogleServiceKind[]).map((svc) => {
                  const item = catalog.find((c) => c.id === svc);
                  if (!item) return null;
                  return (
                    <div key={svc} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <ProviderLogo providerId={svc} size={36} />
                        <UserAvatar
                          photoUrl={googleProfile?.picture}
                          name={googleProfile?.name}
                          email={googleProfile?.email}
                          size={32}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-xs font-semibold">{item.name}</p>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                              In-memory OAuth
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500 truncate">
                            {googleProfile?.name ? `${googleProfile.name} · ` : ''}
                            {googleProfile?.email || 'Connected Google session'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openProvider(item)}
                          className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                        >
                          <Settings2 className="w-3 h-3" />
                          Manage
                        </button>
                        <button
                          type="button"
                          onClick={() => clearGoogleWorkspaceSession()}
                          className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                        >
                          Disconnect
                        </button>
                      </div>
                    </div>
                  );
                })}

              {connectors.map((conn) => {
                const item = catalog.find((c) => c.id === conn.provider);
                const displayName =
                  conn.accountInfo.name ||
                  conn.accountInfo.login ||
                  conn.accountInfo.username ||
                  conn.accountLabel ||
                  conn.label;
                return (
                  <div key={conn.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProviderLogo providerId={conn.provider} size={36} />
                      <UserAvatar
                        photoUrl={conn.accountInfo.avatarUrl}
                        name={displayName}
                        email={conn.accountInfo.email}
                        size={32}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs font-semibold truncate">{conn.label}</p>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                            {SCOPE_LABELS[conn.scopeType ?? 'workspace']}
                          </span>
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                              conn.status === 'connected'
                                ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                                : 'border border-zinc-400 text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            {conn.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {displayName}
                          {conn.accountInfo.email ? ` · ${conn.accountInfo.email}` : ''} · {conn.scopes.slice(0, 2).join(', ')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item && (
                        <button
                          type="button"
                          onClick={() => openProvider(item, conn.id)}
                          className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                        >
                          <Settings2 className="w-3 h-3" />
                          Manage
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDisconnect(conn)}
                        className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                      >
                        Disconnect
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Search & compact category filter bar */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tools, providers, or categories…"
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] text-sm focus:outline-none focus:border-[#09090b] dark:focus:border-[#fafafa]"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto md:flex-wrap md:overflow-visible pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`h-7 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                  category === cat
                    ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Available Integrations (clean compact rows, zero marketplace fluff) */}
        {loading && catalog.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">Loading connected tools…</div>
        ) : (
          category !== 'Custom' && (
            <div className="space-y-6">
              {groupedByCategory.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
                  No integrations match your search.
                </div>
              ) : (
                groupedByCategory.map(([catName, items]) => (
                  <section key={catName} className="space-y-2">
                    <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      {catName}
                    </h2>
                    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                      {items.map((item) => {
                        const accs = connectedByProvider.get(item.id) ?? [];
                        const isGoogleConnected = GOOGLE_LIVE_IDS.has(item.id) && Boolean(googleToken);
                        const isConnected = isGoogleConnected || accs.some((c) => c.status === 'connected');
                        return (
                          <div
                            key={item.id}
                            className="p-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => openProvider(item)}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left"
                            >
                              <ProviderLogo providerId={item.id} size={40} />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-sm font-semibold tracking-tight">{item.name}</p>
                                  {isConnected && (
                                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]">
                                      {accs.length > 1 ? `${accs.length} connected` : 'Connected'}
                                    </span>
                                  )}
                                  {item.requiresOAuthSetup && (
                                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-500">
                                      Setup needed
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                  {item.description}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => openProvider(item)}
                              className={`h-8 px-3 rounded-lg text-xs font-medium shrink-0 transition-colors ${
                                isConnected
                                  ? 'border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                  : 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] hover:opacity-90'
                              }`}
                            >
                              {isConnected ? 'Manage' : 'Connect'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>
          )
        )}

        {/* Custom REST API & MCP Connectors */}
        {(category === 'All' || category === 'Custom') && (
          <CustomConnectorsPanel
            workspaceId={activeWorkspaceId}
            connectors={customConnectors}
            projects={projects}
            onChange={setCustomConnectors}
          />
        )}
      </div>
    </AppShell>
  );
}
