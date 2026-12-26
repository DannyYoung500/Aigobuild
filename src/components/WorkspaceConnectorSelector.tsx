import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Plug,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import type { ToolContextItem } from '../services/aiClient';
import {
  connectGoogleWorkspace,
  getGoogleWorkspaceProfile,
  getGoogleWorkspaceToken,
  listRecentGmailMessages,
  subscribeGoogleWorkspace,
} from '../services/googleWorkspace';
import type { PublicConnector, PublicCustomConnector } from '../types';
import { ProviderLogo } from './ProviderLogo';

const TOOL_ACTION_LABELS: Record<string, string> = {
  github: 'Review open issues',
  gitlab: 'List projects',
  supabase: 'Inspect schema',
  vercel: 'Check deployments',
  linear: 'Read tasks',
  notion: 'List shared pages',
};

export function WorkspaceConnectorSelector({
  workspaceId,
  projectId,
  selectedConnectorIds,
  onChangeSelectedIds,
  onAttachToolContext,
  onOpenDrivePicker,
  onOpenIntegrations,
}: {
  workspaceId: string | null;
  projectId: string | null;
  selectedConnectorIds: string[];
  onChangeSelectedIds: (next: string[]) => void;
  onAttachToolContext: (item: ToolContextItem) => void;
  onOpenDrivePicker: () => void;
  onOpenIntegrations: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [connectors, setConnectors] = useState<PublicConnector[]>([]);
  const [customConnectors, setCustomConnectors] = useState<PublicCustomConnector[]>([]);
  const [loading, setLoading] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(() => getGoogleWorkspaceToken());
  const [googleProfile, setGoogleProfile] = useState(() => getGoogleWorkspaceProfile());
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeGoogleWorkspace(() => {
      setGoogleToken(getGoogleWorkspaceToken());
      setGoogleProfile(getGoogleWorkspaceProfile());
    });
  }, []);

  useEffect(() => {
    if (!open || !workspaceId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiRequest<{
      connectors: PublicConnector[];
      customConnectors?: PublicCustomConnector[];
    }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/connectors`)
      .then((res) => {
        if (cancelled) return;
        // Filter out end-user app credentials and connectors restricted to other projects
        const usable = res.connectors.filter((c) => {
          if (c.status !== 'connected' || c.scopeType === 'end_user' || !c.useInAiBuilder) return false;
          if (Array.isArray(c.projectIds) && c.projectIds.length > 0 && projectId) {
            return c.projectIds.includes(projectId);
          }
          return true;
        });
        const usableCustom = (res.customConnectors ?? []).filter((c) => {
          if (!c.enabled || c.status !== 'connected') return false;
          if (Array.isArray(c.projectIds) && c.projectIds.length > 0 && projectId) {
            return c.projectIds.includes(projectId);
          }
          return true;
        });
        setConnectors(usable);
        setCustomConnectors(usableCustom);
        // Default-enable all newly loaded usable connectors if none chosen yet
        if (selectedConnectorIds.length === 0 && (usable.length > 0 || usableCustom.length > 0)) {
          onChangeSelectedIds([...usable.map((c) => c.id), ...usableCustom.map((c) => c.id)]);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load connections.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, workspaceId, projectId]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const activeCount = useMemo(() => {
    let total = selectedConnectorIds.length;
    if (googleToken) total += 1;
    return total;
  }, [selectedConnectorIds.length, googleToken]);

  const toggleId = (id: string) => {
    onChangeSelectedIds(
      selectedConnectorIds.includes(id)
        ? selectedConnectorIds.filter((x) => x !== id)
        : [...selectedConnectorIds, id]
    );
  };

  const handleRunServerTool = async (conn: PublicConnector) => {
    if (!workspaceId) return;
    setRunningId(conn.id);
    setError(null);
    try {
      const res = await apiRequest<ToolContextItem>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/tools/${encodeURIComponent(conn.id)}/run`,
        { method: 'POST' }
      );
      onAttachToolContext(res);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not read from ${conn.label}.`);
    } finally {
      setRunningId(null);
    }
  };

  const handleSummarizeGmail = async () => {
    setRunningId('gmail');
    setError(null);
    try {
      let token = googleToken;
      if (!token) {
        const res = await connectGoogleWorkspace();
        token = res.accessToken;
      }
      const msgs = await listRecentGmailMessages(token, 8);
      const summary =
        msgs.length === 0
          ? 'No recent Gmail messages found.'
          : msgs
              .map((m) => `- Subject: ${m.subject}\n  From: ${m.from}\n  Snippet: ${m.snippet}`)
              .join('\n\n');
      onAttachToolContext({
        provider: 'gmail',
        label: `Gmail Inbox (${googleProfile?.email || 'Google'})`,
        summary,
      });
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read Gmail messages.');
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Select connected tools"
        title="Connected tools for this prompt"
        className={`h-8 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 transition-colors ${
          activeCount > 0
            ? 'border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]'
            : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
        }`}
      >
        <Plug className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Tools</span>
        {activeCount > 0 && (
          <span className="text-[10px] font-mono tabular-nums px-1 rounded bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:justify-end sm:p-6"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Connected tools"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-h-[78dvh] overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl dark:border-zinc-800 dark:bg-[#111113] sm:w-[390px] sm:max-h-[min(720px,82dvh)] sm:rounded-2xl sm:p-4"
          >
          <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <div>
              <p className="text-xs font-semibold">Connected tools</p>
              <p className="text-[10px] text-zinc-500">
                Read-only context attached only when you choose.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close connected tools menu"
              className="p-1 rounded-md text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 px-2.5 py-2 text-[11px]">
              {error}
            </div>
          )}

          {/* Quick Google Workspace actions */}
          <div className="space-y-1">
            <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 px-1">
              Google Workspace
            </p>
            <button
              type="button"
              onClick={() => void handleSummarizeGmail()}
              disabled={runningId === 'gmail'}
              className="w-full px-2 py-2 rounded-xl flex items-center justify-between gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-left disabled:opacity-50"
            >
              <span className="flex items-center gap-2 min-w-0">
                <ProviderLogo providerId="gmail" size={26} />
                <span className="min-w-0">
                  <span className="text-xs font-medium block truncate">Gmail</span>
                  <span className="text-[10px] text-zinc-500 block truncate">
                    {googleToken ? 'Read recent emails' : 'Connect & read emails'}
                  </span>
                </span>
              </span>
              {runningId === 'gmail' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenDrivePicker();
              }}
              className="w-full px-2 py-2 rounded-xl flex items-center justify-between gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-left"
            >
              <span className="flex items-center gap-2 min-w-0">
                <ProviderLogo providerId="gdrive" size={26} />
                <span className="min-w-0">
                  <span className="text-xs font-medium block truncate">Google Drive / Docs / Sheets</span>
                  <span className="text-[10px] text-zinc-500 block truncate">
                    Pick requirements or assets
                  </span>
                </span>
              </span>
              <Sparkles className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            </button>
          </div>

          {/* Workspace connected services */}
          <div className="space-y-1 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
            <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 px-1">
              Project connectors
            </p>
            {loading ? (
              <p className="text-[11px] text-zinc-500 px-2 py-2">Loading connections…</p>
            ) : connectors.length === 0 && customConnectors.length === 0 ? (
              <p className="text-[11px] text-zinc-500 px-2 py-1.5">
                No workspace connectors active for this project yet.
              </p>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-1">
                {connectors.map((c) => {
                  const checked = selectedConnectorIds.includes(c.id);
                  const actionLabel = TOOL_ACTION_LABELS[c.provider];
                  return (
                    <div
                      key={c.id}
                      className="px-2 py-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => toggleId(c.id)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                      >
                        <ProviderLogo providerId={c.provider} size={26} />
                        <span className="min-w-0 flex-1">
                          <span className="text-xs font-medium block truncate">{c.label}</span>
                          <span className="text-[10px] text-zinc-500 block truncate">
                            {c.accountLabel || c.accountInfo.email || c.accountInfo.login || 'Connected'}
                          </span>
                        </span>
                        <span
                          className={`w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                              : 'border-zinc-300 dark:border-zinc-700'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                      </button>
                      {actionLabel && (
                        <button
                          type="button"
                          onClick={() => void handleRunServerTool(c)}
                          disabled={runningId === c.id}
                          title={actionLabel}
                          className="h-6 px-2 rounded-md border border-zinc-200 dark:border-zinc-800 text-[10px] font-medium shrink-0 hover:bg-white dark:hover:bg-zinc-800 disabled:opacity-50"
                        >
                          {runningId === c.id ? '…' : 'Read'}
                        </button>
                      )}
                    </div>
                  );
                })}
                {customConnectors.map((cc) => {
                  const checked = selectedConnectorIds.includes(cc.id);
                  return (
                    <button
                      key={cc.id}
                      type="button"
                      onClick={() => toggleId(cc.id)}
                      className="w-full px-2 py-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center gap-2 text-left"
                    >
                      <ProviderLogo providerId="custom" size={26} />
                      <span className="min-w-0 flex-1">
                        <span className="text-xs font-medium block truncate">{cc.name}</span>
                        <span className="text-[10px] text-zinc-500 block truncate uppercase">
                          {cc.kind} connector
                        </span>
                      </span>
                      <span
                        className={`w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                            : 'border-zinc-300 dark:border-zinc-700'
                        }`}
                      >
                        {checked && <Check className="w-2.5 h-2.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenIntegrations();
            }}
            className="w-full h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Manage connected tools
          </button>
          </div>
        </div>
      )}
    </div>
  );
}
