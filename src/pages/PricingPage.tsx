import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Minus,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react';
import {
  formatBillingMoney,
  type BillingInterval,
  type BillingPlan,
  type PublicPricingResponse,
} from '../billingTypes';
import { AppShell } from '../components/AppShell';
import { BrandMark } from '../components/BrandMark';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { BrandChip, displayBrandLabel, ProviderLogo } from '../components/ProviderLogo';
import { GroqProductionModelsPanel } from '../components/StandardsCard';
import pricingPhoto from '../assets/images/landing_hero_monolith_1798392391317.jpg';
import { SiteFooter } from '../components/SiteFooter';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';

interface CouponPreview {
  valid: boolean;
  code?: string;
  discountType?: 'percentage' | 'fixed';
  discountValue?: number;
  currency?: string;
  description?: string;
  error?: string;
}

const FAQ_ITEMS = [
  {
    q: 'Can I change or cancel my subscription at any time?',
    a: 'Yes. Upgrades take effect immediately once payment is verified. Downgrades and cancellations follow the platform policy shown below and can be managed directly from your Billing dashboard with no hidden fees.',
  },
  {
    q: 'How are AI credits counted?',
    a: 'Credits are only deducted on successful AI generations, builds, or image requests. Failed provider calls never deduct credits. Every deduction and credit purchase is recorded transparently in your usage ledger.',
  },
  {
    q: 'Which payment methods are supported?',
    a: 'AigoBuild supports Stripe for international cards and Paystack for Nigeria and supported African markets whenever enabled and verified by the platform owner. All payments are verified server-side before activating plans.',
  },
  {
    q: 'What happens if a renewal payment fails?',
    a: 'If a renewal fails, your account enters a grace period configured in billing settings while you update your payment method. You receive an in-app notification immediately.',
  },
  {
    q: 'Do unused credit packs work alongside my monthly plan?',
    a: 'Yes. Purchased credit packs are added to your bonus credit balance and used seamlessly once your recurring allowance is consumed, subject to any pack expiration configured at purchase.',
  },
];

function effectivePriceCents(plan: BillingPlan, interval: BillingInterval): {
  amount: number | null;
  regular: number | null;
  promo: boolean;
} {
  if (plan.isCustomPricing) return { amount: null, regular: null, promo: false };
  if (plan.isFree) return { amount: 0, regular: 0, promo: false };
  const now = Date.now();
  const promoActive = plan.promoEndsAt === null || plan.promoEndsAt > now;
  if (interval === 'annual') {
    if (promoActive && typeof plan.promoPriceAnnualCents === 'number') {
      return { amount: plan.promoPriceAnnualCents, regular: plan.priceAnnualCents, promo: true };
    }
    return { amount: plan.priceAnnualCents, regular: null, promo: false };
  }
  if (promoActive && typeof plan.promoPriceMonthlyCents === 'number') {
    return { amount: plan.promoPriceMonthlyCents, regular: plan.priceMonthlyCents, promo: true };
  }
  return { amount: plan.priceMonthlyCents, regular: null, promo: false };
}

function applyCouponPreview(amount: number | null, coupon: CouponPreview | null, currency: string): number | null {
  if (amount === null || amount === 0 || !coupon?.valid) return amount;
  if (coupon.discountType === 'percentage' && typeof coupon.discountValue === 'number') {
    return Math.max(0, Math.round(amount - (amount * Math.min(100, coupon.discountValue)) / 100));
  }
  if (
    coupon.discountType === 'fixed' &&
    typeof coupon.discountValue === 'number' &&
    coupon.currency?.toUpperCase() === currency.toUpperCase()
  ) {
    return Math.max(0, amount - coupon.discountValue);
  }
  return amount;
}

