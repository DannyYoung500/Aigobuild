import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, CreditCard, RefreshCw } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AuthGatePanel } from '../components/AuthGatePanel';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';

interface BillingUsageSummary {
  totals: {
    aiRequests: number;
    builds: number;
    deployments: number;
    inputTokens: number;
    outputTokens: number;
  };
  limits: {
    maxConnectorsPerWorkspace: number;
    connectedConnectors: number;
    recordedEvents: number;
    externalQuotaNote: string;
  };
}

export function BillingPage() {
  const { user, activeWorkspaceId, activeWorkspace, projects, navigate } = useApp();
  const [usage, setUsage] = useState<BillingUsageSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const loadUsage = useCallback(async () => {
    if (!user || !activeWorkspaceId) return;
    setLoading(true);
    try {
      const data = await apiRequest<BillingUsageSummary>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/analytics`
      );
      setUsage(data);
    } catch {
      setUsage(null);
    } finally {
      setLoading(false);
    }
  }, [user, activeWorkspaceId]);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  const totalTokens = (usage?.totals.inputTokens ?? 0) + (usage?.totals.outputTokens ?? 0);

  return (
    <AppShell
      title="Billing"
      subtitle="Transparent workspace plan overview and real recorded consumption. Connect Stripe in Integrations to manage customer payments and subscriptions."
      actions={
        user && (
          <button
            type="button"
            onClick={() => void loadUsage()}
            disabled={loading}
            className="h-9 px-3.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141417] text-xs font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )
      }
    >
      {!user ? (
        <AuthGatePanel
          title="Sign in to view billing & usage"
          description="View your active workspace usage summary, connected provider billing notes, and available studio features."
        />
      ) : (
        <div className="space-y-6">
          {/* Active workspace plan card */}
          <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-zinc-500" />
                <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                  {activeWorkspace?.name ?? 'Personal Workspace'}
                </span>
              </div>
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                Self-Hosted / BYO Keys
              </h2>
              <p className="text-xs text-zinc-500 max-w-lg leading-relaxed">
                No subscription fee is charged inside this preview studio. External AI, database, and deployment usage is billed directly by your connected provider accounts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/integrations')}
              className="h-10 px-4 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center"
            >
              Manage Stripe &amp; keys
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </section>

          {/* Recorded consumption */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Projects', value: projects.length },
              { label: 'AI Requests', value: usage?.totals.aiRequests ?? 0 },
              { label: 'Deployments', value: usage?.totals.deployments ?? 0 },
              { label: 'Recorded Tokens', value: totalTokens.toLocaleString() },
            ].map((item) => (
              <div
                key={item.label}
                className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 space-y-1"
              >
                <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                  {item.label}
                </p>
                <p className="font-display text-2xl font-semibold tabular-nums">
                  {loading && !usage ? '—' : item.value}
                </p>
              </div>
            ))}
          </section>

          {/* Included capabilities */}
          <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold tracking-tight">
              Included studio capabilities
            </h3>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              {[
                'Plan and Build AI workspace modes',
                'Live preview & integrated code editor',
                'Supabase database schema & CRUD manager',
                'Vercel deployment & GitHub repository sync',
                'Encrypted server-side connector storage',
                'Multi-workspace RBAC collaboration',
              ].map((feat) => (
                <div key={feat} className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-zinc-500 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              {usage?.limits.externalQuotaNote ??
                'Gemini, OpenAI, Supabase, Vercel, and Stripe bill usage directly through your own provider accounts.'}
            </p>
          </section>
        </div>
      )}
    </AppShell>
  );
}
