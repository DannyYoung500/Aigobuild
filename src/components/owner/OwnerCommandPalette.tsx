import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Building2,
  CreditCard,
  Download,
  FileText,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Lightbulb,
  Plug,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCog,
  Users,
} from 'lucide-react';
import type { OwnerDateRange, OwnerSection } from '../../ownerTypes';
import { apiRequest } from '../../services/apiClient';
import { downloadOwnerExport } from '../../services/ownerExport';

interface SearchResults {
  users: Array<{ uid: string; email: string; displayName: string }>;
  workspaces: Array<{ id: string; name: string }>;
  deployments: Array<{ id: string; projectName: string; status: string }>;
  integrations: Array<{ id: string; label: string; provider: string }>;
  auditLogs: Array<{ id: string; action: string; actorEmail: string }>;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: typeof LayoutDashboard;
  run: () => void;
}

const SECTION_LINKS: Array<{ id: OwnerSection; label: string; hint: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', hint: 'KPIs, readiness & anomalies', icon: LayoutDashboard },
  { id: 'recommendations', label: 'Advisor', hint: 'Recommendations & account health', icon: Lightbulb },
  { id: 'users', label: 'Users', hint: 'Accounts, quotas & notes', icon: Users },
  { id: 'workspaces', label: 'Workspaces', hint: 'Teams & memberships', icon: Building2 },
  { id: 'projects', label: 'Projects', hint: 'Firestore project directory', icon: FolderKanban },
  { id: 'ai-usage', label: 'AI Usage', hint: 'Requests, tokens & errors', icon: Sparkles },
  { id: 'deployments', label: 'Deployments', hint: 'Vercel & GitHub syncs', icon: Rocket },
  { id: 'integrations', label: 'Integrations', hint: 'Provider controls & MCP health', icon: Plug },
  { id: 'api-keys', label: 'API Keys & Webhooks', hint: 'Scoped keys & outgoing hooks', icon: KeyRound },
  { id: 'billing', label: 'Billing', hint: 'Plans, credits, Stripe & Paystack', icon: CreditCard },
  { id: 'roles', label: 'Roles & Permissions', hint: 'Staff RBAC & matrix', icon: UserCog },
  { id: 'support', label: 'Support & Incidents', hint: 'Cases & incident response', icon: LifeBuoy },
  { id: 'security', label: 'Security', hint: 'Allowlist & blocked attempts', icon: ShieldCheck },
  { id: 'audit-logs', label: 'Audit Logs', hint: 'Append-only action history', icon: FileText },
  { id: 'health', label: 'System Health', hint: 'Runtime & diagnostics', icon: Activity },
  { id: 'settings', label: 'Settings', hint: 'Maintenance, flags & banner', icon: Settings },
];