export function PricingPage() {
  const { user, isPlatformOwner, navigate } = useApp();
  const [data, setData] = useState<PublicPricingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [interval, setInterval] = useState<'monthly' | 'annual'>('monthly');
  const [couponInput, setCouponInput] = useState('');
  const [couponState, setCouponState] = useState<CouponPreview | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const loadPricing = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<PublicPricingResponse>('/api/billing/plans', {
        requireAuth: false,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load pricing plans.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPricing();
  }, [loadPricing]);

  const plans = useMemo(() => data?.plans ?? [], [data]);
  const creditPackages = useMemo(() => data?.creditPackages ?? [], [data]);

  const hasAnnualPrices = useMemo(
    () => plans.some((p) => !p.isFree && !p.isCustomPricing && typeof p.priceAnnualCents === 'number'),
    [plans]
  );

  const allFeatureLabels = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const plan of plans) {
      for (const f of plan.features) {
        if (!seen.has(f.label)) {
          seen.add(f.label);
          list.push(f.label);
        }
      }
    }
    return list;
  }, [plans]);

  const handleValidateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim();
    if (!code) {
      setCouponState(null);
      return;
    }
    setCheckingCoupon(true);
    try {
      const res = await apiRequest<CouponPreview>('/api/billing/coupons/validate', {
        method: 'POST',
        body: { code, interval },
        requireAuth: false,
      });
      setCouponState(res);
    } catch (err) {
      setCouponState({
        valid: false,
        error: err instanceof Error ? err.message : 'Coupon could not be validated.',
      });
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleSelectPlan = (plan: BillingPlan) => {
    if (plan.isFree) {
      navigate(user ? '/dashboard' : '/signup');
      return;
    }
    if (plan.checkoutEnabled === false) return;
    if (!user) {
      navigate('/login');
      return;
    }
    const target = `/billing?plan=${encodeURIComponent(plan.id)}&interval=${encodeURIComponent(interval)}${couponState?.valid && couponState.code ? `&coupon=${encodeURIComponent(couponState.code)}` : ''}`;
    navigate('/billing');
    window.history.replaceState({}, '', target);
  };

  const activeProviders = (data?.providers ?? []).filter((p) => p.enabled);

  return (
    <AppShell title="Pricing" subtitle="Subscription plans and AI credit allowances" footer={<SiteFooter />}>
      <div className="min-h-screen bg-[#09090b] text-[#fafafa]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-12 pb-20 space-y-8">
          <PageMediaBanner
            compact
            tone="dark"
            eyebrow="Billing & Payment Rails"
            title="Live server-verified plans & global checkout"
            description="Every plan allowance, tax calculation, and credit rule is synced directly from the Owner Console across Stripe and Paystack."
            imageSrc={pricingPhoto}
            imageAlt="Monochrome architectural studio monolith artwork"
            logos={['stripe', 'paystack', 'visa', 'mastercard', 'auto', 'groq', 'gemini', 'openai', 'anthropic']}
          />
          {/* Header */}
          <div className="max-w-3xl mx-auto text-center space-y-5">
            <p className="text-[11px] uppercase tracking-[0.22em] text-zinc-400">
              Pricing &amp; Plans
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.06]">
              Simple, transparent plans built to scale with your apps.
            </h1>
            <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto">
              Every plan price, credit allowance, and feature below is managed live by the platform owner.
              {data?.taxEnabled && data.taxRatePercent > 0
                ? ` ${data.taxLabel} (${data.taxRatePercent}%) applies at checkout.`
                : ''}
            </p>

            {/* Billing Interval Toggle */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <div className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#111113] p-1">
                <button
                  type="button"
                  onClick={() => setInterval('monthly')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    interval === 'monthly'
                      ? 'bg-[#fafafa] text-[#09090b]'
                      : 'text-zinc-400 hover:text-[#fafafa]'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setInterval('annual')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    interval === 'annual'
                      ? 'bg-[#fafafa] text-[#09090b]'
                      : 'text-zinc-400 hover:text-[#fafafa]'
                  }`}
                >
                  Yearly{hasAnnualPrices ? ' · Save' : ''}
                </button>
              </div>
            </div>

            {/* Real Brand Logo Ecosystem Strip */}
            <div className="pt-5 max-w-4xl mx-auto flex flex-col items-center gap-2.5">
              <span className="text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                Payments &amp; AI
              </span>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <BrandChip brand="stripe" label="Stripe" size={14} />
                <BrandChip brand="paystack" label="Paystack" size={14} />
                <BrandChip brand="visa" label="Visa" size={13} />
                <BrandChip brand="mastercard" label="Mastercard" size={13} />
                <BrandChip brand="verve" label="Verve" size={13} />
                <BrandChip brand="groq" label="Groq" size={14} />
                <BrandChip brand="gemini" label="Gemini" size={14} />
                <BrandChip brand="openai" label="OpenAI" size={14} />
                <BrandChip brand="anthropic" label="Claude" size={14} />
              </div>
            </div>
          </div>

          {/* Coupon Preview Bar */}
          {plans.length > 0 && (
            <form
              onSubmit={handleValidateCoupon}
              className="mt-10 max-w-md mx-auto flex flex-col gap-2"
            >
              <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#111113] p-1.5 pl-3">
                <Tag className="w-4 h-4 text-zinc-500 shrink-0" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value.toUpperCase());
                    if (!e.target.value.trim()) setCouponState(null);
                  }}
                  placeholder="Have a promo code?"
                  aria-label="Promo code"
                  className="flex-1 bg-transparent text-sm text-[#fafafa] placeholder:text-zinc-500 focus:outline-none font-mono"
                />
                {couponState && (
                  <button
                    type="button"
                    onClick={() => {
                      setCouponInput('');
                      setCouponState(null);
                    }}
                    aria-label="Clear promo code"
                    className="p-1.5 text-zinc-500 hover:text-[#fafafa]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={checkingCoupon || !couponInput.trim()}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 text-[#fafafa] hover:bg-zinc-700 disabled:opacity-40 transition-colors"
                >
                  {checkingCoupon ? 'Checking…' : 'Apply'}
                </button>
              </div>
              {couponState && (
                <p
                  className={`text-xs text-center ${
                    couponState.valid ? 'text-zinc-200' : 'text-zinc-400'
                  }`}
                >
                  {couponState.valid
                    ? `Code ${couponState.code} applied: ${
                        couponState.discountType === 'percentage'
                          ? `${couponState.discountValue}% off`
                          : `${formatBillingMoney(couponState.discountValue, couponState.currency)} off`
                      }. Verified again at checkout.`
                    : couponState.error || 'Invalid coupon code.'}
                </p>
              )}
            </form>
          )}

          {/* Plans Grid */}
          <div className="mt-12">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-[420px] rounded-2xl border border-zinc-800 bg-[#111113] animate-pulse"
                  />
                ))}
              </div>
            ) : error ? (
              <div className="max-w-xl mx-auto rounded-2xl border border-zinc-800 bg-[#111113] p-8 text-center space-y-4">
                <h2 className="text-lg font-medium">Unable to load pricing</h2>
                <p className="text-sm text-zinc-400">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadPricing()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#fafafa] text-[#09090b] text-sm font-medium"
                >
                  Try again
                </button>
              </div>
            ) : plans.length === 0 ? (
              <div className="max-w-2xl mx-auto rounded-2xl border border-dashed border-zinc-700 bg-[#0d0d10] p-7 sm:p-12 text-center space-y-4">
                <div className="mx-auto w-12 h-12 rounded-2xl border border-zinc-800 bg-[#111113] flex items-center justify-center text-[#fafafa]">
                  <BrandMark size={24} />
                </div>
                <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">
                  Pricing configuration pending
                </p>
                <h2 className="text-2xl font-semibold">No plans are published yet</h2>
                <p className="text-sm text-zinc-400 max-w-lg mx-auto">
                  AigoBuild does not display placeholder or hardcoded prices. Plans appear here automatically
                  as soon as the platform owner configures pricing and publishes them.
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  {isPlatformOwner && (
                    <button
                      type="button"
                      onClick={() => navigate('/owner')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#fafafa] text-[#09090b] text-sm font-medium hover:bg-zinc-200 transition-colors"
                    >
                      Configure Plans in Owner Console
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(user ? '/billing' : '/signup')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-zinc-700 text-sm font-medium text-zinc-200 hover:border-zinc-500 transition-colors"
                  >
                    {user ? 'Open Billing Dashboard' : 'Create Free Account'}
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={`grid grid-cols-1 md:grid-cols-2 ${
                  plans.length >= 4 ? 'xl:grid-cols-4' : plans.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
                } gap-5`}
              >
                {plans.map((plan) => {
                  const p = effectivePriceCents(plan, interval);
                  const discounted = applyCouponPreview(p.amount, couponState, plan.currency);
                  const displayPrice =
                    plan.isCustomPricing
                      ? 'Custom'
                      : plan.isFree
                      ? formatBillingMoney(0, plan.currency)
                      : discounted !== null
                      ? formatBillingMoney(discounted, plan.currency)
                      : 'Contact us';

                  const showStrikethrough =
                    !plan.isFree &&
                    !plan.isCustomPricing &&
                    ((p.promo && p.regular !== null && p.regular !== discounted) ||
                      (couponState?.valid && p.amount !== null && discounted !== null && discounted < p.amount));

                  const originalPrice = p.promo && p.regular !== null ? p.regular : p.amount;

                  return (
                    <div
                      key={plan.id}
                      className={`flex flex-col rounded-2xl border p-6 sm:p-7 transition-colors ${
                        plan.isPopular
                          ? 'bg-[#141417] border-zinc-300 shadow-[0_0_0_1px_rgba(255,255,255,0.08)]'
                          : 'bg-[#0d0d10] border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 min-h-[28px]">
                        <h2 className="text-xl font-semibold tracking-tight">{plan.name}</h2>
                        {(plan.badgeLabel || plan.isPopular) && (
                          <span className="text-[10px] uppercase tracking-[0.16em] px-2.5 py-1 rounded-md border border-zinc-600 text-zinc-200 bg-zinc-900">
                            {plan.badgeLabel || 'Popular'}
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-sm text-zinc-400 min-h-[40px]">{plan.description}</p>

                      <div className="mt-6 pb-6 border-b border-zinc-800">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-4xl font-semibold tracking-tight font-mono tabular-nums">
                            {displayPrice}
                          </span>
                          {!plan.isFree && !plan.isCustomPricing && p.amount !== null && (
                            <span className="text-sm text-zinc-500">
                              /{interval === 'annual' ? 'year' : 'month'}
                            </span>
                          )}
                          {showStrikethrough && originalPrice !== null && (
                            <span className="text-sm text-zinc-500 line-through font-mono tabular-nums">
                              {formatBillingMoney(originalPrice, plan.currency)}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2 text-xs text-zinc-400">
                          {p.promo && plan.promoLabel && <span>{plan.promoLabel}</span>}
                          {plan.trialDays > 0 && <span>{plan.trialDays}-day free trial</span>}
                          {!plan.isCustomPricing && plan.entitlements.monthlyAiCredits !== null && (
                            <span>
                              {plan.entitlements.monthlyAiCredits.toLocaleString()} AI credits / cycle
                            </span>
                          )}
                        </div>
                        {plan.allowedModels.length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center gap-1.5">
                            {plan.allowedModels.map((m) => (
                              <span
                                key={m}
                                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/80 px-2 py-0.5 text-[11px] text-zinc-300"
                              >
                                <ProviderLogo providerId={m} size={12} bare />
                                <span>{displayBrandLabel(m)}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <ul className="mt-6 space-y-3 flex-1">
                        {plan.features.map((feat) => (
                          <li
                            key={feat.id}
                            className={`flex items-start gap-2.5 text-sm ${
                              feat.included ? 'text-zinc-200' : 'text-zinc-600'
                            }`}
                          >
                            {feat.included ? (
                              <Check className="w-4 h-4 text-zinc-200 shrink-0 mt-0.5" />
                            ) : (
                              <Minus className="w-4 h-4 text-zinc-700 shrink-0 mt-0.5" />
                            )}
                            <span>
                              {feat.label}
                              {feat.detail && (
                                <span className="block text-xs text-zinc-500 mt-0.5">{feat.detail}</span>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>

                      <button
                        type="button"
                        onClick={() => handleSelectPlan(plan)}
                        disabled={!plan.isFree && plan.checkoutEnabled === false}
                        className={`mt-8 w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                          plan.isPopular
                            ? 'bg-[#fafafa] text-[#09090b] hover:bg-zinc-200 disabled:hover:bg-[#fafafa]'
                            : 'bg-zinc-900 text-[#fafafa] border border-zinc-700 hover:bg-zinc-800 disabled:hover:bg-zinc-900'
                        }`}
                      >
                        {plan.isFree ? (user ? 'Open builder' : 'Start free') : plan.checkoutEnabled === false ? 'Coming soon' : (plan.ctaLabel || (plan.isCustomPricing ? 'Contact sales' : 'Get started'))}
                        {plan.checkoutEnabled !== false && <ArrowRight className="w-4 h-4" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Add-on Credit Packages */}
          {creditPackages.length > 0 && (
            <section className="mt-20">
              <div className="mb-8">
                <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-500">Top-up Credits</p>
                <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight">
                  Additional AI credit packages
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Add extra generation capacity anytime without switching subscription tiers.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {creditPackages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 flex flex-col justify-between gap-5"
                  >
                    <div>
                      <h3 className="text-lg font-medium">{pkg.name}</h3>
                      <p className="text-sm text-zinc-400 mt-1">{pkg.description}</p>
                    </div>
                    <div className="flex items-end justify-between gap-3 pt-4 border-t border-zinc-800/80">
                      <div>
                        <p className="text-2xl font-semibold font-mono tabular-nums">
                          {pkg.credits.toLocaleString()} credits
                        </p>
                        {pkg.expirationDays && (
                          <p className="text-xs text-zinc-500 mt-0.5">
                            Valid for {pkg.expirationDays} days
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(user ? '/billing' : '/login')}
                        className="px-4 py-2 rounded-lg bg-[#fafafa] text-[#09090b] text-sm font-medium font-mono tabular-nums hover:bg-zinc-200 transition-colors"
                      >
                        {formatBillingMoney(pkg.priceCents, pkg.currency)}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Feature Comparison Matrix */}
          {plans.length > 1 && (
            <section className="mt-20">
              <div className="mb-8">
                <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-500">Compare</p>
                <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight">
                  Plan limits &amp; feature comparison
                </h2>
              </div>
              <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-[#0d0d10]">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-zinc-800">
                      <th className="py-4 px-5 text-xs uppercase tracking-[0.14em] text-zinc-500 font-medium">
                        Capability
                      </th>
                      {plans.map((p) => (
                        <th key={p.id} className="py-4 px-5 text-sm font-semibold text-[#fafafa]">
                          {p.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70 text-sm">
                    <tr>
                      <td className="py-3.5 px-5 text-zinc-400">Monthly AI credits</td>
                      {plans.map((p) => (
                        <td key={p.id} className="py-3.5 px-5 font-mono tabular-nums text-zinc-200">
                          {p.entitlements.monthlyAiCredits === null
                            ? p.isCustomPricing
                              ? 'Custom'
                              : 'Unlimited'
                            : p.entitlements.monthlyAiCredits.toLocaleString()}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3.5 px-5 text-zinc-400">Daily AI request limit</td>
                      {plans.map((p) => (
                        <td key={p.id} className="py-3.5 px-5 font-mono tabular-nums text-zinc-200">
                          {p.entitlements.dailyAiLimit === null
                            ? p.isCustomPricing
                              ? 'Custom'
                              : 'Unlimited'
                            : p.entitlements.dailyAiLimit.toLocaleString()}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3.5 px-5 text-zinc-400">Max projects</td>
                      {plans.map((p) => (
                        <td key={p.id} className="py-3.5 px-5 font-mono tabular-nums text-zinc-200">
                          {p.entitlements.maxProjects === null
                            ? p.isCustomPricing
                              ? 'Custom'
                              : 'Unlimited'
                            : p.entitlements.maxProjects.toLocaleString()}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3.5 px-5 text-zinc-400">Storage limit</td>
                      {plans.map((p) => (
                        <td key={p.id} className="py-3.5 px-5 font-mono tabular-nums text-zinc-200">
                          {p.entitlements.storageLimitMb === null
                            ? p.isCustomPricing
                              ? 'Custom'
                              : 'Unlimited'
                            : `${p.entitlements.storageLimitMb.toLocaleString()} MB`}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3.5 px-5 text-zinc-400">Team members</td>
                      {plans.map((p) => (
                        <td key={p.id} className="py-3.5 px-5 font-mono tabular-nums text-zinc-200">
                          {p.entitlements.maxTeamMembers === null
                            ? 'Custom'
                            : p.entitlements.maxTeamMembers}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-3.5 px-5 text-zinc-400">AI models</td>
                      {plans.map((p) => (
                        <td key={p.id} className="py-3.5 px-5 text-xs text-zinc-300">
                          {p.allowedModels.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {p.allowedModels.map((m) => (
                                <span key={m} className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5">
                                  <ProviderLogo providerId={m} size={11} bare />
                                  <span>{displayBrandLabel(m)}</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            'Default'
                          )}
                        </td>
                      ))}
                    </tr>
                    {allFeatureLabels.map((label) => (
                      <tr key={label}>
                        <td className="py-3.5 px-5 text-zinc-400">{label}</td>
                        {plans.map((p) => {
                          const match = p.features.find((f) => f.label === label);
                          return (
                            <td key={p.id} className="py-3.5 px-5">
                              {match?.included ? (
                                <Check className="w-4 h-4 text-[#fafafa]" />
                              ) : (
                                <Minus className="w-4 h-4 text-zinc-700" />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Transparent Billing Policies */}
          <section className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-2">
              <ShieldCheck className="w-5 h-5 text-zinc-300" />
              <h3 className="text-base font-medium">Server-verified billing</h3>
              <p className="text-sm text-zinc-400">
                Prices, discounts, taxes, and payment confirmations are calculated and verified on the server.
                No client-side price manipulation is possible.
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-2">
              <h3 className="text-base font-medium">Renewal &amp; cancellation</h3>
              <p className="text-sm text-zinc-400">
                {data?.renewalPolicy ||
                  'Auto-renewal requires explicit customer consent and verified payment authorization.'}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-6 space-y-3">
              <div className="flex items-center gap-2">
                <ProviderLogo providerId="stripe" size={28} />
                <ProviderLogo providerId="paystack" size={28} />
              </div>
              <h3 className="text-base font-medium">Refunds &amp; gateways</h3>
              <p className="text-sm text-zinc-400">
                {data?.refundPolicy || 'Refund requests are reviewed by the platform owner.'}
                {activeProviders.length > 0
                  ? ` Active providers: ${activeProviders.map((p) => (p.provider === 'stripe' ? 'Stripe' : 'Paystack')).join(', ')}.`
                  : ' Payment providers are currently awaiting live activation.'}
              </p>
            </div>
          </section>

          {/* FAQ */}
          <section className="mt-20 max-w-3xl mx-auto">
            <div className="text-center mb-10">
              <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-500">FAQ</p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight">
                Frequently asked questions
              </h2>
            </div>
            <div className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-[#0d0d10]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 px-6 py-4 text-left text-sm sm:text-base font-medium hover:bg-zinc-900/60 transition-colors"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-5 text-sm text-zinc-400 leading-relaxed">{item.a}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <GroqProductionModelsPanel />
        </div>
      </div>
    </AppShell>
  );
}
