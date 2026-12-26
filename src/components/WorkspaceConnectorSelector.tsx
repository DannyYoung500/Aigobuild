import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Loader2,
  Plug,
  Settings2,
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
import { WriteActionModal } from './WriteActionModal';

const TOOL_ACTION_LABELS: Record<string, string> = {
  github: 'Review open issues',
  gitlab: 'List projects',
  supabase: 'Inspect schema',
  vercel: 'Check deployments',
  linear: 'Read tasks',
  notion: 'List shared pages',
};

const WRITE_ACTION_LABELS: Record<string, string> = {
  github: 'Create issue',
  vercel: 'Redeploy',
  notion: 'New page',
};

const DESKTOP_PANEL_WIDTH = 368;
const PANEL_GAP = 12;

interface DesktopPosition {
  left: number;
  bottom: number;
  maxHeight: number;
}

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
  const [isMobileSheet, setIsMobileSheet] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [desktopPos, setDesktopPos] = useState<DesktopPosition>({
    left: 16,
    bottom: 84,
    maxHeight: 520,
  });
  const [connectors, setConnectors] = useState<PublicConnector[]>([]);
  const [customConnectors, setCustomConnectors] = useState<PublicCustomConnector[]>([]);
  const [loading, setLoading] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(() => getGoogleWorkspaceToken());
  const [googleProfile, setGoogleProfile] = useState(() => getGoogleWorkspaceProfile());
  const [activeWriteConnector, setActiveWriteConnector] = useState<PublicConnector | null>(null);
  const [activeMcp, setActiveMcp] = useState<{
    connector: PublicCustomConnector;
    toolName: string;
  } | null>(null);
  const [mcpArgsText, setMcpArgsText] = useState('{}');

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeGoogleWorkspace(() => {
      setGoogleToken(getGoogleWorkspaceToken());
      setGoogleProfile(getGoogleWorkspaceProfile());
    });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileSheet(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const updateDesktopPosition = useCallback(() => {
    if (typeof window === 'undefined' || !triggerRef.current) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const chatPane = triggerRef.current.closest('[data-chat-pane]') as HTMLElement | null;
    const composerRoot = triggerRef.current.closest('[data-composer-root]') as HTMLElement | null;

    if (chatPane) {
      const paneRect = chatPane.getBoundingClientRect();
      const spaceOnRight = vw - paneRect.right;
      // Anchor beside the chat pane so chat messages and composer stay 100% unobstructed
      if (spaceOnRight >= DESKTOP_PANEL_WIDTH + PANEL_GAP + 12) {
        setDesktopPos({
          left: Math.round(paneRect.right + PANEL_GAP),
          bottom: Math.max(16, Math.round(vh - paneRect.bottom + 12)),
          maxHeight: Math.min(Math.max(360, Math.round(paneRect.height - 24)), 620),
        });
        return;
      }
    }

    // Fallback when viewport is tight on the right: anchor cleanly above the composer
    const anchorRect = (composerRoot ?? triggerRef.current).getBoundingClientRect();
    const preferredLeft = Math.min(
      Math.max(12, Math.round(anchorRect.left)),
      Math.max(12, vw - DESKTOP_PANEL_WIDTH - 12)
    );
    const availableAbove = Math.max(220, Math.round(anchorRect.top - 20));
    setDesktopPos({
      left: preferredLeft,
      bottom: Math.max(16, Math.round(vh - anchorRect.top + 10)),
      maxHeight: Math.min(availableAbove, 480),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open || isMobileSheet) return;
    updateDesktopPosition();
    const onResize = () => updateDesktopPosition();
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    };
  }, [open, isMobileSheet, updateDesktopPosition]);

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
        const usable = res.connectors.filter((c) => {
          if (c.status !== 'connected' || c.scopeType === 'end_user' || !c.useInAiBuilder) {
            return false;
          }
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

  // Close on outside click or Escape key
  useEffect(() => {
    if (!open && !activeMcp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeMcp) {
          setActiveMcp(null);
        } else {
          setOpen(false);
          triggerRef.current?.focus();
        }
      }
    };
    const onOutside = (e: MouseEvent) => {
      if (!open || activeMcp) return;
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onOutside);
    };
  }, [open, activeMcp]);

  // Prevent background scroll while mobile sheet is open
  useEffect(() => {
    if (!open || !isMobileSheet) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, isMobileSheet]);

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

  const handleRunMcpTool = async () => {
    if (!workspaceId || !activeMcp) return;
    setRunningId(activeMcp.connector.id);
    setError(null);
    let parsedArgs: Record<string, unknown> = {};
    try {
      const candidate = JSON.parse(mcpArgsText || '{}');
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        setError('Arguments must be a valid JSON object.');
        setRunningId(null);
        return;
      }
      parsedArgs = candidate as Record<string, unknown>;
    } catch {
      setError('Arguments must be valid JSON.');
      setRunningId(null);
      return;
    }

    try {
      const res = await apiRequest<ToolContextItem>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/custom-connectors/${encodeURIComponent(activeMcp.connector.id)}/call`,
        {
          method: 'POST',
          body: { toolName: activeMcp.toolName, arguments: parsedArgs },
        }
      );
      onAttachToolContext(res);
      setActiveMcp(null);
      setMcpArgsText('{}');
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MCP tool invocation failed.');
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

  const googleConnectedLabel = googleToken
    ? googleProfile?.email
      ? `Connected · ${googleProfile.email}`
      : 'Connected'
    : 'Not connected';

  const panelInner = (
    <>
      {isMobileSheet && (
        <div className="flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <span className="w-9 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>
      )}

      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold tracking-tight text-[#09090b] dark:text-[#fafafa]">
            Connected tools
          </h3>
          <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
            {activeCount > 0
              ? `${activeCount} active for this prompt · read-only unless confirmed`
              : 'Attach context from connected services'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close connected tools menu"
          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-4">
        {error && (
          <div className="mx-1 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 px-3 py-2 text-[11px] text-[#09090b] dark:text-[#fafafa]">
            {error}
          </div>
        )}

        {/* Google Workspace Category */}
        <section aria-label="Google Workspace" className="space-y-1.5">
          <p className="px-2 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Google Workspace
          </p>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-[#141417]/70 overflow-hidden">
            {/* Gmail row */}
            <div className="px-3 py-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <ProviderLogo providerId="gmail" size={28} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-[#09090b] dark:text-[#fafafa] truncate">
                      Gmail
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        googleToken ? 'bg-[#09090b] dark:bg-[#fafafa]' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-[11px] text-zinc-500 truncate">{googleConnectedLabel}</p>
                  <p className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                    Attach recent inbox threads to prompt
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSummarizeGmail()}
                disabled={runningId === 'gmail'}
                className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#111113] text-[11px] font-medium text-[#09090b] dark:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 shrink-0 inline-flex items-center gap-1.5"
              >
                {runningId === 'gmail' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : googleToken ? (
                  'Read'
                ) : (
                  'Connect'
                )}
              </button>
            </div>

            {/* Google Drive / Docs / Sheets row */}
            <div className="px-3 py-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <ProviderLogo providerId="gdrive" size={28} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-[#09090b] dark:text-[#fafafa] truncate">
                      Google Drive
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        googleToken ? 'bg-[#09090b] dark:bg-[#fafafa]' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-[11px] text-zinc-500 truncate">{googleConnectedLabel}</p>
                  <p className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
                    Pick Docs, Sheets, or reference assets
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenDrivePicker();
                }}
                className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#111113] text-[11px] font-medium text-[#09090b] dark:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
              >
                Pick files
              </button>
            </div>
          </div>
        </section>

        {/* Project Connectors Category */}
        <section aria-label="Project connectors" className="space-y-1.5">
          <div className="px-2 flex items-center justify-between gap-2">
            <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              Project Connectors
            </p>
            {(connectors.length > 0 || customConnectors.length > 0) && (
              <span className="text-[10px] font-mono tabular-nums text-zinc-400">
                {connectors.length + customConnectors.length} connected
              </span>
            )}
          </div>

          {loading ? (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 px-3 py-4 flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Loading connected services…
            </div>
          ) : connectors.length === 0 && customConnectors.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 px-3.5 py-4 text-center space-y-1">
              <p className="text-xs font-medium text-[#09090b] dark:text-[#fafafa]">
                No project connectors yet
              </p>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                Connect GitHub, Vercel, Supabase, Notion, or a custom MCP server from Manage connected tools.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-[#141417]/70 overflow-hidden">
              {connectors.map((c) => {
                const checked = selectedConnectorIds.includes(c.id);
                const actionLabel = TOOL_ACTION_LABELS[c.provider];
                const accountSummary =
                  c.accountLabel || c.accountInfo.email || c.accountInfo.login || 'Connected';
                return (
                  <div key={c.id} className="px-3 py-2.5 space-y-2">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleId(c.id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
                        <ProviderLogo providerId={c.provider} size={28} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-[#09090b] dark:text-[#fafafa] truncate">
                              {c.label}
                            </span>
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#09090b] dark:bg-[#fafafa] shrink-0"
                              aria-hidden="true"
                            />
                          </div>
                          <p className="text-[11px] text-zinc-500 truncate">{accountSummary}</p>
                        </div>
                        <span
                          aria-label={checked ? 'Included in prompt' : 'Excluded from prompt'}
                          className={`w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                              : 'border-zinc-300 dark:border-zinc-600'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                      </button>
                    </div>
                    {actionLabel && (
                      <div className="flex items-center gap-1.5 pl-9 flex-wrap">
                        <button
                          type="button"
                          onClick={() => void handleRunServerTool(c)}
                          disabled={runningId === c.id}
                          title={actionLabel}
                          className="h-7 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#111113] text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                        >
                          {runningId === c.id ? 'Reading…' : 'Read'}
                        </button>
                        {WRITE_ACTION_LABELS[c.provider] && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              setActiveWriteConnector(c);
                            }}
                            title={`${WRITE_ACTION_LABELS[c.provider]} (asks confirmation)`}
                            className="h-7 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-800 text-[11px] font-medium hover:bg-zinc-200 dark:hover:bg-zinc-700"
                          >
                            {WRITE_ACTION_LABELS[c.provider]}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {customConnectors.map((cc) => {
                const checked = selectedConnectorIds.includes(cc.id);
                return (
                  <div key={cc.id} className="px-3 py-2.5 space-y-2">
                    <button
                      type="button"
                      onClick={() => toggleId(cc.id)}
                      className="w-full flex items-center gap-2.5 text-left"
                    >
                      <ProviderLogo providerId="custom" size={28} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium text-[#09090b] dark:text-[#fafafa] truncate">
                            {cc.name}
                          </span>
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[#09090b] dark:bg-[#fafafa] shrink-0"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="text-[11px] text-zinc-500 uppercase truncate">
                          {cc.kind} connector · Connected
                        </p>
                      </div>
                      <span
                        aria-label={checked ? 'Included in prompt' : 'Excluded from prompt'}
                        className={`w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                            : 'border-zinc-300 dark:border-zinc-600'
                        }`}
                      >
                        {checked && <Check className="w-2.5 h-2.5" />}
                      </span>
                    </button>
                    {cc.kind === 'mcp' && cc.tools.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pl-9">
                        {cc.tools.slice(0, 6).map((tName) => (
                          <button
                            key={tName}
                            type="button"
                            onClick={() => {
                              setError(null);
                              setMcpArgsText('{}');
                              setActiveMcp({ connector: cc, toolName: tName });
                            }}
                            className="h-6 px-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] font-mono text-[10px] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            Run {tName}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Footer */}
      <div
        className={`px-4 pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 shrink-0 ${
          isMobileSheet ? 'pb-[max(0.875rem,env(safe-area-inset-bottom))]' : 'pb-3'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onOpenIntegrations();
          }}
          className="w-full h-10 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#141417] text-xs font-medium text-[#09090b] dark:text-[#fafafa] inline-flex items-center justify-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <Settings2 className="w-3.5 h-3.5" />
          Manage connected tools
        </button>
      </div>
    </>
  );

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Select connected tools"
        title="Connected tools for this prompt"
        className={`h-8 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 transition-colors ${
          open || activeCount > 0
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

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          isMobileSheet ? (
            <div className="fixed inset-0 z-50 flex flex-col justify-end">
              <div
                aria-hidden="true"
                onClick={() => setOpen(false)}
                className="fixed inset-0 bg-black/60 backdrop-blur-[2px] aigo-fade-in"
              />
              <div
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label="Connected tools"
                data-connected-tools-panel="mobile-sheet"
                className="relative z-10 w-full max-h-[80dvh] rounded-t-[24px] border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-2xl flex flex-col aigo-sheet-up"
              >
                {panelInner}
              </div>
            </div>
          ) : (
            <div
              ref={panelRef}
              role="dialog"
              aria-modal="false"
              aria-label="Connected tools"
              data-connected-tools-panel="desktop-popover"
              style={{
                position: 'fixed',
                left: `${desktopPos.left}px`,
                bottom: `${desktopPos.bottom}px`,
                width: `${DESKTOP_PANEL_WIDTH}px`,
                maxHeight: `${desktopPos.maxHeight}px`,
              }}
              className="z-50 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-2xl flex flex-col overflow-hidden aigo-pop-in"
            >
              {panelInner}
            </div>
          ),
          document.body
        )}

      {activeWriteConnector && workspaceId && (
        <WriteActionModal
          workspaceId={workspaceId}
          connector={activeWriteConnector}
          onClose={() => setActiveWriteConnector(null)}
          onSuccess={(item) => onAttachToolContext(item)}
        />
      )}

      {activeMcp &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Run MCP tool ${activeMcp.toolName}`}
            className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 aigo-fade-in"
          >
            <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold truncate">{activeMcp.toolName}</h3>
                  <p className="text-[11px] text-zinc-500 truncate">
                    {activeMcp.connector.name} · MCP
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveMcp(null)}
                  aria-label="Close MCP tool prompt"
                  className="p-1 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {error && (
                <p className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 px-3 py-2 text-xs">
                  {error}
                </p>
              )}
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-500">Arguments (JSON)</span>
                <textarea
                  rows={4}
                  value={mcpArgsText}
                  onChange={(e) => setMcpArgsText(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent font-mono text-xs resize-none outline-none focus:border-[#09090b] dark:focus:border-[#fafafa]"
                />
              </label>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveMcp(null)}
                  className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={runningId === activeMcp.connector.id}
                  onClick={() => void handleRunMcpTool()}
                  className="h-8 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium disabled:opacity-50"
                >
                  {runningId === activeMcp.connector.id ? 'Running…' : 'Run & attach'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