export function OwnerCommandPalette({
  open,
  onClose,
  onSelectSection,
  onDateRangeChange,
  onRefreshAll,
  onExitToStudio,
}: {
  open: boolean;
  onClose: () => void;
  onSelectSection: (s: OwnerSection) => void;
  onDateRangeChange: (r: OwnerDateRange) => void;
  onRefreshAll?: () => void;
  onExitToStudio: () => void;
}) {
  const [query, setQuery] = useState('');
  const [liveResults, setLiveResults] = useState<SearchResults | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setLiveResults(null);
      setActiveIndex(0);
      setExportErr(null);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setLiveResults(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void apiRequest<SearchResults>(`/api/owner/search?q=${encodeURIComponent(q)}`)
        .then((res) => setLiveResults(res))
        .catch(() => setLiveResults(null));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const staticItems: PaletteItem[] = [
      ...SECTION_LINKS.map((s) => ({
        id: `nav-${s.id}`,
        group: 'Navigate',
        label: s.label,
        hint: s.hint,
        icon: s.icon,
        run: () => {
          onSelectSection(s.id);
          onClose();
        },
      })),
      ...(['7d', '30d', '90d', 'all'] as OwnerDateRange[]).map((r) => ({
        id: `range-${r}`,
        group: 'Date Range',
        label: `Set range to ${r === 'all' ? 'All time' : r.toUpperCase()}`,
        hint: 'Updates overview & AI usage',
        icon: Activity,
        run: () => {
          onDateRangeChange(r);
          onClose();
        },
      })),
      {
        id: 'export-users',
        group: 'Quick Actions',
        label: 'Export users CSV',
        hint: 'Formula-safe export, audit-logged',
        icon: Download,
        run: () => {
          void downloadOwnerExport('/api/owner/export/users?format=csv', 'aigobuild-users.csv')
            .then(() => onClose())
            .catch((e) => setExportErr(e instanceof Error ? e.message : 'Export failed.'));
        },
      },
      {
        id: 'export-audit',
        group: 'Quick Actions',
        label: 'Export audit logs CSV',
        hint: 'Full action history',
        icon: Download,
        run: () => {
          void downloadOwnerExport('/api/owner/export/audit-logs?format=csv', 'aigobuild-audit-logs.csv')
            .then(() => onClose())
            .catch((e) => setExportErr(e instanceof Error ? e.message : 'Export failed.'));
        },
      },
      {
        id: 'export-diagnostics',
        group: 'Quick Actions',
        label: 'Download diagnostics JSON',
        hint: 'Secret-free health report',
        icon: Download,
        run: () => {
          void downloadOwnerExport('/api/owner/export/diagnostics', 'aigobuild-diagnostics.json')
            .then(() => onClose())
            .catch((e) => setExportErr(e instanceof Error ? e.message : 'Export failed.'));
        },
      },
      {
        id: 'export-readiness',
        group: 'Quick Actions',
        label: 'Export readiness report JSON',
        hint: 'Posture, recommendations & health',
        icon: Download,
        run: () => {
          void downloadOwnerExport('/api/owner/export/readiness', 'aigobuild-readiness-report.json')
            .then(() => onClose())
            .catch((e) => setExportErr(e instanceof Error ? e.message : 'Export failed.'));
        },
      },
      ...(onRefreshAll
        ? [
            {
              id: 'action-refresh',
              group: 'Quick Actions',
              label: 'Refresh platform metrics',
              hint: 'Reload overview & security alerts',
              icon: RefreshCw,
              run: () => {
                onRefreshAll();
                onClose();
              },
            },
          ]
        : []),
      {
        id: 'action-exit',
        group: 'Quick Actions',
        label: 'Back to AigoBuild Studio',
        hint: 'Exit owner control centre',
        icon: ArrowLeft,
        run: () => {
          onExitToStudio();
          onClose();
        },
      },
    ];

    const filteredStatic = q
      ? staticItems.filter(
          (i) =>
            i.label.toLowerCase().includes(q) ||
            (i.hint ?? '').toLowerCase().includes(q) ||
            i.group.toLowerCase().includes(q)
        )
      : staticItems;

    const dynamicItems: PaletteItem[] = [];
    if (liveResults) {
      for (const u of liveResults.users) {
        dynamicItems.push({
          id: `user-${u.uid}`,
          group: 'Users',
          label: u.displayName || u.email,
          hint: u.email,
          icon: Users,
          run: () => {
            onSelectSection('users');
            onClose();
          },
        });
      }
      for (const w of liveResults.workspaces) {
        dynamicItems.push({
          id: `ws-${w.id}`,
          group: 'Workspaces',
          label: w.name,
          hint: w.id,
          icon: Building2,
          run: () => {
            onSelectSection('workspaces');
            onClose();
          },
        });
      }
      for (const d of liveResults.deployments) {
        dynamicItems.push({
          id: `dep-${d.id}`,
          group: 'Deployments',
          label: d.projectName,
          hint: d.status,
          icon: Rocket,
          run: () => {
            onSelectSection('deployments');
            onClose();
          },
        });
      }
      for (const l of liveResults.auditLogs) {
        dynamicItems.push({
          id: `aud-${l.id}`,
          group: 'Audit Logs',
          label: l.action,
          hint: l.actorEmail,
          icon: FileText,
          run: () => {
            onSelectSection('audit-logs');
            onClose();
          },
        });
      }
    }

    return [...dynamicItems, ...filteredStatic];
  }, [query, liveResults, onClose, onDateRangeChange, onExitToStudio, onRefreshAll, onSelectSection]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, items.length]);

  if (!open) return null;

  const grouped = items.reduce<Record<string, Array<{ item: PaletteItem; index: number }>>>((acc, item, index) => {
    (acc[item.group] ||= []).push({ item, index });
    return acc;
  }, {});

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Owner command palette"
    >
      <button
        type="button"
        aria-label="Close command palette"
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
      />
      <div className="relative z-10 w-full max-w-xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 h-12 border-b border-zinc-200 dark:border-zinc-800">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((idx) => (items.length ? (idx + 1) % items.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((idx) => (items.length ? (idx - 1 + items.length) % items.length : 0));
              } else if (e.key === 'Enter' && items[activeIndex]) {
                e.preventDefault();
                items[activeIndex].run();
              }
            }}
            placeholder="Jump to a section, run an export, or search records…"
            className="flex-1 bg-transparent text-sm focus:outline-none placeholder:text-zinc-400"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-500">
            ESC
          </kbd>
        </div>

        {exportErr && (
          <div className="px-4 py-2 text-xs text-red-600 dark:text-red-400 border-b border-zinc-200 dark:border-zinc-800">
            {exportErr}
          </div>
        )}

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-3">
          {items.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">No matching commands or records.</p>
          ) : (
            Object.entries(grouped).map(([group, entries]) => (
              <div key={group} className="space-y-0.5">
                <p className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                  {group}
                </p>
                {entries.map(({ item, index }) => {
                  const Icon = item.icon;
                  const active = index === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => item.run()}
                      className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-3 text-left text-xs transition-colors ${
                        active
                          ? 'bg-zinc-100 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]'
                          : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Icon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="font-medium truncate">{item.label}</span>
                      </span>
                      {item.hint && (
                        <span className="text-[11px] text-zinc-400 truncate max-w-[45%]">{item.hint}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-[11px] text-zinc-400">
          <span>↑↓ Navigate · ↵ Open · Esc Close</span>
          <span className="font-mono">Owner Console</span>
        </div>
      </div>
    </div>
  );
}
