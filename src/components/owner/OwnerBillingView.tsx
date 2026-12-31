import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { RichSelect } from '../RichSelect';
import {
  formatBillingMoney,
  type BillingCoupon,
  type BillingCreditPackage,
  type BillingPlan,
  type BillingProviderPublicInfo,
  type BillingSettings,
  type BillingSubscription,
  type BillingTransaction,
  type OwnerBillingOverviewResponse,
  type PaymentProviderId,
} from '../../billingTypes';
import type { ModelTier } from '../../billingTypes';
import { supabase } from '../../lib/supabase';
import { apiRequest } from '../../services/apiClient';
import { displayBrandLabel, ProviderLogo } from '../ProviderLogo';
import { MonochromeAreaChart } from './OwnerCharts';
import { OwnerCreditRulesPanel } from './OwnerCreditRulesPanel';

type TabId = 'revenue' | 'plans' | 'rules' | 'credits' | 'coupons' | 'subscriptions' | 'providers' | 'settings';

const AVAILABLE_MODELS = [
  'auto',
  'llama-3.3-70b-versatile',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'llama-3.1-8b-instant',
  'gemini-helium',
  'gpt-4o-mini',
  'claude-3-5-sonnet-latest',
];

function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  return (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2);
}

function inputToCents(val: string): number | null {
  const t = val.trim();
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

function makeEmptyPlan(): Partial<BillingPlan> {
  return {
    name: '',
    slug: '',
    description: '',
    sortOrder: 0,
    isFree: false,
    isCustomPricing: false,
    isPopular: false,
    published: false,
    archived: false,
    checkoutEnabled: false,
    currency: 'USD',
    priceMonthlyCents: null,
    priceAnnualCents: null,
    promoPriceMonthlyCents: null,
    promoPriceAnnualCents: null,
    promoLabel: null,
    promoEndsAt: null,
    trialDays: 0,
    allowUpgrade: true,
    allowDowngrade: true,
    allowedModels: ['gemini-helium'],
    ctaLabel: 'Get started',
    badgeLabel: null,
    gracePeriodDays: 7,
    downgradeTiming: 'period_end',
    upgradeTiming: 'immediate',
    features: [],
    entitlements: {
      monthlyAiCredits: null,
      dailyAiLimit: null,
      maxProjects: null,
      storageLimitMb: null,
      aiGenerationLimit: null,
      imageGenerationLimit: null,
      maxTeamMembers: 1,
      creditsPerBuild: 2,
      creditsPerChat: 1,
      creditsPerImage: 2,
      creditExpirationDays: null,
      resetSchedule: 'monthly',
      priorityProcessing: false,
      customIntegrations: false,
    },
  };
}

export function OwnerBillingView() {
  const [tab, setTab] = useState<TabId>('revenue');
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [overview, setOverview] = useState<OwnerBillingOverviewResponse | null>(null);
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [creditPackages, setCreditPackages] = useState<BillingCreditPackage[]>([]);
  const [coupons, setCoupons] = useState<BillingCoupon[]>([]);
  const [subs, setSubs] = useState<Array<BillingSubscription & { customerEmail?: string }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; provider: string; eventType: string; externalEventId: string; createdAt: number }>>([]);
  const [providers, setProviders] = useState<BillingProviderPublicInfo[]>([]);
  const [settings, setSettings] = useState<BillingSettings | null>(null);

  // Editors
  const [editingPlan, setEditingPlan] = useState<Partial<BillingPlan> | null>(null);
  const [monthlyPriceInput, setMonthlyPriceInput] = useState('');
  const [annualPriceInput, setAnnualPriceInput] = useState('');
  const [promoMonthlyInput, setPromoMonthlyInput] = useState('');
  const [promoAnnualInput, setPromoAnnualInput] = useState('');
  const [newFeatureLabel, setNewFeatureLabel] = useState('');

  const [newPkg, setNewPkg] = useState({ name: '', description: '', credits: '100', price: '', currency: 'USD', expirationDays: '' });
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    description: '',
    discountType: 'percentage' as 'percentage' | 'fixed',
    discountValue: '20',
    currency: 'USD',
    duration: 'once' as 'once' | 'recurring',
    maxRedemptions: '',
    expiresAt: '',
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [grantState, setGrantState] = useState<{ subId: string; amount: string } | null>(null);

  const notify = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => setFeedback((cur) => (cur?.text === text ? null : cur)), 5000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, pl, cp, pk, sb, pv, st] = await Promise.all([
        apiRequest<OwnerBillingOverviewResponse>(`/api/owner/billing/overview?range=${range}`),
        apiRequest<{ plans: BillingPlan[] }>('/api/owner/billing/plans'),
        apiRequest<{ coupons: BillingCoupon[] }>('/api/owner/billing/coupons'),
        apiRequest<{ creditPackages: BillingCreditPackage[] }>('/api/owner/billing/credit-packages'),
        apiRequest<{
          subscriptions: Array<BillingSubscription & { customerEmail?: string }>;
          events: Array<{ id: string; provider: string; eventType: string; externalEventId: string; createdAt: number }>;
        }>('/api/owner/billing/subscriptions'),
        apiRequest<{ providers: BillingProviderPublicInfo[] }>('/api/owner/billing/providers'),
        apiRequest<{ settings: BillingSettings }>('/api/owner/billing/settings'),
      ]);
      setOverview(ov);
      setPlans(pl.plans);
      setCoupons(cp.coupons);
      setCreditPackages(pk.creditPackages);
      setSubs(sb.subscriptions);
      setEvents(sb.events ?? []);
      setProviders(pv.providers);
      setSettings(st.settings);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to load owner billing console.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openPlanEditor = (plan?: BillingPlan) => {
    const base = plan ? JSON.parse(JSON.stringify(plan)) as BillingPlan : makeEmptyPlan();
    setEditingPlan(base);
    setMonthlyPriceInput(centsToInput(base.priceMonthlyCents));
    setAnnualPriceInput(centsToInput(base.priceAnnualCents));
    setPromoMonthlyInput(centsToInput(base.promoPriceMonthlyCents));
    setPromoAnnualInput(centsToInput(base.promoPriceAnnualCents));
    setNewFeatureLabel('');
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan?.name?.trim()) return;
    const payload = {
      ...editingPlan,
      priceMonthlyCents: editingPlan.isFree ? 0 : inputToCents(monthlyPriceInput),
      priceAnnualCents: editingPlan.isFree ? 0 : inputToCents(annualPriceInput),
      promoPriceMonthlyCents: inputToCents(promoMonthlyInput),
      promoPriceAnnualCents: inputToCents(promoAnnualInput),
    };
    try {
      if (editingPlan.id) {
        await apiRequest(`/api/owner/billing/plans/${encodeURIComponent(editingPlan.id)}`, {
          method: 'PATCH',
          body: payload,
        });
        notify('ok', `Updated plan "${editingPlan.name}".`);
      } else {
        await apiRequest('/api/owner/billing/plans', {
          method: 'POST',
          body: payload,
        });
        notify('ok', `Created plan "${editingPlan.name}".`);
      }
      setEditingPlan(null);
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save plan.');
    }
  };

  const handleSeedStructure = async () => {
    try {
      await apiRequest('/api/owner/billing/plans/seed-structure', { method: 'POST' });
      notify('ok', 'Starter draft plan structure added. Set prices and publish when ready.');
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to seed draft plans.');
    }
  };

  const handleTogglePublish = async (plan: BillingPlan) => {
    try {
      await apiRequest(`/api/owner/billing/plans/${encodeURIComponent(plan.id)}`, {
        method: 'PATCH',
        body: { published: !plan.published },
      });
      notify('ok', `${plan.name} is now ${!plan.published ? 'published' : 'unpublished'}.`);
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to toggle publish state.');
    }
  };

  const handleDeletePlan = async (plan: BillingPlan) => {
    try {
      const res = await apiRequest<{ status: string }>(`/api/owner/billing/plans/${encodeURIComponent(plan.id)}`, {
        method: 'DELETE',
      });
      notify('ok', res.status === 'archived' ? `${plan.name} archived (has active subscribers).` : `${plan.name} deleted.`);
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to delete plan.');
    }
  };

  const handleCreateCreditPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceCents = inputToCents(newPkg.price);
    if (priceCents === null) {
      notify('err', 'Enter a valid price.');
      return;
    }
    try {
      await apiRequest('/api/owner/billing/credit-packages', {
        method: 'POST',
        body: {
          name: newPkg.name,
          description: newPkg.description,
          credits: Math.max(1, Number(newPkg.credits) || 1),
          priceCents,
          currency: newPkg.currency.toUpperCase(),
          expirationDays: newPkg.expirationDays ? Number(newPkg.expirationDays) : null,
          active: true,
        },
      });
      setNewPkg({ name: '', description: '', credits: '100', price: '', currency: settings?.defaultCurrency || 'USD', expirationDays: '' });
      notify('ok', 'Credit package created.');
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to create credit package.');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawVal = Number(newCoupon.discountValue);
    if (!Number.isFinite(rawVal) || rawVal <= 0) {
      notify('err', 'Enter a valid positive discount value.');
      return;
    }
    const discountValue = newCoupon.discountType === 'fixed' ? Math.round(rawVal * 100) : Math.round(rawVal);
    try {
      await apiRequest('/api/owner/billing/coupons', {
        method: 'POST',
        body: {
          code: newCoupon.code.trim().toUpperCase(),
          description: newCoupon.description,
          discountType: newCoupon.discountType,
          discountValue,
          currency: newCoupon.currency.toUpperCase(),
          duration: newCoupon.duration,
          maxRedemptions: newCoupon.maxRedemptions ? Number(newCoupon.maxRedemptions) : null,
          expiresAt: newCoupon.expiresAt ? new Date(newCoupon.expiresAt).getTime() : null,
          active: true,
        },
      });
      setNewCoupon({
        code: '',
        description: '',
        discountType: 'percentage',
        discountValue: '20',
        currency: settings?.defaultCurrency || 'USD',
        duration: 'once',
        maxRedemptions: '',
        expiresAt: '',
      });
      notify('ok', 'Coupon created.');
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to create coupon.');
    }
  };

  const handleRefund = async (tx: BillingTransaction) => {
    try {
      await apiRequest(`/api/owner/billing/transactions/${encodeURIComponent(tx.id)}/refund`, {
        method: 'POST',
        body: { reason: 'Refund recorded from Owner Billing console' },
      });
      notify('ok', `Refund recorded for ${tx.providerReference}.`);
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to record refund.');
    }
  };

  const handleExportCsv = async () => {
    try {
      if (!supabase) throw new Error('Authentication is not configured.');
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Not authenticated.');
      const res = await fetch('/api/owner/billing/export', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'aigobuild-billing-transactions.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to export transactions.');
    }
  };

  const handleUpdateProvider = async (p: PaymentProviderId, patch: Partial<BillingProviderPublicInfo>) => {
    try {
      await apiRequest(`/api/owner/billing/providers/${p}`, {
        method: 'PATCH',
        body: patch,
      });
      notify('ok', `${p === 'stripe' ? 'Stripe' : 'Paystack'} settings updated.`);
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to update provider settings.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      await apiRequest('/api/owner/billing/settings', {
        method: 'PATCH',
        body: settings,
      });
      notify('ok', 'Global billing settings saved.');
      await loadAll();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to save settings.');
    }
  };

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'revenue', label: 'Revenue' },
    { id: 'plans', label: `Plans (${plans.length})` },
    { id: 'rules', label: 'Credit Rules' },
    { id: 'credits', label: 'Credits & Usage' },
    { id: 'coupons', label: `Coupons (${coupons.length})` },
    { id: 'subscriptions', label: `Subscriptions (${subs.length})` },
    { id: 'providers', label: 'Providers' },
    { id: 'settings', label: 'Settings' },
  ];

  const currency = overview?.currency || settings?.defaultCurrency || 'USD';

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#09090b] dark:text-[#fafafa]">
            Billing, Pricing &amp; Subscriptions
          </h2>
          <p className="text-xs text-zinc-500 mt-1 flex flex-wrap items-center gap-1.5">
            <span>Control live plans, credits, coupons,</span>
            <ProviderLogo providerId="stripe" size={12} bare />
            <span>Stripe /</span>
            <ProviderLogo providerId="paystack" size={12} bare />
            <span>Paystack settings, and revenue reporting.</span>
            {overview && !overview.supabaseConfigured && (
              <span className="inline-flex items-center gap-1 text-zinc-400">
                (<ProviderLogo providerId="supabase" size={12} bare /> Server store active — configure Supabase keys to sync.)
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium hover:border-zinc-400 dark:hover:border-zinc-600"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium hover:border-zinc-400 dark:hover:border-zinc-600 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
            feedback.kind === 'err'
              ? 'border-zinc-500 bg-zinc-100 dark:bg-zinc-900 text-[#09090b] dark:text-[#fafafa]'
              : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#111113] text-zinc-700 dark:text-zinc-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex overflow-x-auto gap-1 border-b border-zinc-200 dark:border-zinc-800 pb-px">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
              tab === t.id
                ? 'border-[#09090b] dark:border-[#fafafa] text-[#09090b] dark:text-[#fafafa]'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: REVENUE */}
      {tab === 'revenue' && overview && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-xs text-zinc-500">
              All metrics are computed strictly from recorded transactions and subscriptions.
            </p>
            <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5">
              {(['7d', '30d', '90d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium uppercase ${
                    range === r
                      ? 'bg-[#09090b] text-[#fafafa] dark:bg-[#fafafa] dark:text-[#09090b]'
                      : 'text-zinc-500'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[
              { label: 'Net Revenue', value: formatBillingMoney(overview.metrics.totalRevenueCents, currency) },
              { label: 'MRR', value: formatBillingMoney(overview.metrics.mrrCents, currency) },
              { label: 'ARR', value: formatBillingMoney(overview.metrics.arrCents, currency) },
              { label: 'Active Subscriptions', value: overview.metrics.activeSubscriptions.toLocaleString() },
              { label: 'New Subscribers', value: overview.metrics.newSubscribers.toLocaleString() },
              { label: 'Canceled', value: overview.metrics.canceledSubscriptions.toLocaleString() },
              { label: 'Failed Payments', value: overview.metrics.failedPayments.toLocaleString() },
              { label: 'Refund Totals', value: formatBillingMoney(overview.metrics.refundTotalsCents, currency) },
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4"
              >
                <p className="text-[11px] text-zinc-500 uppercase tracking-[0.12em]">{k.label}</p>
                <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#09090b] dark:text-[#fafafa]">
                  {k.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5">
            <h3 className="text-sm font-medium mb-3">Subscriber Growth</h3>
            <MonochromeAreaChart
              data={overview.growthSeries}
              primaryLabel="New subscriptions"
              emptyMessage="No subscription events recorded in this period."
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5">
              <h3 className="text-sm font-medium mb-3">Revenue by Plan</h3>
              {overview.revenueByPlan.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">No plan revenue recorded yet.</p>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2">Plan</th>
                      <th className="py-2 text-right">Active</th>
                      <th className="py-2 text-right">Tx</th>
                      <th className="py-2 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/70">
                    {overview.revenueByPlan.map((r) => (
                      <tr key={r.planId}>
                        <td className="py-2 font-medium">{r.planName}</td>
                        <td className="py-2 text-right font-mono">{r.activeSubscribers}</td>
                        <td className="py-2 text-right font-mono">{r.transactions}</td>
                        <td className="py-2 text-right font-mono">
                          {formatBillingMoney(r.revenueCents, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5">
              <h3 className="text-sm font-medium mb-3">Payment Provider Breakdown</h3>
              {overview.providerBreakdown.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">No provider transactions yet.</p>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2">Provider</th>
                      <th className="py-2 text-right">Paid</th>
                      <th className="py-2 text-right">Failed</th>
                      <th className="py-2 text-right">Net Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/70">
                    {overview.providerBreakdown.map((r) => (
                      <tr key={r.provider}>
                        <td className="py-2 capitalize font-medium">
                          <span className="inline-flex items-center gap-2">
                            <ProviderLogo providerId={r.provider} size={14} bare />
                            {r.provider}
                          </span>
                        </td>
                        <td className="py-2 text-right font-mono">{r.transactions}</td>
                        <td className="py-2 text-right font-mono">{r.failed}</td>
                        <td className="py-2 text-right font-mono">
                          {formatBillingMoney(r.revenueCents, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5">
            <h3 className="text-sm font-medium mb-3">Recent Transactions</h3>
            {overview.recentTransactions.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No payment transactions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left min-w-[640px]">
                  <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-3">Reference</th>
                      <th className="py-2 pr-3">Provider</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
                      <th className="py-2 pr-3 text-right">Refunded</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/70">
                    {overview.recentTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2 pr-3 font-mono">{tx.providerReference}</td>
                        <td className="py-2 pr-3 capitalize">
                          <span className="inline-flex items-center gap-1.5">
                            <ProviderLogo providerId={tx.provider} size={13} bare />
                            {tx.provider}
                          </span>
                        </td>
                        <td className="py-2 pr-3 capitalize">{tx.status.replace('_', ' ')}</td>
                        <td className="py-2 pr-3 text-right font-mono">
                          {formatBillingMoney(tx.amountCents, tx.currency)}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono">
                          {formatBillingMoney(tx.refundedCents, tx.currency)}
                        </td>
                        <td className="py-2 text-right">
                          {(tx.status === 'succeeded' || tx.status === 'partially_refunded') && (
                            <button
                              type="button"
                              onClick={() => void handleRefund(tx)}
                              className="text-[11px] underline text-zinc-500 hover:text-[#fafafa]"
                            >
                              Record Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PLANS */}
      {tab === 'plans' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-zinc-500">
              Only published, non-archived plans appear on <span className="font-mono">/pricing</span>. Changes reflect immediately.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSeedStructure()}
                className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:border-zinc-500"
              >
                Load Starter Structure
              </button>
              <button
                type="button"
                onClick={() => openPlanEditor()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#09090b] text-[#fafafa] dark:bg-[#fafafa] dark:text-[#09090b] text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                New Plan
              </button>
            </div>
          </div>

          {plans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center space-y-3">
              <p className="text-sm font-medium">No subscription plans created yet</p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Click &ldquo;Load Starter Structure&rdquo; to generate editable Free, Starter, Pro, Business, and Enterprise drafts without invented prices.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-base">{p.name}</h3>
                        <p className="text-[11px] font-mono text-zinc-500">/{p.slug}</p>
                      </div>
                      <span className="text-[10px] uppercase tracking-[0.12em] px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
                        {p.archived ? 'Archived' : p.published ? 'Published' : 'Draft'}
                      </span>
                      <span className={`text-[10px] uppercase tracking-[0.12em] px-2 py-0.5 rounded border ${p.checkoutEnabled ? 'border-emerald-500/40 text-emerald-500' : 'border-zinc-300 dark:border-zinc-700 text-zinc-500'}`}>
                        {p.isFree ? 'Free · no checkout' : p.checkoutEnabled ? 'Checkout enabled' : 'Checkout disabled'}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-zinc-500">{p.description}</p>
                    <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-800/70 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-zinc-500 block">Monthly</span>
                        <span className="font-mono font-medium">
                          {p.isCustomPricing
                            ? 'Custom'
                            : p.isFree
                            ? formatBillingMoney(0, p.currency)
                            : p.priceMonthlyCents !== null
                            ? formatBillingMoney(p.priceMonthlyCents, p.currency)
                            : 'Unset'}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">Annual</span>
                        <span className="font-mono font-medium">
                          {p.isCustomPricing
                            ? 'Custom'
                            : p.isFree
                            ? formatBillingMoney(0, p.currency)
                            : p.priceAnnualCents !== null
                            ? formatBillingMoney(p.priceAnnualCents, p.currency)
                            : 'Unset'}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {p.allowedModels.map((m) => (
                        <span key={m} className="inline-flex items-center gap-1 rounded border border-zinc-200 dark:border-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-500">
                          <ProviderLogo providerId={m} size={11} bare />
                          <span>{displayBrandLabel(m)}</span>
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] text-zinc-500">
                      Credits: {p.entitlements.monthlyAiCredits ?? 'Unlimited'} · Features: {p.features.length}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800/70">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openPlanEditor(p)}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs hover:border-zinc-500"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTogglePublish(p)}
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs hover:border-zinc-500"
                      >
                        {p.published ? 'Unpublish' : 'Publish'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeletePlan(p)}
                      aria-label={`Delete ${p.name}`}
                      className="p-1.5 text-zinc-500 hover:text-[#fafafa]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CREDITS & USAGE */}
      {tab === 'credits' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleCreateCreditPackage}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold">Create Credit Package</h3>
            <input
              type="text"
              required
              value={newPkg.name}
              onChange={(e) => setNewPkg({ ...newPkg, name: e.target.value })}
              placeholder="Package name (e.g. Booster Pack)"
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={newPkg.description}
              onChange={(e) => setNewPkg({ ...newPkg, description: e.target.value })}
              placeholder="Short description"
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                required
                min={1}
                value={newPkg.credits}
                onChange={(e) => setNewPkg({ ...newPkg, credits: e.target.value })}
                placeholder="Credits"
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs font-mono"
              />
              <input
                type="number"
                required
                step="0.01"
                min={0}
                value={newPkg.price}
                onChange={(e) => setNewPkg({ ...newPkg, price: e.target.value })}
                placeholder="Price"
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                maxLength={3}
                value={newPkg.currency}
                onChange={(e) => setNewPkg({ ...newPkg, currency: e.target.value.toUpperCase() })}
                placeholder="USD"
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs font-mono"
              />
            </div>
            <input
              type="number"
              min={1}
              value={newPkg.expirationDays}
              onChange={(e) => setNewPkg({ ...newPkg, expirationDays: e.target.value })}
              placeholder="Expiration days (optional)"
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#09090b] text-[#fafafa] dark:bg-[#fafafa] dark:text-[#09090b] text-xs font-medium"
            >
              Add Credit Package
            </button>
          </form>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Configured Credit Packages</h3>
            {creditPackages.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No add-on credit packages configured.</p>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800/70">
                {creditPackages.map((pkg) => (
                  <div key={pkg.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-medium">{pkg.name}</p>
                      <p className="text-zinc-500 font-mono">
                        {pkg.credits} credits · {formatBillingMoney(pkg.priceCents, pkg.currency)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/owner/billing/credit-packages/${encodeURIComponent(pkg.id)}`, {
                          method: 'DELETE',
                        });
                        await loadAll();
                      }}
                      className="text-zinc-500 hover:text-[#fafafa]"
                      aria-label={`Delete ${pkg.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: COUPONS */}
      {tab === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleCreateCoupon}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold">Create Coupon / Promotion</h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={newCoupon.code}
                onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                placeholder="CODE (e.g. LAUNCH20)"
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs font-mono"
              />
              <RichSelect
                ariaLabel="Coupon discount type"
                value={newCoupon.discountType}
                onChange={(val) => setNewCoupon({ ...newCoupon, discountType: val as 'percentage' | 'fixed' })}
                size="sm"
                triggerClassName="w-full border-zinc-300 dark:border-zinc-700 bg-[#111113]"
                options={[
                  { value: 'percentage', label: 'Percentage (%)' },
                  { value: 'fixed', label: 'Fixed amount' },
                ]}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={newCoupon.discountValue}
                onChange={(e) => setNewCoupon({ ...newCoupon, discountValue: e.target.value })}
                placeholder={newCoupon.discountType === 'percentage' ? 'Percent' : 'Amount'}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                maxLength={3}
                value={newCoupon.currency}
                onChange={(e) => setNewCoupon({ ...newCoupon, currency: e.target.value.toUpperCase() })}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs font-mono"
              />
              <RichSelect
                ariaLabel="Coupon duration"
                value={newCoupon.duration}
                onChange={(val) => setNewCoupon({ ...newCoupon, duration: val as 'once' | 'recurring' })}
                size="sm"
                triggerClassName="w-full border-zinc-300 dark:border-zinc-700 bg-[#111113]"
                options={[
                  { value: 'once', label: 'One-time' },
                  { value: 'recurring', label: 'Recurring' },
                ]}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={newCoupon.maxRedemptions}
                onChange={(e) => setNewCoupon({ ...newCoupon, maxRedemptions: e.target.value })}
                placeholder="Max uses (optional)"
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs font-mono"
              />
              <input
                type="date"
                value={newCoupon.expiresAt}
                onChange={(e) => setNewCoupon({ ...newCoupon, expiresAt: e.target.value })}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              value={newCoupon.description}
              onChange={(e) => setNewCoupon({ ...newCoupon, description: e.target.value })}
              placeholder="Internal description"
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#09090b] text-[#fafafa] dark:bg-[#fafafa] dark:text-[#09090b] text-xs font-medium"
            >
              Create Coupon
            </button>
          </form>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Active &amp; Archived Coupons</h3>
            {coupons.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No coupons created yet.</p>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800/70">
                {coupons.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-mono font-semibold">{c.code}</p>
                      <p className="text-zinc-500">
                        {c.discountType === 'percentage'
                          ? `${c.discountValue}% off`
                          : `${formatBillingMoney(c.discountValue, c.currency)} off`}{' '}
                        · {c.redemptionsCount}
                        {c.maxRedemptions ? `/${c.maxRedemptions}` : ''} used · {c.duration}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/owner/billing/coupons/${encodeURIComponent(c.id)}`, {
                            method: 'PATCH',
                            body: { active: !c.active },
                          });
                          await loadAll();
                        }}
                        className="px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 text-[11px]"
                      >
                        {c.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/owner/billing/coupons/${encodeURIComponent(c.id)}`, {
                            method: 'DELETE',
                          });
                          await loadAll();
                        }}
                        aria-label={`Delete ${c.code}`}
                        className="text-zinc-500 hover:text-[#fafafa]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: SUBSCRIPTIONS */}
      {tab === 'subscriptions' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5">
            <h3 className="text-sm font-semibold mb-3">Customer Subscriptions</h3>
            {subs.length === 0 ? (
              <p className="text-xs text-zinc-500 py-8 text-center">No customer subscriptions yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left min-w-[680px]">
                  <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3">Provider</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Admin Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/70">
                    {subs.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 pr-3">{s.customerEmail || s.userId}</td>
                        <td className="py-2.5 pr-3 font-medium">{s.planName}</td>
                        <td className="py-2.5 pr-3 capitalize">
                          <span className="inline-flex items-center gap-1.5">
                            <ProviderLogo providerId={s.provider} size={13} bare />
                            {s.provider}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <RichSelect
                            ariaLabel="Subscription status"
                            value={s.status}
                            onChange={async (val) => {
                              await apiRequest(`/api/owner/billing/subscriptions/${encodeURIComponent(s.id)}`, {
                                method: 'PATCH',
                                body: { status: val },
                              });
                              await loadAll();
                            }}
                            size="xs"
                            align="right"
                            triggerClassName="border-zinc-300 dark:border-zinc-700 bg-[#111113] min-w-[116px]"
                            options={['incomplete', 'trialing', 'active', 'past_due', 'grace_period', 'canceled', 'expired'].map(
                              (st) => ({ value: st, label: st })
                            )}
                          />
                        </td>
                        <td className="py-2.5 text-right">
                          {grantState?.subId === s.id ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                value={grantState.amount}
                                onChange={(e) => setGrantState({ subId: s.id, amount: e.target.value })}
                                className="w-16 rounded border border-zinc-700 bg-transparent px-1.5 py-0.5 text-[11px] font-mono"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/api/owner/billing/subscriptions/${encodeURIComponent(s.id)}`, {
                                    method: 'PATCH',
                                    body: { grantCredits: Number(grantState.amount) || 0 },
                                  });
                                  setGrantState(null);
                                  notify('ok', 'Bonus credits granted.');
                                }}
                                className="px-2 py-0.5 rounded bg-[#fafafa] text-[#09090b] text-[11px]"
                              >
                                Add
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setGrantState({ subId: s.id, amount: '50' })}
                              className="text-[11px] underline text-zinc-400 hover:text-[#fafafa]"
                            >
                              Grant Credits
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5">
            <h3 className="text-sm font-semibold mb-3">Recent Verified Webhook Events</h3>
            {events.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No webhook events received yet.</p>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800/70 max-h-60 overflow-y-auto text-xs">
                {events.map((ev) => (
                  <div key={ev.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <ProviderLogo providerId={ev.provider} size={13} bare />
                      <span className="uppercase text-[10px] text-zinc-500">{ev.provider}</span>
                      <span className="font-mono">{ev.eventType}</span>
                    </div>
                    <span className="text-zinc-500 font-mono text-[11px]">
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: PROVIDERS */}
      {tab === 'providers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {providers.map((p) => (
            <div
              key={p.provider}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <ProviderLogo providerId={p.provider} size={40} />
                  <div>
                    <h3 className="text-base font-semibold capitalize">
                      {p.provider === 'stripe' ? 'Stripe (International)' : 'Paystack (Nigeria / Africa)'}
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {p.readyForCheckout ? 'Enabled & secret configured' : 'Awaiting enablement or server secret'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleUpdateProvider(p.provider, { enabled: !p.enabled })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    p.enabled
                      ? 'bg-[#fafafa] text-[#09090b]'
                      : 'border border-zinc-300 dark:border-zinc-700 text-zinc-400'
                  }`}
                >
                  {p.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-zinc-500 block">Mode</span>
                  <RichSelect
                    ariaLabel="Gateway mode"
                    value={p.mode}
                    onChange={(val) => void handleUpdateProvider(p.provider, { mode: val as 'test' | 'live' })}
                    size="sm"
                    triggerClassName="w-full border-zinc-300 dark:border-zinc-700 bg-[#0d0d10]"
                    options={[
                      { value: 'test', label: 'Test mode', statusDot: 'muted' },
                      { value: 'live', label: 'Live mode', statusDot: 'online' },
                    ]}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500 block">Default Currency</span>
                  <input
                    type="text"
                    maxLength={3}
                    defaultValue={p.currency}
                    onBlur={(e) => void handleUpdateProvider(p.provider, { currency: e.target.value.toUpperCase() })}
                    className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-2 font-mono"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="text-zinc-500 block">
                  Public Key only (never enter secret keys here)
                </span>
                <input
                  type="text"
                  defaultValue={p.publicKey}
                  placeholder={p.provider === 'stripe' ? 'pk_test_… / pk_live_…' : 'pk_test_… / pk_live_…'}
                  onBlur={(e) => void handleUpdateProvider(p.provider, { publicKey: e.target.value.trim() })}
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-2 font-mono"
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="text-zinc-500 block">Supported Countries (comma-separated ISO codes)</span>
                <input
                  type="text"
                  defaultValue={p.supportedCountries.join(', ')}
                  onBlur={(e) =>
                    void handleUpdateProvider(p.provider, {
                      supportedCountries: e.target.value
                        .split(',')
                        .map((x) => x.trim().toUpperCase())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-2.5 py-2 font-mono"
                />
              </label>

              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] p-3 space-y-2 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-zinc-500">
                    {p.provider === 'stripe' ? 'STRIPE_SECRET_KEY' : 'PAYSTACK_SECRET_KEY'}
                  </span>
                  <span className="font-mono">{p.secretConfigured ? 'Configured' : 'Missing in env'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">
                    {p.provider === 'stripe' ? 'STRIPE_WEBHOOK_SECRET' : 'PAYSTACK_WEBHOOK_SECRET'}
                  </span>
                  <span className="font-mono">{p.webhookSecretConfigured ? 'Configured' : 'Missing in env'}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <span className="font-mono truncate text-zinc-400">{p.webhookUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (p.webhookUrl) {
                        void navigator.clipboard.writeText(p.webhookUrl);
                        setCopiedId(p.provider);
                        setTimeout(() => setCopiedId(null), 1500);
                      }
                    }}
                    className="shrink-0 p-1 text-zinc-400 hover:text-[#fafafa]"
                    aria-label="Copy webhook URL"
                  >
                    {copiedId === p.provider ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB: CREDIT POLICY RULES */}
      {tab === 'rules' && <OwnerCreditRulesPanel onSeeded={() => void loadAll()} />}

      {/* TAB 7: SETTINGS */}
      {tab === 'settings' && settings && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-6 space-y-5 max-w-3xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-500 block">Default Currency</span>
              <input
                type="text"
                maxLength={3}
                value={settings.defaultCurrency}
                onChange={(e) => setSettings({ ...settings, defaultCurrency: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Invoice Prefix</span>
              <input
                type="text"
                maxLength={12}
                value={settings.invoicePrefix}
                onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value.toUpperCase() })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Billing Email</span>
              <input
                type="email"
                value={settings.billingEmail}
                onChange={(e) => setSettings({ ...settings, billingEmail: e.target.value })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <label className="flex items-center gap-2 pt-5">
              <input
                type="checkbox"
                checked={settings.taxEnabled}
                onChange={(e) => setSettings({ ...settings, taxEnabled: e.target.checked })}
              />
              <span>Enable tax calculation</span>
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Tax Label</span>
              <input
                type="text"
                value={settings.taxLabel}
                onChange={(e) => setSettings({ ...settings, taxLabel: e.target.value })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Tax Rate (%)</span>
              <input
                type="number"
                step="0.1"
                min={0}
                max={50}
                value={settings.taxRatePercent}
                onChange={(e) => setSettings({ ...settings, taxRatePercent: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1">
              <span className="text-zinc-500 block">Grace Period (Days)</span>
              <input
                type="number"
                min={0}
                max={90}
                value={settings.gracePeriodDays}
                onChange={(e) => setSettings({ ...settings, gracePeriodDays: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Cancellation Policy</span>
              <RichSelect
                ariaLabel="Cancellation policy"
                value={settings.cancellationPolicy}
                onChange={(val) =>
                  setSettings({ ...settings, cancellationPolicy: val as 'immediate' | 'period_end' })
                }
                size="sm"
                triggerClassName="w-full border-zinc-300 dark:border-zinc-700 bg-[#0d0d10]"
                options={[
                  { value: 'period_end', label: 'At period end' },
                  { value: 'immediate', label: 'Immediate' },
                ]}
              />
            </label>
            <label className="space-y-1">
              <span className="text-zinc-500 block">Credit Reset Policy</span>
              <RichSelect
                ariaLabel="Credit reset policy"
                value={settings.creditResetPolicy}
                onChange={(val) =>
                  setSettings({
                    ...settings,
                    creditResetPolicy: val as 'monthly' | 'billing_cycle' | 'daily',
                  })
                }
                size="sm"
                triggerClassName="w-full border-zinc-300 dark:border-zinc-700 bg-[#0d0d10]"
                options={[
                  { value: 'monthly', label: 'Monthly' },
                  { value: 'billing_cycle', label: 'Billing cycle' },
                  { value: 'daily', label: 'Daily' },
                ]}
              />
            </label>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-zinc-500 block">Refund Policy</span>
              <textarea
                rows={2}
                value={settings.refundPolicy}
                onChange={(e) => setSettings({ ...settings, refundPolicy: e.target.value })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-zinc-500 block">Renewal Policy</span>
              <textarea
                rows={2}
                value={settings.renewalPolicy}
                onChange={(e) => setSettings({ ...settings, renewalPolicy: e.target.value })}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2"
              />
            </label>
          </div>

          <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
            <p className="text-zinc-500 font-medium">Customer Notification Events</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(settings.notifications) as Array<keyof BillingSettings['notifications']>).map((key) => (
                <label key={key} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.notifications[key]}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        notifications: { ...settings.notifications, [key]: e.target.checked },
                      })
                    }
                  />
                  <span className="capitalize">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#09090b] text-[#fafafa] dark:bg-[#fafafa] dark:text-[#09090b] text-xs font-medium"
          >
            Save Billing Settings
          </button>
        </form>
      )}

      {/* PLAN EDITOR MODAL */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSavePlan}
            className="w-full max-w-2xl rounded-2xl border border-zinc-700 bg-[#111113] text-[#fafafa] p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">
                {editingPlan.id ? `Edit ${editingPlan.name}` : 'Create Subscription Plan'}
              </h3>
              <button type="button" onClick={() => setEditingPlan(null)} aria-label="Close">
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-zinc-400">Plan Name</span>
                <input
                  required
                  value={editingPlan.name || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Currency</span>
                <input
                  maxLength={3}
                  value={editingPlan.currency || 'USD'}
                  onChange={(e) => setEditingPlan({ ...editingPlan, currency: e.target.value.toUpperCase() })}
                  className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-zinc-400">Description</span>
              <input
                value={editingPlan.description || ''}
                onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })}
                className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2"
              />
            </label>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingPlan.isFree)}
                  onChange={(e) => setEditingPlan({ ...editingPlan, isFree: e.target.checked })}
                />
                Free plan
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingPlan.isCustomPricing)}
                  onChange={(e) => setEditingPlan({ ...editingPlan, isCustomPricing: e.target.checked })}
                />
                Custom pricing
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingPlan.isPopular)}
                  onChange={(e) => setEditingPlan({ ...editingPlan, isPopular: e.target.checked })}
                />
                Highlight as popular
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingPlan.published)}
                  onChange={(e) => setEditingPlan({ ...editingPlan, published: e.target.checked })}
                />
                Published on /pricing
              </label>
              {!editingPlan.isFree && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPlan.checkoutEnabled)}
                    onChange={(e) => setEditingPlan({ ...editingPlan, checkoutEnabled: e.target.checked })}
                  />
                  Enable paid checkout
                </label>
              )}
            </div>
            {!editingPlan.isFree && (
              <p className="text-[11px] text-zinc-500 -mt-2">
                Checkout also requires an enabled payment provider and a verified webhook. Do not enable until both are ready.
              </p>
            )}

            {!editingPlan.isFree && !editingPlan.isCustomPricing && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-zinc-400">Monthly Price</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={monthlyPriceInput}
                    onChange={(e) => setMonthlyPriceInput(e.target.value)}
                    placeholder="Unset"
                    className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-400">Annual Price</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={annualPriceInput}
                    onChange={(e) => setAnnualPriceInput(e.target.value)}
                    placeholder="Unset"
                    className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-400">Promo Monthly</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={promoMonthlyInput}
                    onChange={(e) => setPromoMonthlyInput(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-400">Promo Annual</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={promoAnnualInput}
                    onChange={(e) => setPromoAnnualInput(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono"
                  />
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-zinc-400">Monthly Credits</span>
                <input
                  type="number"
                  min={0}
                  value={editingPlan.entitlements?.monthlyAiCredits ?? ''}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      entitlements: {
                        ...editingPlan.entitlements!,
                        monthlyAiCredits: e.target.value === '' ? null : Number(e.target.value),
                      },
                    })
                  }
                  placeholder="Unlimited"
                  className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Daily AI Limit</span>
                <input
                  type="number"
                  min={0}
                  value={editingPlan.entitlements?.dailyAiLimit ?? ''}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      entitlements: {
                        ...editingPlan.entitlements!,
                        dailyAiLimit: e.target.value === '' ? null : Number(e.target.value),
                      },
                    })
                  }
                  placeholder="Unlimited"
                  className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Max Projects</span>
                <input
                  type="number"
                  min={0}
                  value={editingPlan.entitlements?.maxProjects ?? ''}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      entitlements: {
                        ...editingPlan.entitlements!,
                        maxProjects: e.target.value === '' ? null : Number(e.target.value),
                      },
                    })
                  }
                  placeholder="Unlimited"
                  className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Storage (MB)</span>
                <input
                  type="number"
                  min={0}
                  value={editingPlan.entitlements?.storageLimitMb ?? ''}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      entitlements: {
                        ...editingPlan.entitlements!,
                        storageLimitMb: e.target.value === '' ? null : Number(e.target.value),
                      },
                    })
                  }
                  placeholder="Unlimited"
                  className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono"
                />
              </label>
            </div>

            <div className="space-y-2 text-xs">
              <span className="text-zinc-400 block">Allowed AI Models</span>
              <div className="flex flex-wrap gap-3">
                {AVAILABLE_MODELS.map((m) => {
                  const checked = (editingPlan.allowedModels ?? []).includes(m);
                  return (
                    <label key={m} className="flex items-center gap-2 font-mono rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const cur = new Set(editingPlan.allowedModels ?? []);
                          if (e.target.checked) cur.add(m);
                          else cur.delete(m);
                          setEditingPlan({ ...editingPlan, allowedModels: [...cur] });
                        }}
                      />
                      <ProviderLogo providerId={m} size={14} bare />
                      <span>{displayBrandLabel(m)}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3.5 space-y-3 text-xs">
              <span className="text-zinc-400 font-medium block">Spec Entitlements (Badge, GitHub Sync, Model Tier &amp; Rollover)</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-zinc-500 block">Model Tier</span>
                  <RichSelect
                    ariaLabel="Plan model tier"
                    value={editingPlan.entitlements?.modelTier ?? (editingPlan.isFree ? 'free' : 'standard')}
                    onChange={(val) =>
                      setEditingPlan({
                        ...editingPlan,
                        entitlements: {
                          ...editingPlan.entitlements!,
                          modelTier: val as ModelTier,
                        },
                      })
                    }
                    size="sm"
                    triggerClassName="w-full border-zinc-700 bg-[#111113]"
                    menuClassName="min-w-full"
                    options={[
                      { value: 'free', label: 'Free', description: 'No silent paid fallback' },
                      { value: 'standard', label: 'Free + Standard', description: 'Standard model access' },
                      { value: 'advanced', label: 'Free + Standard + Advanced', description: 'Full model catalog' },
                    ]}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500 block">Rollover Months</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={editingPlan.entitlements?.rolloverMonths ?? (editingPlan.isFree ? 0 : 2)}
                    onChange={(e) =>
                      setEditingPlan({
                        ...editingPlan,
                        entitlements: {
                          ...editingPlan.entitlements!,
                          rolloverMonths: Math.max(0, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-[#111113] px-2.5 py-1.5 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-500 block">Extra Seat Price ($)</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="Pending"
                    value={centsToInput(editingPlan.entitlements?.extraSeatPriceCents)}
                    onChange={(e) =>
                      setEditingPlan({
                        ...editingPlan,
                        entitlements: {
                          ...editingPlan.entitlements!,
                          extraSeatPriceCents: inputToCents(e.target.value),
                        },
                      })
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-[#111113] px-2.5 py-1.5 font-mono"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-5 pt-1">
                <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPlan.entitlements?.publishedBadgeRequired ?? Boolean(editingPlan.isFree)}
                    onChange={(e) =>
                      setEditingPlan({
                        ...editingPlan,
                        entitlements: {
                          ...editingPlan.entitlements!,
                          publishedBadgeRequired: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Require published-site badge</span>
                </label>
                <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPlan.entitlements?.githubSyncIncluded ?? false}
                    onChange={(e) =>
                      setEditingPlan({
                        ...editingPlan,
                        entitlements: {
                          ...editingPlan.entitlements!,
                          githubSyncIncluded: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Include GitHub Sync</span>
                </label>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <span className="text-zinc-400 block">Plan Features</span>
              <div className="space-y-1.5">
                {(editingPlan.features ?? []).map((f, idx) => (
                  <div key={f.id || idx} className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 px-3 py-1.5">
                    <span>{f.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingPlan({
                          ...editingPlan,
                          features: (editingPlan.features ?? []).filter((_, i) => i !== idx),
                        })
                      }
                      className="text-zinc-500 hover:text-[#fafafa]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFeatureLabel}
                  onChange={(e) => setNewFeatureLabel(e.target.value)}
                  placeholder="Add feature bullet…"
                  className="flex-1 rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newFeatureLabel.trim()) return;
                    const feats = [...(editingPlan.features ?? [])];
                    feats.push({
                      id: `feat_${Date.now()}_${feats.length}`,
                      label: newFeatureLabel.trim(),
                      detail: '',
                      included: true,
                      sortOrder: feats.length,
                    });
                    setEditingPlan({ ...editingPlan, features: feats });
                    setNewFeatureLabel('');
                  }}
                  className="px-3 py-2 rounded-lg border border-zinc-700 hover:border-zinc-500"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="px-4 py-2 rounded-lg border border-zinc-700 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-medium"
              >
                Save Plan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
