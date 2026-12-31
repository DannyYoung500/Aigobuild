import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Bell,
  Check,
  CreditCard,
  FileText,
  HelpCircle,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  formatBillingMoney,
  type BillingInterval,
  type BillingInvoice,
  type BillingPlan,
  type CustomerBillingResponse,
  type PaymentProviderId,
} from '../billingTypes';
import { AppShell } from '../components/AppShell';
import { AuthGatePanel } from '../components/AuthGatePanel';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { displayBrandLabel, ProviderLogo } from '../components/ProviderLogo';
import billingPhoto from '../assets/images/template_commerce_mono_1798229343221.jpg';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';

function formatDate(ms: number | null | undefined): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function BillingPage() {
  const { user, navigate } = useApp();
  const [data, setData] = useState<CustomerBillingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [interval, setInterval] = useState<'monthly' | 'annual'>('monthly');
  const [provider, setProvider] = useState<PaymentProviderId>('stripe');
  const [couponCode, setCouponCode] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<
    | { kind: 'cancel' }
    | { kind: 'reactivate' }
    | { kind: 'plan'; plan: BillingPlan }
    | null
  >(null);
  const [activeInvoice, setActiveInvoice] = useState<BillingInvoice | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');

  const loadBilling = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiRequest<CustomerBillingResponse>('/api/billing/me');
      setData(res);
      if (res.customer.countryCode) setCountryCode((prev) => prev || res.customer.countryCode || '');
      const paystackReady = res.providers.find((p) => p.provider === 'paystack')?.readyForCheckout;
      const stripeReady = res.providers.find((p) => p.provider === 'stripe')?.readyForCheckout;
      if (!stripeReady && paystackReady) setProvider('paystack');
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to load billing account.',
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  // Verify redirect return from Stripe/Paystack strictly via server
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    const paramCoupon = params.get('coupon');
    if (paramCoupon) setCouponCode(paramCoupon.toUpperCase());
    const paramInterval = params.get('interval');
    if (paramInterval === 'annual' || paramInterval === 'monthly') setInterval(paramInterval);

    const prov = params.get('provider');
    const sessionId = params.get('session_id');
    const ref = params.get('reference') || sessionId;
    const txId = params.get('tx') || undefined;
    if ((prov === 'stripe' || prov === 'paystack') && ref) {
      window.history.replaceState({}, '', '/billing');
      setBanner({ kind: 'info', text: 'Verifying your payment securely with the payment provider…' });
      apiRequest<{ verified: boolean }>('/api/billing/verify-payment', {
        method: 'POST',
        body: { provider: prov, reference: ref, transactionId: txId },
      })
        .then((res) => {
          if (res.verified) {
            setBanner({ kind: 'info', text: 'Payment verified and your account has been updated.' });
            void loadBilling();
          }
        })
        .catch((err) => {
          setBanner({
            kind: 'error',
            text: err instanceof Error ? err.message : 'Could not verify payment yet.',
          });
        });
    } else if (params.get('canceled') === '1') {
      window.history.replaceState({}, '', '/billing');
      setBanner({ kind: 'info', text: 'Checkout was canceled. No charges were made.' });
    }
  }, [user, loadBilling]);

  const startCheckout = async (plan: BillingPlan, chosenInterval: BillingInterval) => {
    setBusyAction(`plan_${plan.id}`);
    setBanner(null);
    try {
      const res = await apiRequest<{
        status: string;
        checkoutUrl?: string;
        message?: string;
      }>('/api/billing/checkout', {
        method: 'POST',
        body: {
          planId: plan.id,
          interval: plan.isFree ? 'free' : chosenInterval,
          provider,
          couponCode: couponCode.trim() || undefined,
          countryCode: countryCode.trim() || undefined,
        },
      });
      if (res.status === 'checkout_ready' && res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
        return;
      }
      setBanner({
        kind: 'info',
        text: res.message || `${plan.name} plan updated.`,
      });
      await loadBilling();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to start checkout.',
      });
    } finally {
      setBusyAction(null);
      setConfirmModal(null);
    }
  };

  const handlePlanChange = async (plan: BillingPlan) => {
    if (!data?.subscription || data.subscription.status === 'canceled' || data.subscription.status === 'expired') {
      await startCheckout(plan, plan.isFree ? 'free' : interval);
      return;
    }
    setBusyAction(`plan_${plan.id}`);
    setBanner(null);
    try {
      const res = await apiRequest<{ action: string }>('/api/billing/subscription/change', {
        method: 'POST',
        body: { targetPlanId: plan.id, interval: plan.isFree ? 'free' : interval },
      });
      if (res.action === 'checkout_required' || res.action === 'inquiry_required') {
        await startCheckout(plan, plan.isFree ? 'free' : interval);
        return;
      }
      setBanner({ kind: 'info', text: `Subscription change to ${plan.name} saved.` });
      await loadBilling();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to change plan.',
      });
    } finally {
      setBusyAction(null);
      setConfirmModal(null);
    }
  };

  const handleCancel = async () => {
    setBusyAction('cancel');
    setBanner(null);
    try {
      await apiRequest('/api/billing/subscription/cancel', { method: 'POST' });
      setBanner({ kind: 'info', text: 'Your cancellation request has been applied.' });
      await loadBilling();
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Cancellation failed.' });
    } finally {
      setBusyAction(null);
      setConfirmModal(null);
    }
  };

  const handleReactivate = async () => {
    setBusyAction('reactivate');
    setBanner(null);
    try {
      await apiRequest('/api/billing/subscription/reactivate', { method: 'POST' });
      setBanner({ kind: 'info', text: 'Your subscription is active again.' });
      await loadBilling();
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Reactivation failed.' });
    } finally {
      setBusyAction(null);
      setConfirmModal(null);
    }
  };

  const handleBuyCredits = async (pkgId: string) => {
    setBusyAction(`pkg_${pkgId}`);
    setBanner(null);
    try {
      const res = await apiRequest<{ checkoutUrl?: string }>('/api/billing/credits/purchase', {
        method: 'POST',
        body: { creditPackageId: pkgId, provider },
      });
      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
        return;
      }
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to start credit purchase.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await apiRequest(`/api/billing/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
      await loadBilling();
    } catch {
      // ignore transient error
    }
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('support');
    try {
      await apiRequest('/api/billing/support-request', {
        method: 'POST',
        body: { subject: supportSubject, message: supportMessage },
      });
      setSupportSubject('');
      setSupportMessage('');
      setSupportOpen(false);
      setBanner({ kind: 'info', text: 'Billing support request submitted. We will reply by email.' });
      await loadBilling();
    } catch (err) {
      setBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to send support request.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const balance = data?.usageBalance ?? null;
  const subBucket = useMemo(() => {
    if (!balance) return 0;
    if (typeof balance.subscriptionCredits === 'number') return balance.subscriptionCredits;
    if (balance.monthlyAllowance === null) return 0;
    return Math.max(0, balance.monthlyAllowance - balance.creditsUsedPeriod);
  }, [balance]);
  const purchasedBucket = useMemo(() => {
    if (!balance) return 0;
    return typeof balance.purchasedCredits === 'number' ? balance.purchasedCredits : balance.bonusCredits;
  }, [balance]);
  const reservedBucket = useMemo(() => balance?.reservedCredits ?? 0, [balance]);
  const remainingCredits = useMemo(() => {
    if (!balance || balance.monthlyAllowance === null) return null;
    return Math.max(0, subBucket + purchasedBucket - reservedBucket);
  }, [balance, subBucket, purchasedBucket, reservedBucket]);

  const usagePercent = useMemo(() => {
    if (!balance || !balance.monthlyAllowance || balance.monthlyAllowance <= 0) return 0;
    const total = balance.monthlyAllowance + balance.bonusCredits;
    return Math.min(100, Math.round((balance.creditsUsedPeriod / total) * 100));
  }, [balance]);

  const usageSeries = useMemo(() => {
    const days = 30;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const buckets: Array<{ dateKey: string; label: string; used: number }> = [];
    const byKey = new Map<string, number>();

    for (const tx of data?.usageTransactions ?? []) {
      if (tx.creditsDelta >= 0) continue;
      const d = new Date(tx.createdAt);
      d.setHours(0, 0, 0, 0);
      const key = d.toISOString().slice(0, 10);
      byKey.set(key, (byKey.get(key) ?? 0) + Math.abs(tx.creditsDelta));
    }

    let totalUsed = 0;
    let maxUsed = 0;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const used = byKey.get(key) ?? 0;
      totalUsed += used;
      if (used > maxUsed) maxUsed = used;
      buckets.push({
        dateKey: key,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        used,
      });
    }
    return { buckets, totalUsed, maxUsed };
  }, [data?.usageTransactions]);

  if (!user) {
    return (
      <AppShell title="Billing">
        <AuthGatePanel
          title="Billing & Subscription"
          description="Sign in to view your plan, AI credits, invoices, and payment history."
        />
      </AppShell>
    );
  }

  const sub = data?.subscription ?? null;
  const currentPlan = data?.currentPlan ?? null;
  const availablePlans = data?.availablePlans ?? [];

  return (
    <AppShell title="Billing" subtitle="Manage your plan, AI credits, invoices, and payment history">
      <div className="min-h-screen bg-[#09090b] text-[#fafafa]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
          <PageMediaBanner
            compact
            eyebrow="Billing & Credits"
            title="Plans, usage & verified invoices"
            description="Track monthly allowances, purchased credit packs, renewal schedules, and verified Stripe or Paystack receipts."
            imageSrc={billingPhoto}
            imageAlt="Minimal monochrome commerce artwork"
            logos={['stripe', 'paystack', 'visa', 'mastercard', 'gemini', 'openai', 'anthropic']}
          />
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-800 pb-6">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-500">Customer Account</p>
              <h1 className="mt-1.5 text-3xl font-semibold tracking-tight">Billing &amp; Subscription</h1>
              <p className="mt-1 text-sm text-zinc-400">
                Signed in as <span className="text-zinc-200">{user.email}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/pricing')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-800 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-[#fafafa] transition-colors"
              >
                Public Pricing
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-800 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-[#fafafa] transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Billing Support
              </button>
              <button
                type="button"
                onClick={() => void loadBilling()}
                disabled={loading}
                aria-label="Refresh billing"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-800 text-xs text-zinc-300 hover:border-zinc-600 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {banner && (
            <div
              className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                banner.kind === 'error'
                  ? 'border-zinc-600 bg-zinc-900 text-zinc-100'
                  : 'border-zinc-800 bg-[#111113] text-zinc-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {banner.kind === 'error' ? (
                  <AlertCircle className="w-4 h-4 mt-0.5 text-zinc-300 shrink-0" />
                ) : (
                  <Check className="w-4 h-4 mt-0.5 text-zinc-300 shrink-0" />
                )}
                <span>{banner.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="Dismiss message"
                className="text-zinc-500 hover:text-[#fafafa]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Top Grid: Current Plan + Credits Balance */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-2xl border border-zinc-800 bg-[#111113] p-6 flex flex-col justify-between gap-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">Current Plan</p>
                  <div className="mt-1.5 flex items-center gap-3 flex-wrap">
                    <h2 className="text-2xl font-semibold">
                      {sub ? sub.planName : currentPlan?.name ?? 'Free'}
                    </h2>
                    {sub && (
                      <span className="text-[11px] uppercase tracking-[0.12em] px-2.5 py-0.5 rounded-md border border-zinc-700 bg-zinc-900 text-zinc-200">
                        {sub.cancelAtPeriodEnd ? 'Cancels at period end' : sub.status.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-zinc-400 flex items-center gap-2 flex-wrap">
                    {sub ? (
                      sub.provider === 'free' ? (
                        'Free tier · No recurring charge.'
                      ) : (
                        <>
                          <span>
                            {formatBillingMoney(
                              Math.max(0, sub.unitAmountCents - sub.discountAmountCents),
                              sub.currency
                            )}{' '}
                            / {sub.billingInterval} · via
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-xs text-zinc-200 capitalize">
                            <ProviderLogo providerId={sub.provider} size={13} bare />
                            {sub.provider}
                          </span>
                        </>
                      )
                    ) : (
                      currentPlan?.isFree ? 'Free tier · No recurring charge. 20 credits per month.' : 'Choose a published plan below to activate usage allowances.'
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setManageOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Manage
                  </button>
                  {sub && (sub.status === 'active' || sub.status === 'trialing' || sub.status === 'grace_period') && (
                    sub.cancelAtPeriodEnd ? (
                      <button
                        type="button"
                        onClick={() => setConfirmModal({ kind: 'reactivate' })}
                        className="px-3.5 py-2 rounded-lg border border-violet-500/50 text-violet-300 text-xs font-medium hover:bg-violet-500/10"
                      >
                        Reactivate
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmModal({ kind: 'cancel' })}
                        className="px-3.5 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-[#fafafa]"
                      >
                        Cancel Plan
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-5 border-t border-zinc-800/80 text-sm">
                <div>
                  <p className="text-xs text-zinc-500">Billing Cycle</p>
                  <p className="mt-1 font-medium capitalize">{sub?.billingInterval ?? '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">
                    {sub?.cancelAtPeriodEnd ? 'Access Ends' : 'Next Payment Date'}
                  </p>
                  <p className="mt-1 font-medium font-mono tabular-nums">
                    {sub?.provider === 'free' ? '—' : formatDate(sub?.currentPeriodEnd)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Scheduled Change</p>
                  <p className="mt-1 font-medium">
                    {sub?.scheduledPlanId
                      ? availablePlans.find((p) => p.id === sub.scheduledPlanId)?.name ?? 'Pending'
                      : 'None'}
                  </p>
                </div>
              </div>
            </div>

            {/* Credits Card */}
            <div className="rounded-2xl border border-zinc-800 bg-[#111113] p-6 flex flex-col justify-between gap-5">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">AI Credits</p>
                <p className="mt-2 text-3xl font-semibold font-mono tabular-nums">
                  {remainingCredits !== null
                    ? remainingCredits.toLocaleString()
                    : balance
                    ? `${balance.bonusCredits.toLocaleString()} bonus`
                    : '—'}
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  {balance?.monthlyAllowance !== null && balance
                    ? `${balance.creditsUsedPeriod.toLocaleString()} used of ${(
                        balance.monthlyAllowance + balance.bonusCredits
                      ).toLocaleString()} available`
                    : currentPlan
                    ? 'Unlimited monthly credits on your plan'
                    : 'Assigned once a plan is activated'}
                </p>
                {balance?.monthlyAllowance !== null && balance && (
                  <div className="mt-4 h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-violet-600 to-violet-400 transition-all"
                      style={{ width: `${usagePercent}%` }}
                    />
                  </div>
                )}
              </div>
              <div className="pt-4 border-t border-zinc-800/80 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-zinc-500 block">Daily Requests</span>
                  <span className="font-mono tabular-nums text-zinc-200 mt-0.5 block">
                    {balance?.dailyRequestsUsed ?? 0}
                    {currentPlan?.entitlements.dailyAiLimit
                      ? ` / ${currentPlan.entitlements.dailyAiLimit}`
                      : ''}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Next Reset</span>
                  <span className="font-mono tabular-nums text-zinc-200 mt-0.5 block">
                    {formatDate(balance?.nextResetAt)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Wallet Buckets & Plan Entitlements */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#fafafa]">Credit Wallet Buckets</h2>
                <span className="text-[11px] text-zinc-400">
                  Order:{' '}
                  <span className="text-zinc-200 font-medium">
                    {data?.creditPolicy?.wallet.spendingOrder === 'purchased_first'
                      ? 'Purchased credits first'
                      : data?.creditPolicy?.wallet.spendingOrder === 'expiring_soonest'
                      ? 'Expiring soonest'
                      : 'Subscription credits first'}
                  </span>
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-xl border border-zinc-800 bg-[#111113] p-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">Subscription</p>
                  <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-[#fafafa]">
                    {balance?.monthlyAllowance === null ? '∞' : subBucket.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-[#111113] p-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">Purchased</p>
                  <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-[#fafafa]">
                    {purchasedBucket.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-[#111113] p-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">Reserved</p>
                  <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-violet-300">
                    {reservedBucket.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-violet-500/35 bg-violet-500/5 p-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-violet-300">Available</p>
                  <p className="mt-1 text-lg font-semibold font-mono tabular-nums text-[#fafafa]">
                    {remainingCredits !== null ? remainingCredits.toLocaleString() : '∞'}
                  </p>
                </div>
              </div>
              {data?.creditPolicy?.wallet.purchasedCreditExpiryDays == null && (
                <p className="text-[11px] text-zinc-500">
                  Purchased credits stay tracked separately from monthly plan credits. Final expiry duration is owner-configurable.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#fafafa]">Plan Entitlements</h2>
                {currentPlan && (
                  <span className="text-[11px] text-zinc-400">{currentPlan.name}</span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-xl border border-zinc-800 bg-[#111113] p-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">Site Badge</p>
                  <p className="mt-1 font-medium text-zinc-200">
                    {data?.entitlementFlags?.badgeRequired ? 'Required' : 'Removable'}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-[#111113] p-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">GitHub Sync</p>
                  <p className={`mt-1 font-medium ${data?.entitlementFlags?.githubSyncAllowed ? 'text-emerald-300' : 'text-zinc-400'}`}>
                    {data?.entitlementFlags?.githubSyncAllowed ? 'Included' : 'Pro / Business'}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-[#111113] p-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">Model Tier</p>
                  <p className="mt-1 font-medium text-zinc-200 capitalize">
                    {data?.entitlementFlags?.modelTier ?? 'Free'}
                  </p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-[#111113] p-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">Rollover</p>
                  <p className="mt-1 font-medium text-zinc-200">
                    {(data?.entitlementFlags?.rolloverMonths ?? 0) > 0
                      ? `${data?.entitlementFlags?.rolloverMonths} mo`
                      : 'None'}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-zinc-500">
                Hosting costs remain separate from AI credits. Basic source-code ZIP export stays available across plans.
              </p>
            </section>
          </div>

          {/* 30-Day Real Credit Usage Chart */}
          <section className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-xl bg-violet-600/15 border border-violet-500/30 inline-flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4 text-violet-400" />
                </span>
                <div>
                  <h2 className="text-base font-semibold">Credit usage · Last 30 days</h2>
                  <p className="text-xs text-zinc-500">Computed from your recorded server usage ledger.</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xl font-semibold font-mono tabular-nums text-[#fafafa]">
                  {usageSeries.totalUsed.toLocaleString()}
                </p>
                <p className="text-[11px] text-zinc-500">credits used</p>
              </div>
            </div>

            {(() => {
              const W = 720;
              const H = 140;
              const padX = 12;
              const padY = 14;
              const innerW = W - padX * 2;
              const innerH = H - padY * 2;
              const n = usageSeries.buckets.length;
              const max = Math.max(1, usageSeries.maxUsed);
              const pts = usageSeries.buckets.map((b, i) => {
                const x = padX + (n > 1 ? (i / (n - 1)) * innerW : innerW / 2);
                const y = padY + innerH - (usageSeries.maxUsed > 0 ? (b.used / max) * innerH : 0);
                return { x, y, ...b };
              });
              const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
              const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`;

              return (
                <div className="space-y-2">
                  <div className="rounded-xl border border-zinc-800/80 bg-[#09090b] p-3">
                    <svg
                      viewBox={`0 0 ${W} ${H}`}
                      className="w-full h-36 sm:h-40 overflow-visible"
                      role="img"
                      aria-label={`Credit usage over the last 30 days: ${usageSeries.totalUsed} credits used`}
                    >
                      <defs>
                        <linearGradient id="aigoUsageFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.42" />
                          <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      <line
                        x1={padX}
                        y1={padY + innerH}
                        x2={W - padX}
                        y2={padY + innerH}
                        stroke="#27272a"
                        strokeWidth="1"
                      />
                      <line
                        x1={padX}
                        y1={padY + innerH / 2}
                        x2={W - padX}
                        y2={padY + innerH / 2}
                        stroke="#27272a"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                      />
                      <path d={areaD} fill="url(#aigoUsageFill)" />
                      <path
                        d={lineD}
                        fill="none"
                        stroke="#8b5cf6"
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {usageSeries.maxUsed > 0 &&
                        pts
                          .filter((p) => p.used > 0)
                          .map((p) => (
                            <circle key={p.dateKey} cx={p.x} cy={p.y} r="3" fill="#c4b5fd" stroke="#09090b" strokeWidth="1.5">
                              <title>{`${p.label}: ${p.used} credits`}</title>
                            </circle>
                          ))}
                    </svg>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500 font-mono tabular-nums px-1">
                    <span>{usageSeries.buckets[0]?.label}</span>
                    <span>
                      {usageSeries.maxUsed > 0 ? `Peak ${usageSeries.maxUsed.toLocaleString()} / day` : 'No usage recorded yet'}
                    </span>
                    <span>{usageSeries.buckets[usageSeries.buckets.length - 1]?.label}</span>
                  </div>
                </div>
              );
            })()}
          </section>

          {/* Upgrade / Switch Plans */}
          <section className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold">Manage Plan</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  All totals, coupons, and taxes are verified server-side before checkout starts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex rounded-lg border border-zinc-800 bg-[#111113] p-0.5">
                  <button
                    type="button"
                    onClick={() => setInterval('monthly')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      interval === 'monthly' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setInterval('annual')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      interval === 'annual' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Yearly
                  </button>
                </div>

                <div className="inline-flex flex-wrap items-center gap-1.5">
                  {(data?.providers ?? []).map((p) => {
                    const active = provider === p.provider;
                    return (
                      <button
                        key={p.provider}
                        type="button"
                        onClick={() => setProvider(p.provider)}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-zinc-300 bg-[#18181b] text-[#fafafa]'
                            : 'border-zinc-800 bg-[#111113] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                        }`}
                      >
                        <ProviderLogo providerId={p.provider} size={14} bare />
                        <span>{p.provider === 'stripe' ? 'Stripe' : 'Paystack'}</span>
                        {!p.readyForCheckout && (
                          <span className="text-[10px] text-zinc-500">· Off</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value.toUpperCase().slice(0, 2))}
                  placeholder="Country (e.g. NG)"
                  aria-label="Country code"
                  className="w-28 rounded-lg border border-zinc-800 bg-[#111113] px-2.5 py-1.5 text-xs font-mono text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
                />

                <div className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111113] px-2.5 py-1.5">
                  <Tag className="w-3.5 h-3.5 text-zinc-500" />
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Coupon"
                    aria-label="Coupon code"
                    className="w-24 bg-transparent text-xs font-mono text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {availablePlans.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-400">
                No plans are currently published by the platform owner. Once published, they will appear here for subscription management.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {availablePlans.map((plan) => {
                  const isCurrent = sub ? sub.planId === plan.id && (sub.status === 'active' || sub.status === 'trialing') : plan.isFree;
                  const checkoutUnavailable = !plan.isFree && plan.checkoutEnabled === false;
                  const price =
                    plan.isCustomPricing
                      ? null
                      : plan.isFree
                      ? 0
                      : interval === 'annual'
                      ? plan.promoPriceAnnualCents ?? plan.priceAnnualCents
                      : plan.promoPriceMonthlyCents ?? plan.priceMonthlyCents;

                  return (
                    <div
                      key={plan.id}
                      className={`rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                        isCurrent ? 'border-violet-500/70 bg-violet-500/5' : 'border-zinc-800 bg-[#111113]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold">{plan.name}</h3>
                          {isCurrent && (
                            <span className="text-[10px] uppercase tracking-[0.12em] px-2 py-0.5 rounded bg-violet-600/20 border border-violet-500/40 text-violet-300">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-2xl font-semibold font-mono tabular-nums">
                          {plan.isCustomPricing ? 'Custom' : formatBillingMoney(price, plan.currency)}
                          {!plan.isFree && !plan.isCustomPricing && price !== null && (
                            <span className="text-xs font-normal text-zinc-500 ml-1">
                              /{interval === 'annual' ? 'yr' : 'mo'}
                            </span>
                          )}
                        </p>
                        <p className="mt-1.5 text-xs text-zinc-400">{plan.description}</p>
                      </div>
                      <button
                        type="button"
                        disabled={isCurrent || checkoutUnavailable || busyAction === `plan_${plan.id}`}
                        onClick={() => setConfirmModal({ kind: 'plan', plan })}
                        className={`w-full py-2 rounded-lg text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                          isCurrent
                            ? 'border border-zinc-700 text-zinc-500 cursor-default'
                            : 'bg-violet-600 text-white hover:bg-violet-500 disabled:hover:bg-violet-600'
                        }`}
                      >
                        {isCurrent
                          ? 'Current Plan'
                          : checkoutUnavailable
                          ? 'Coming soon'
                          : busyAction === `plan_${plan.id}`
                          ? 'Working…'
                          : plan.isCustomPricing
                          ? 'Contact sales soon'
                          : sub
                          ? `Switch to ${plan.name}`
                          : `Choose ${plan.name}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Credit Packs */}
          {data && data.creditPackages.length > 0 && (
            <section className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-4">
              <div>
                <h2 className="text-lg font-semibold">Purchase Additional AI Credits</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  One-time top-ups verified server-side via your selected payment gateway.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.creditPackages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="rounded-xl border border-zinc-800 bg-[#111113] p-4 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="font-medium text-sm">{pkg.name}</p>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        +{pkg.credits.toLocaleString()} credits
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === `pkg_${pkg.id}`}
                      onClick={() => void handleBuyCredits(pkg.id)}
                      className="px-3.5 py-2 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-medium font-mono tabular-nums hover:bg-zinc-200 disabled:opacity-50"
                    >
                      {formatBillingMoney(pkg.priceCents, pkg.currency)}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Invoices & Payment Methods */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div id="billing-invoices" className="lg:col-span-2 rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-zinc-400" />
                <h2 className="text-base font-semibold">Invoices &amp; Receipts</h2>
              </div>
              {!data?.invoices.length ? (
                <p className="text-sm text-zinc-500 py-6 text-center border border-dashed border-zinc-800 rounded-xl">
                  No invoices have been issued yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs text-zinc-500 border-b border-zinc-800">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Invoice</th>
                        <th className="py-2 pr-4 font-medium">Date</th>
                        <th className="py-2 pr-4 font-medium">Status</th>
                        <th className="py-2 pr-4 font-medium text-right">Total</th>
                        <th className="py-2 font-medium text-right">View</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {data.invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="py-2.5 pr-4 font-mono text-xs">{inv.invoiceNumber}</td>
                          <td className="py-2.5 pr-4 text-zinc-400 text-xs">{formatDate(inv.issuedAt)}</td>
                          <td className="py-2.5 pr-4 capitalize text-xs text-zinc-300">{inv.status}</td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-xs">
                            {formatBillingMoney(inv.totalCents, inv.currency)}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setActiveInvoice(inv)}
                              className="text-xs text-zinc-300 underline hover:text-[#fafafa]"
                            >
                              Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-zinc-400" />
                <h2 className="text-base font-semibold">Payment Methods</h2>
              </div>
              {!data?.paymentMethods.length ? (
                <div className="py-5 text-center border border-dashed border-zinc-800 rounded-xl space-y-3 px-4">
                  <div className="flex items-center justify-center gap-2">
                    <ProviderLogo providerId="visa" size={16} bare />
                    <ProviderLogo providerId="mastercard" size={16} bare />
                    <ProviderLogo providerId="verve" size={16} bare />
                    <ProviderLogo providerId="amex" size={16} bare />
                  </div>
                  <p className="text-xs text-zinc-500">
                    Saved card metadata appears here after a verified checkout. Raw card numbers are never stored on AigoBuild.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.paymentMethods.map((pm) => (
                    <div
                      key={pm.id}
                      className="rounded-xl border border-zinc-800 bg-[#111113] p-3.5 flex items-center justify-between text-xs gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <ProviderLogo providerId={pm.brand || pm.provider} size={34} />
                        <div>
                          <p className="font-medium capitalize">
                            {pm.brand} •••• {pm.last4}
                          </p>
                          <p className="text-zinc-500 mt-0.5 flex items-center gap-1.5 capitalize">
                            <ProviderLogo providerId={pm.provider} size={11} bare />
                            <span>
                              {pm.provider}
                              {pm.expMonth && pm.expYear ? ` · Exp ${pm.expMonth}/${pm.expYear}` : ''}
                            </span>
                          </p>
                        </div>
                      </div>
                      {pm.isDefault && (
                        <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">Default</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-3 border-t border-zinc-800/70 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Processed securely by</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <ProviderLogo providerId="stripe" size={13} bare />
                  <ProviderLogo providerId="paystack" size={13} bare />
                </span>
              </div>
            </div>
          </div>

          {/* Usage Ledger & Notifications */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-4">
              <h2 className="text-base font-semibold">Credit Usage History</h2>
              {!data?.usageTransactions.length ? (
                <p className="text-sm text-zinc-500 py-6 text-center border border-dashed border-zinc-800 rounded-xl">
                  No credit activity recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-zinc-800/70 max-h-72 overflow-y-auto">
                  {data.usageTransactions.map((u) => (
                    <div key={u.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {u.model && <ProviderLogo providerId={u.model} size={26} />}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <p className="text-zinc-200 truncate">{u.description}</p>
                            {u.status && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] uppercase tracking-[0.1em] border ${
                                  u.status === 'released'
                                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                    : u.status === 'failed_attempt_charged'
                                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                                    : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                                }`}
                              >
                                {u.status.replace(/_/g, ' ')}
                              </span>
                            )}
                          </div>
                          <p className="text-zinc-500 mt-0.5">
                            {formatDate(u.createdAt)}
                            {u.operationType ? ` · ${u.operationType}` : ''}
                            {u.complexityClass ? ` (${u.complexityClass})` : ''}
                            {u.model ? ` · ${displayBrandLabel(u.model)}` : ''}
                            {u.bucketBreakdown
                              ? ` · Sub: ${u.bucketBreakdown.subscription} · Pack: ${u.bucketBreakdown.purchased}`
                              : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-mono tabular-nums shrink-0 ${
                          u.creditsDelta > 0
                            ? 'text-emerald-300'
                            : u.creditsDelta === 0
                            ? 'text-zinc-500'
                            : 'text-zinc-200'
                        }`}
                      >
                        {u.creditsDelta > 0 ? `+${u.creditsDelta}` : u.creditsDelta}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-zinc-400" />
                <h2 className="text-base font-semibold">Billing Notifications</h2>
              </div>
              {!data?.notifications.length ? (
                <p className="text-sm text-zinc-500 py-6 text-center border border-dashed border-zinc-800 rounded-xl">
                  You have no billing notifications.
                </p>
              ) : (
                <div className="divide-y divide-zinc-800/70 max-h-72 overflow-y-auto">
                  {data.notifications.map((n) => (
                    <div key={n.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <p className={n.read ? 'text-zinc-400 font-medium' : 'text-[#fafafa] font-medium'}>
                          {n.title}
                        </p>
                        <p className="text-zinc-500 mt-0.5">{n.message}</p>
                      </div>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => void handleMarkRead(n.id)}
                          className="text-[11px] text-zinc-400 hover:text-[#fafafa] shrink-0"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Payment History */}
          <section className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-4">
            <h2 className="text-base font-semibold">Payment History</h2>
            {!data?.transactions.length ? (
              <p className="text-sm text-zinc-500 py-6 text-center border border-dashed border-zinc-800 rounded-xl">
                No payment transactions recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[600px]">
                  <thead className="text-zinc-500 border-b border-zinc-800">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Reference</th>
                      <th className="py-2 pr-4 font-medium">Provider</th>
                      <th className="py-2 pr-4 font-medium">Kind</th>
                      <th className="py-2 pr-4 font-medium">Status</th>
                      <th className="py-2 pr-4 font-medium">Date</th>
                      <th className="py-2 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {data.transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 pr-4 font-mono">{t.providerReference}</td>
                        <td className="py-2.5 pr-4 capitalize text-zinc-300">
                          <span className="inline-flex items-center gap-1.5">
                            <ProviderLogo providerId={t.provider} size={13} bare />
                            {t.provider}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 capitalize text-zinc-400">{t.kind}</td>
                        <td className="py-2.5 pr-4 capitalize text-zinc-300">{t.status.replace('_', ' ')}</td>
                        <td className="py-2.5 pr-4 text-zinc-400">{formatDate(t.createdAt)}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {formatBillingMoney(t.amountCents, t.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-[#111113] p-6 space-y-4">
            <h3 className="text-lg font-semibold">
              {confirmModal.kind === 'cancel'
                ? 'Cancel subscription?'
                : confirmModal.kind === 'reactivate'
                ? 'Reactivate subscription?'
                : `Confirm ${confirmModal.plan.name} plan`}
            </h3>
            <p className="text-sm text-zinc-400">
              {confirmModal.kind === 'cancel'
                ? data?.settings.cancellationPolicy === 'immediate'
                  ? 'Your subscription will end immediately under the current billing policy.'
                  : 'You will retain access until the end of the current billing period. You can reactivate anytime before then.'
                : confirmModal.kind === 'reactivate'
                ? 'Your subscription will continue and any pending cancellation will be cleared.'
                : confirmModal.plan.isCustomPricing
                ? 'We will log an enterprise inquiry using your account email.'
                : 'Proceeding will verify pricing, coupons, and applicable taxes on the server before activating or opening checkout.'}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-300 hover:text-[#fafafa]"
              >
                Keep Current
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => {
                  if (confirmModal.kind === 'cancel') void handleCancel();
                  else if (confirmModal.kind === 'reactivate') void handleReactivate();
                  else void handlePlanChange(confirmModal.plan);
                }}
                className="px-4 py-2 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-medium hover:bg-zinc-200 disabled:opacity-50"
              >
                {busyAction ? 'Processing…' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Modal */}
      {activeInvoice && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-700 bg-[#111113] p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-zinc-500 uppercase tracking-[0.14em]">Invoice</p>
                <h3 className="text-xl font-semibold font-mono mt-0.5">{activeInvoice.invoiceNumber}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveInvoice(null)}
                aria-label="Close invoice"
                className="text-zinc-500 hover:text-[#fafafa]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="divide-y divide-zinc-800 border-y border-zinc-800 text-sm">
              {activeInvoice.lineItems.map((li, i) => (
                <div key={i} className="py-3 flex items-center justify-between gap-4">
                  <span>{li.description}</span>
                  <span className="font-mono tabular-nums">
                    {formatBillingMoney(li.amountCents, activeInvoice.currency)}
                  </span>
                </div>
              ))}
            </div>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-400">
                <span>Discount</span>
                <span className="font-mono tabular-nums">
                  -{formatBillingMoney(activeInvoice.discountCents, activeInvoice.currency)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Tax</span>
                <span className="font-mono tabular-nums">
                  {formatBillingMoney(activeInvoice.taxCents, activeInvoice.currency)}
                </span>
              </div>
              <div className="flex justify-between font-semibold pt-2 border-t border-zinc-800">
                <span>Total Paid</span>
                <span className="font-mono tabular-nums">
                  {formatBillingMoney(activeInvoice.totalCents, activeInvoice.currency)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manage Subscription Modal */}
      {manageOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-[#111115] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-violet-400">Subscription</p>
                <h3 className="text-lg font-semibold mt-0.5">{sub ? sub.planName : currentPlan?.name ?? 'Free'}</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {sub
                    ? `Billing cycle: ${sub.billingInterval} · Status: ${sub.cancelAtPeriodEnd ? 'Cancels at period end' : sub.status.replace('_', ' ')}`
                    : currentPlan?.isFree ? 'Free tier · No recurring charge. 20 credits per month.' : 'Choose a published plan below to activate allowances.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageOpen(false)}
                aria-label="Close manage dialog"
                className="text-zinc-500 hover:text-[#fafafa]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="manage-coupon" className="text-xs font-medium text-zinc-300 block">
                Apply promo or coupon code
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="manage-coupon"
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code"
                  className="flex-1 h-9 rounded-lg border border-zinc-700 bg-[#09090b] px-3 text-xs font-mono text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-violet-500"
                />
                <button
                  type="button"
                  onClick={() => setManageOpen(false)}
                  className="h-9 px-3.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
                >
                  Apply
                </button>
              </div>
              <p className="text-[11px] text-zinc-500">
                Codes are validated server-side when switching or checking out.
              </p>
            </div>

            <div className="divide-y divide-zinc-800 border-y border-zinc-800 text-xs">
              <button
                type="button"
                onClick={() => {
                  setManageOpen(false);
                  document.getElementById('billing-invoices')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="w-full py-3 flex items-center justify-between text-zinc-200 hover:text-violet-300"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-zinc-400" />
                  View invoices &amp; receipts
                </span>
                <span className="font-mono text-zinc-500">{data?.invoices.length ?? 0}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setManageOpen(false);
                  setSupportOpen(true);
                }}
                className="w-full py-3 flex items-center justify-between text-zinc-200 hover:text-violet-300"
              >
                <span className="inline-flex items-center gap-2">
                  <HelpCircle className="w-3.5 h-3.5 text-zinc-400" />
                  Contact billing support
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              {sub && (sub.status === 'active' || sub.status === 'trialing' || sub.status === 'grace_period') ? (
                <button
                  type="button"
                  onClick={() => {
                    setManageOpen(false);
                    setConfirmModal({ kind: sub.cancelAtPeriodEnd ? 'reactivate' : 'cancel' });
                  }}
                  className="text-xs text-zinc-400 hover:text-rose-400"
                >
                  {sub.cancelAtPeriodEnd ? 'Reactivate subscription' : 'Cancel subscription'}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setManageOpen(false)}
                className="h-9 px-4 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Support Modal */}
      {supportOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSupportSubmit}
            className="w-full max-w-md rounded-2xl border border-zinc-700 bg-[#111113] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Billing Support</h3>
              <button
                type="button"
                onClick={() => setSupportOpen(false)}
                aria-label="Close support dialog"
                className="text-zinc-500 hover:text-[#fafafa]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              minLength={3}
              value={supportSubject}
              onChange={(e) => setSupportSubject(e.target.value)}
              placeholder="Subject (e.g. Refund question, invoice copy)"
              className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 text-sm focus:outline-none focus:border-zinc-500"
            />
            <textarea
              required
              minLength={10}
              rows={4}
              value={supportMessage}
              onChange={(e) => setSupportMessage(e.target.value)}
              placeholder="Describe how we can help with your billing account…"
              className="w-full rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 text-sm focus:outline-none focus:border-zinc-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSupportOpen(false)}
                className="px-4 py-2 rounded-lg border border-zinc-700 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction === 'support'}
                className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium disabled:opacity-50"
              >
                {busyAction === 'support' ? 'Sending…' : 'Send Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
