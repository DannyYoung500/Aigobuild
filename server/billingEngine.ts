import crypto from 'node:crypto';
import { escapeCsvCell } from './ownerInsights.ts';

export type BillingInterval = 'monthly' | 'annual' | 'custom' | 'free';
export type SubscriptionStatus =
  | 'incomplete'
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'grace_period'
  | 'canceled'
  | 'expired';
export type PaymentProviderId = 'stripe' | 'paystack';

export interface BillingPlanFeature {
  id: string;
  label: string;
  detail: string;
  included: boolean;
  sortOrder: number;
}

export interface BillingPlanEntitlements {
  monthlyAiCredits: number | null;
  dailyAiLimit: number | null;
  maxProjects: number | null;
  storageLimitMb: number | null;
  aiGenerationLimit: number | null;
  imageGenerationLimit: number | null;
  maxTeamMembers: number | null;
  creditsPerBuild: number;
  creditsPerChat: number;
  creditsPerImage: number;
  creditExpirationDays: number | null;
  resetSchedule: 'daily' | 'monthly' | 'billing_cycle' | 'never';
  priorityProcessing: boolean;
  customIntegrations: boolean;
}

export interface BillingPlanRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  isFree: boolean;
  isCustomPricing: boolean;
  isPopular: boolean;
  published: boolean;
  archived: boolean;
  currency: string;
  priceMonthlyCents: number | null;
  priceAnnualCents: number | null;
  customIntervalLabel: string | null;
  customIntervalDays: number | null;
  customIntervalPriceCents: number | null;
  promoPriceMonthlyCents: number | null;
  promoPriceAnnualCents: number | null;
  promoLabel: string | null;
  promoEndsAt: number | null;
  trialDays: number;
  allowUpgrade: boolean;
  allowDowngrade: boolean;
  allowedModels: string[];
  ctaLabel: string;
  badgeLabel: string | null;
  features: BillingPlanFeature[];
  entitlements: BillingPlanEntitlements;
  gracePeriodDays: number;
  downgradeTiming: 'immediate' | 'period_end';
  upgradeTiming: 'immediate' | 'period_end';
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface BillingCouponRecord {
  id: string;
  code: string;
  description: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  currency: string;
  duration: 'once' | 'recurring';
  durationMonths: number | null;
  maxRedemptions: number | null;
  redemptionsCount: number;
  applicablePlanIds: string[];
  active: boolean;
  expiresAt: number | null;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface BillingCustomerRecord {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  countryCode: string | null;
  preferredCurrency: string;
  stripeCustomerId: string | null;
  paystackCustomerCode: string | null;
  taxId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface BillingSubscriptionRecord {
  id: string;
  customerId: string;
  userId: string;
  planId: string;
  planName: string;
  provider: 'free' | 'stripe' | 'paystack' | 'manual';
  providerSubscriptionId: string | null;
  status: SubscriptionStatus;
  billingInterval: BillingInterval;
  currency: string;
  unitAmountCents: number;
  discountAmountCents: number;
  currentPeriodStart: number;
  currentPeriodEnd: number;
  trialEnd: number | null;
  gracePeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: number | null;
  scheduledPlanId: string | null;
  scheduledInterval: BillingInterval | null;
  appliedCouponId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface BillingTransactionRecord {
  id: string;
  customerId: string | null;
  userId: string;
  subscriptionId: string | null;
  planId: string | null;
  creditPackageId: string | null;
  provider: 'stripe' | 'paystack' | 'free' | 'manual';
  providerReference: string;
  idempotencyKey: string;
  kind: 'subscription' | 'renewal' | 'upgrade' | 'credits' | 'refund';
  status: 'pending' | 'succeeded' | 'failed' | 'refunded' | 'partially_refunded';
  amountCents: number;
  discountCents: number;
  taxCents: number;
  refundedCents: number;
  currency: string;
  verifiedServerSide: boolean;
  failureReason: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface BillingInvoiceRecord {
  id: string;
  invoiceNumber: string;
  userId: string;
  subscriptionId: string | null;
  transactionId: string | null;
  status: 'draft' | 'open' | 'paid' | 'void' | 'refunded';
  currency: string;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  lineItems: Array<{ description: string; quantity: number; unitAmountCents: number; amountCents: number }>;
  issuedAt: number;
  paidAt: number | null;
}

export interface BillingPaymentMethodRecord {
  id: string;
  userId: string;
  provider: PaymentProviderId;
  providerPaymentMethodId: string;
  brand: string;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
  isDefault: boolean;
  createdAt: number;
}

export interface UsageBalanceRecord {
  userId: string;
  planId: string | null;
  monthlyAllowance: number | null;
  bonusCredits: number;
  creditsUsedPeriod: number;
  dailyRequestsUsed: number;
  dailyWindowDate: string;
  imageGenerationsUsed: number;
  periodStart: number;
  nextResetAt: number;
  updatedAt: number;
}

export interface UsageLedgerRecord {
  id: string;
  userId: string;
  workspaceId: string | null;
  projectId: string | null;
  feature: 'ai_build' | 'ai_chat' | 'image_gen' | 'credit_grant' | 'credit_purchase' | 'plan_reset' | 'refund_adjustment';
  model: string | null;
  creditsDelta: number;
  balanceAfter: number;
  referenceId: string | null;
  description: string;
  createdAt: number;
}

export interface CreditPackageRecord {
  id: string;
  name: string;
  description: string;
  credits: number;
  priceCents: number;
  currency: string;
  expirationDays: number | null;
  active: boolean;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface CouponRedemptionRecord {
  id: string;
  couponId: string;
  userId: string;
  subscriptionId: string | null;
  discountAmountCents: number;
  currency: string;
  redeemedAt: number;
}

export interface PaymentProviderSettingsRecord {
  provider: PaymentProviderId;
  enabled: boolean;
  mode: 'test' | 'live';
  publicKey: string;
  currency: string;
  supportedCountries: string[];
  webhookVerified: boolean;
  lastWebhookAt: number | null;
  updatedBy: string | null;
  updatedAt: number;
}

export interface BillingEventRecord {
  id: string;
  provider: string;
  externalEventId: string;
  eventType: string;
  userId: string | null;
  processed: boolean;
  errorMessage: string | null;
  createdAt: number;
}

export interface BillingSettingsRecord {
  defaultCurrency: string;
  supportedCurrencies: string[];
  taxEnabled: boolean;
  taxLabel: string;
  taxRatePercent: number;
  billingEmail: string;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  paymentRetryMax: number;
  paymentRetryIntervalHours: number;
  gracePeriodDays: number;
  cancellationPolicy: 'immediate' | 'period_end';
  refundPolicy: string;
  renewalPolicy: string;
  creditResetPolicy: 'monthly' | 'billing_cycle' | 'daily';
  notifications: {
    paymentSucceeded: boolean;
    paymentFailed: boolean;
    subscriptionActivated: boolean;
    upcomingRenewal: boolean;
    subscriptionCanceled: boolean;
    creditLow: boolean;
    planChanged: boolean;
    invoiceAvailable: boolean;
  };
  updatedBy: string | null;
  updatedAt: number;
}

export interface BillingNotificationRecord {
  id: string;
  userId: string;
  eventType: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: number;
}

export interface BillingStoreState {
  plans: BillingPlanRecord[];
  customers: BillingCustomerRecord[];
  subscriptions: BillingSubscriptionRecord[];
  transactions: BillingTransactionRecord[];
  invoices: BillingInvoiceRecord[];
  paymentMethods: BillingPaymentMethodRecord[];
  usageBalances: UsageBalanceRecord[];
  usageTransactions: UsageLedgerRecord[];
  creditPackages: CreditPackageRecord[];
  coupons: BillingCouponRecord[];
  couponRedemptions: CouponRedemptionRecord[];
  providerSettings: PaymentProviderSettingsRecord[];
  billingEvents: BillingEventRecord[];
  settings: BillingSettingsRecord;
  notifications: BillingNotificationRecord[];
}

export function defaultBillingSettings(): BillingSettingsRecord {
  return {
    defaultCurrency: 'USD',
    supportedCurrencies: ['USD', 'NGN', 'GBP', 'EUR'],
    taxEnabled: false,
    taxLabel: 'VAT',
    taxRatePercent: 0,
    billingEmail: '',
    invoicePrefix: 'AIGO',
    nextInvoiceSeq: 1001,
    paymentRetryMax: 3,
    paymentRetryIntervalHours: 24,
    gracePeriodDays: 7,
    cancellationPolicy: 'period_end',
    refundPolicy: 'Manual review by platform owner within 14 days of payment.',
    renewalPolicy:
      'Auto-renewal requires explicit customer consent and verified recurring payment authorization.',
    creditResetPolicy: 'monthly',
    notifications: {
      paymentSucceeded: true,
      paymentFailed: true,
      subscriptionActivated: true,
      upcomingRenewal: true,
      subscriptionCanceled: true,
      creditLow: true,
      planChanged: true,
      invoiceAvailable: true,
    },
    updatedBy: null,
    updatedAt: 0,
  };
}

export function defaultProviderSettings(): PaymentProviderSettingsRecord[] {
  return [
    {
      provider: 'stripe',
      enabled: false,
      mode: 'test',
      publicKey: '',
      currency: 'USD',
      supportedCountries: ['US', 'GB', 'EU', 'CA', 'AU'],
      webhookVerified: false,
      lastWebhookAt: null,
      updatedBy: null,
      updatedAt: 0,
    },
    {
      provider: 'paystack',
      enabled: false,
      mode: 'test',
      publicKey: '',
      currency: 'NGN',
      supportedCountries: ['NG', 'GH', 'ZA', 'KE'],
      webhookVerified: false,
      lastWebhookAt: null,
      updatedBy: null,
      updatedAt: 0,
    },
  ];
}

export function emptyBillingState(): BillingStoreState {
  return {
    plans: [],
    customers: [],
    subscriptions: [],
    transactions: [],
    invoices: [],
    paymentMethods: [],
    usageBalances: [],
    usageTransactions: [],
    creditPackages: [],
    coupons: [],
    couponRedemptions: [],
    providerSettings: defaultProviderSettings(),
    billingEvents: [],
    settings: defaultBillingSettings(),
    notifications: [],
  };
}

/**
 * Editable starting structure — NO invented fixed prices on paid plans.
 * Every plan starts unpublished as a draft until the platform owner sets prices and publishes.
 */
export function buildInitialPlanStructure(
  actorEmail: string,
  nowMs = Date.now(),
  makeId: (prefix: string) => string = (p) => `${p}_${crypto.randomBytes(6).toString('hex')}`
): BillingPlanRecord[] {
  const mkFeature = (label: string, sortOrder: number, detail = ''): BillingPlanFeature => ({
    id: makeId('feat'),
    label,
    detail,
    included: true,
    sortOrder,
  });

  return [
    {
      id: makeId('plan'),
      slug: 'free',
      name: 'Free',
      description: 'Start exploring AigoBuild with core AI building and basic previews.',
      sortOrder: 0,
      isFree: true,
      isCustomPricing: false,
      isPopular: false,
      published: false,
      archived: false,
      currency: 'USD',
      priceMonthlyCents: 0,
      priceAnnualCents: 0,
      customIntervalLabel: null,
      customIntervalDays: null,
      customIntervalPriceCents: null,
      promoPriceMonthlyCents: null,
      promoPriceAnnualCents: null,
      promoLabel: null,
      promoEndsAt: null,
      trialDays: 0,
      allowUpgrade: true,
      allowDowngrade: false,
      allowedModels: ['gemini-helium'],
      ctaLabel: 'Start free',
      badgeLabel: null,
      features: [
        mkFeature('Limited AI building usage', 0),
        mkFeature('Basic project creation', 1),
        mkFeature('Basic application preview', 2),
        mkFeature('Limited project storage', 3),
      ],
      entitlements: {
        monthlyAiCredits: 25,
        dailyAiLimit: 10,
        maxProjects: 3,
        storageLimitMb: 50,
        aiGenerationLimit: 25,
        imageGenerationLimit: 5,
        maxTeamMembers: 1,
        creditsPerBuild: 2,
        creditsPerChat: 1,
        creditsPerImage: 2,
        creditExpirationDays: null,
        resetSchedule: 'monthly',
        priorityProcessing: false,
        customIntegrations: false,
      },
      gracePeriodDays: 0,
      downgradeTiming: 'period_end',
      upgradeTiming: 'immediate',
      createdBy: actorEmail,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: makeId('plan'),
      slug: 'starter',
      name: 'Starter',
      description: 'For solo creators shipping websites and interactive web apps.',
      sortOrder: 1,
      isFree: false,
      isCustomPricing: false,
      isPopular: false,
      published: false,
      archived: false,
      currency: 'USD',
      priceMonthlyCents: null,
      priceAnnualCents: null,
      customIntervalLabel: null,
      customIntervalDays: null,
      customIntervalPriceCents: null,
      promoPriceMonthlyCents: null,
      promoPriceAnnualCents: null,
      promoLabel: null,
      promoEndsAt: null,
      trialDays: 0,
      allowUpgrade: true,
      allowDowngrade: true,
      allowedModels: ['gemini-helium'],
      ctaLabel: 'Choose Starter',
      badgeLabel: null,
      features: [
        mkFeature('Increased AI usage', 0),
        mkFeature('More projects', 1),
        mkFeature('More generation capacity', 2),
        mkFeature('Access to additional building features', 3),
      ],
      entitlements: {
        monthlyAiCredits: null,
        dailyAiLimit: null,
        maxProjects: null,
        storageLimitMb: null,
        aiGenerationLimit: null,
        imageGenerationLimit: null,
        maxTeamMembers: 2,
        creditsPerBuild: 2,
        creditsPerChat: 1,
        creditsPerImage: 2,
        creditExpirationDays: null,
        resetSchedule: 'monthly',
        priorityProcessing: false,
        customIntegrations: false,
      },
      gracePeriodDays: 7,
      downgradeTiming: 'period_end',
      upgradeTiming: 'immediate',
      createdBy: actorEmail,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: makeId('plan'),
      slug: 'pro',
      name: 'Pro',
      description: 'Higher capacity, advanced visual editing, and developer tooling.',
      sortOrder: 2,
      isFree: false,
      isCustomPricing: false,
      isPopular: true,
      published: false,
      archived: false,
      currency: 'USD',
      priceMonthlyCents: null,
      priceAnnualCents: null,
      customIntervalLabel: null,
      customIntervalDays: null,
      customIntervalPriceCents: null,
      promoPriceMonthlyCents: null,
      promoPriceAnnualCents: null,
      promoLabel: null,
      promoEndsAt: null,
      trialDays: 0,
      allowUpgrade: true,
      allowDowngrade: true,
      allowedModels: ['gemini-helium', 'gpt-4o-mini', 'claude-3-5-sonnet-latest'],
      ctaLabel: 'Upgrade to Pro',
      badgeLabel: 'Popular',
      features: [
        mkFeature('Higher AI usage limits', 0),
        mkFeature('Advanced visual editing', 1),
        mkFeature('More project capacity', 2),
        mkFeature('Advanced development tools', 3),
        mkFeature('Priority processing where supported', 4),
      ],
      entitlements: {
        monthlyAiCredits: null,
        dailyAiLimit: null,
        maxProjects: null,
        storageLimitMb: null,
        aiGenerationLimit: null,
        imageGenerationLimit: null,
        maxTeamMembers: 5,
        creditsPerBuild: 2,
        creditsPerChat: 1,
        creditsPerImage: 2,
        creditExpirationDays: null,
        resetSchedule: 'monthly',
        priorityProcessing: true,
        customIntegrations: false,
      },
      gracePeriodDays: 7,
      downgradeTiming: 'period_end',
      upgradeTiming: 'immediate',
      createdBy: actorEmail,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: makeId('plan'),
      slug: 'business',
      name: 'Business',
      description: 'Shared workspaces, team collaboration, and higher allowances.',
      sortOrder: 3,
      isFree: false,
      isCustomPricing: false,
      isPopular: false,
      published: false,
      archived: false,
      currency: 'USD',
      priceMonthlyCents: null,
      priceAnnualCents: null,
      customIntervalLabel: null,
      customIntervalDays: null,
      customIntervalPriceCents: null,
      promoPriceMonthlyCents: null,
      promoPriceAnnualCents: null,
      promoLabel: null,
      promoEndsAt: null,
      trialDays: 0,
      allowUpgrade: true,
      allowDowngrade: true,
      allowedModels: ['gemini-helium', 'gpt-4o-mini', 'claude-3-5-sonnet-latest'],
      ctaLabel: 'Choose Business',
      badgeLabel: null,
      features: [
        mkFeature('Higher usage allowances', 0),
        mkFeature('Team collaboration', 1),
        mkFeature('Shared workspaces', 2),
        mkFeature('Advanced project management', 3),
        mkFeature('Business-level capabilities', 4),
      ],
      entitlements: {
        monthlyAiCredits: null,
        dailyAiLimit: null,
        maxProjects: null,
        storageLimitMb: null,
        aiGenerationLimit: null,
        imageGenerationLimit: null,
        maxTeamMembers: 20,
        creditsPerBuild: 2,
        creditsPerChat: 1,
        creditsPerImage: 2,
        creditExpirationDays: null,
        resetSchedule: 'monthly',
        priorityProcessing: true,
        customIntegrations: true,
      },
      gracePeriodDays: 10,
      downgradeTiming: 'period_end',
      upgradeTiming: 'immediate',
      createdBy: actorEmail,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: makeId('plan'),
      slug: 'enterprise',
      name: 'Enterprise',
      description: 'Tailored limits, organization controls, and dedicated support.',
      sortOrder: 4,
      isFree: false,
      isCustomPricing: true,
      isPopular: false,
      published: false,
      archived: false,
      currency: 'USD',
      priceMonthlyCents: null,
      priceAnnualCents: null,
      customIntervalLabel: null,
      customIntervalDays: null,
      customIntervalPriceCents: null,
      promoPriceMonthlyCents: null,
      promoPriceAnnualCents: null,
      promoLabel: null,
      promoEndsAt: null,
      trialDays: 0,
      allowUpgrade: false,
      allowDowngrade: true,
      allowedModels: ['gemini-helium', 'gpt-4o-mini', 'claude-3-5-sonnet-latest'],
      ctaLabel: 'Contact sales',
      badgeLabel: null,
      features: [
        mkFeature('Custom pricing', 0),
        mkFeature('Custom usage limits', 1),
        mkFeature('Organisation-level management', 2),
        mkFeature('Custom support arrangements', 3),
        mkFeature('Custom integrations where available', 4),
      ],
      entitlements: {
        monthlyAiCredits: null,
        dailyAiLimit: null,
        maxProjects: null,
        storageLimitMb: null,
        aiGenerationLimit: null,
        imageGenerationLimit: null,
        maxTeamMembers: null,
        creditsPerBuild: 1,
        creditsPerChat: 1,
        creditsPerImage: 1,
        creditExpirationDays: null,
        resetSchedule: 'billing_cycle',
        priorityProcessing: true,
        customIntegrations: true,
      },
      gracePeriodDays: 14,
      downgradeTiming: 'period_end',
      upgradeTiming: 'immediate',
      createdBy: actorEmail,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
  ];
}

export function validateAndComputeCoupon(input: {
  coupon: BillingCouponRecord | null | undefined;
  amountCents: number;
  planId?: string | null;
  currency?: string;
  nowMs?: number;
}): {
  valid: boolean;
  discountCents: number;
  finalAmountCents: number;
  error?: string;
} {
  const now = input.nowMs ?? Date.now();
  const safeAmount = Math.max(0, Math.round(input.amountCents));
  const c = input.coupon;

  if (!c) {
    return { valid: false, discountCents: 0, finalAmountCents: safeAmount, error: 'Coupon code not found.' };
  }
  if (!c.active) {
    return { valid: false, discountCents: 0, finalAmountCents: safeAmount, error: 'This coupon is inactive.' };
  }
  if (c.expiresAt !== null && c.expiresAt <= now) {
    return { valid: false, discountCents: 0, finalAmountCents: safeAmount, error: 'This coupon has expired.' };
  }
  if (c.maxRedemptions !== null && c.redemptionsCount >= c.maxRedemptions) {
    return {
      valid: false,
      discountCents: 0,
      finalAmountCents: safeAmount,
      error: 'This coupon has reached its redemption limit.',
    };
  }
  if (
    input.planId &&
    Array.isArray(c.applicablePlanIds) &&
    c.applicablePlanIds.length > 0 &&
    !c.applicablePlanIds.includes(input.planId)
  ) {
    return {
      valid: false,
      discountCents: 0,
      finalAmountCents: safeAmount,
      error: 'This coupon does not apply to the selected plan.',
    };
  }
  if (
    c.discountType === 'fixed' &&
    input.currency &&
    c.currency.toUpperCase() !== input.currency.toUpperCase()
  ) {
    return {
      valid: false,
      discountCents: 0,
      finalAmountCents: safeAmount,
      error: `This fixed coupon is denominated in ${c.currency.toUpperCase()}.`,
    };
  }

  let discountCents = 0;
  if (c.discountType === 'percentage') {
    const pct = Math.max(0, Math.min(100, c.discountValue));
    discountCents = Math.round((safeAmount * pct) / 100);
  } else {
    discountCents = Math.min(safeAmount, Math.max(0, Math.round(c.discountValue)));
  }

  return {
    valid: true,
    discountCents,
    finalAmountCents: Math.max(0, safeAmount - discountCents),
  };
}

export function computePlanEffectivePrice(input: {
  plan: BillingPlanRecord;
  interval: BillingInterval;
  coupon?: BillingCouponRecord | null;
  taxRatePercent?: number;
  nowMs?: number;
}): {
  baseAmountCents: number | null;
  promoApplied: boolean;
  discountCents: number;
  taxCents: number;
  totalCents: number | null;
  error?: string;
} {
  const now = input.nowMs ?? Date.now();
  const { plan, interval } = input;

  if (plan.isCustomPricing) {
    return {
      baseAmountCents: null,
      promoApplied: false,
      discountCents: 0,
      taxCents: 0,
      totalCents: null,
    };
  }
  if (plan.isFree || interval === 'free') {
    return {
      baseAmountCents: 0,
      promoApplied: false,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    };
  }

  const promoActive = plan.promoEndsAt === null || plan.promoEndsAt > now;
  let baseAmountCents: number | null = null;
  let promoApplied = false;

  if (interval === 'annual') {
    if (promoActive && typeof plan.promoPriceAnnualCents === 'number') {
      baseAmountCents = plan.promoPriceAnnualCents;
      promoApplied = true;
    } else {
      baseAmountCents = plan.priceAnnualCents;
    }
  } else if (interval === 'custom') {
    baseAmountCents = plan.customIntervalPriceCents;
  } else {
    if (promoActive && typeof plan.promoPriceMonthlyCents === 'number') {
      baseAmountCents = plan.promoPriceMonthlyCents;
      promoApplied = true;
    } else {
      baseAmountCents = plan.priceMonthlyCents;
    }
  }

  if (baseAmountCents === null || !Number.isFinite(baseAmountCents)) {
    return {
      baseAmountCents: null,
      promoApplied: false,
      discountCents: 0,
      taxCents: 0,
      totalCents: null,
      error: `Price is not configured for ${plan.name} (${interval}).`,
    };
  }

  let discountCents = 0;
  if (input.coupon) {
    const res = validateAndComputeCoupon({
      coupon: input.coupon,
      amountCents: baseAmountCents,
      planId: plan.id,
      currency: plan.currency,
      nowMs: now,
    });
    if (!res.valid) {
      return {
        baseAmountCents,
        promoApplied,
        discountCents: 0,
        taxCents: 0,
        totalCents: null,
        error: res.error,
      };
    }
    discountCents = res.discountCents;
  }

  const taxable = Math.max(0, baseAmountCents - discountCents);
  const taxRate = typeof input.taxRatePercent === 'number' && input.taxRatePercent > 0 ? input.taxRatePercent : 0;
  const taxCents = Math.round((taxable * taxRate) / 100);
  return {
    baseAmountCents,
    promoApplied,
    discountCents,
    taxCents,
    totalCents: taxable + taxCents,
  };
}

export function computeSubscriptionTransition(input: {
  currentPlan: BillingPlanRecord | null;
  targetPlan: BillingPlanRecord;
  targetInterval: BillingInterval;
  currentSub: BillingSubscriptionRecord | null;
  nowMs?: number;
}): {
  kind: 'new' | 'upgrade' | 'downgrade' | 'renewal' | 'custom';
  timing: 'immediate' | 'period_end';
  effectiveAt: number;
  requiresPayment: boolean;
} {
  const now = input.nowMs ?? Date.now();
  if (input.targetPlan.isCustomPricing) {
    return { kind: 'custom', timing: 'immediate', effectiveAt: now, requiresPayment: false };
  }
  if (!input.currentSub || !input.currentPlan) {
    return {
      kind: 'new',
      timing: 'immediate',
      effectiveAt: now,
      requiresPayment: !input.targetPlan.isFree && input.targetInterval !== 'free',
    };
  }
  if (input.currentPlan.id === input.targetPlan.id) {
    return {
      kind: 'renewal',
      timing: 'immediate',
      effectiveAt: now,
      requiresPayment: !input.targetPlan.isFree,
    };
  }

  const currentRank = input.currentPlan.priceMonthlyCents ?? input.currentPlan.sortOrder * 1000;
  const targetRank = input.targetPlan.priceMonthlyCents ?? input.targetPlan.sortOrder * 1000;
  const isUpgrade =
    !input.targetPlan.isFree && (input.currentPlan.isFree || targetRank >= currentRank);

  if (isUpgrade) {
    return {
      kind: 'upgrade',
      timing: input.targetPlan.upgradeTiming || 'immediate',
      effectiveAt: now,
      requiresPayment: !input.targetPlan.isFree,
    };
  }

  const timing = input.currentPlan.downgradeTiming || 'period_end';
  return {
    kind: 'downgrade',
    timing,
    effectiveAt: timing === 'period_end' ? Math.max(now, input.currentSub.currentPeriodEnd) : now,
    requiresPayment: false,
  };
}

export function verifyStripeWebhookSignature(input: {
  rawBody: string;
  signatureHeader: string | undefined;
  secret: string | undefined;
  toleranceSec?: number;
  nowSec?: number;
}): boolean {
  if (!input.signatureHeader || !input.secret) return false;
  const parts = input.signatureHeader.split(',').map((s) => s.trim());
  const timestampStr = parts.find((p) => p.startsWith('t='))?.slice(2);
  const signatures = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  if (!timestampStr || signatures.length === 0) return false;
  const timestamp = Number(timestampStr);
  if (!Number.isFinite(timestamp)) return false;

  const nowSec = input.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = input.toleranceSec ?? 300;
  if (Math.abs(nowSec - timestamp) > tolerance) return false;

  const signedPayload = `${timestampStr}.${input.rawBody}`;
  const expected = crypto.createHmac('sha256', input.secret).update(signedPayload, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expected, 'hex');

  return signatures.some((sig) => {
    try {
      const sigBuf = Buffer.from(sig, 'hex');
      if (sigBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(sigBuf, expectedBuf);
    } catch {
      return false;
    }
  });
}

export function verifyPaystackWebhookSignature(input: {
  rawBody: string;
  signatureHeader: string | undefined;
  secret: string | undefined;
}): boolean {
  if (!input.signatureHeader || !input.secret) return false;
  try {
    const expected = crypto
      .createHmac('sha512', input.secret)
      .update(input.rawBody, 'utf8')
      .digest('hex');
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(input.signatureHeader.trim(), 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function checkCreditAndModelEntitlement(input: {
  plan: BillingPlanRecord | null;
  balance: UsageBalanceRecord | null;
  requestedModel: string;
  feature: 'ai_build' | 'ai_chat' | 'image_gen';
  nowMs?: number;
}): {
  allowed: boolean;
  reason?: string;
  code?: 'model_not_allowed' | 'daily_limit' | 'credits_exhausted';
  creditsRequired: number;
  creditsRemaining: number | null;
} {
  if (!input.plan) {
    return { allowed: true, creditsRequired: 0, creditsRemaining: null };
  }

  const { entitlements } = input.plan;
  const creditsRequired =
    input.feature === 'ai_build'
      ? entitlements.creditsPerBuild
      : input.feature === 'image_gen'
      ? entitlements.creditsPerImage
      : entitlements.creditsPerChat;

  if (
    Array.isArray(input.plan.allowedModels) &&
    input.plan.allowedModels.length > 0 &&
    !input.plan.allowedModels.includes(input.requestedModel)
  ) {
    return {
      allowed: false,
      code: 'model_not_allowed',
      reason: `Your ${input.plan.name} plan does not include access to ${input.requestedModel}. Upgrade your plan in Billing to unlock it.`,
      creditsRequired,
      creditsRemaining: null,
    };
  }

  const now = input.nowMs ?? Date.now();
  const todayStr = new Date(now).toISOString().slice(0, 10);
  const dailyUsed =
    input.balance && input.balance.dailyWindowDate === todayStr ? input.balance.dailyRequestsUsed : 0;

  if (entitlements.dailyAiLimit !== null && dailyUsed >= entitlements.dailyAiLimit) {
    return {
      allowed: false,
      code: 'daily_limit',
      reason: `You have reached your ${input.plan.name} daily limit of ${entitlements.dailyAiLimit} AI requests.`,
      creditsRequired,
      creditsRemaining: 0,
    };
  }

  const monthlyAllowance = input.balance?.monthlyAllowance ?? entitlements.monthlyAiCredits;
  if (monthlyAllowance !== null) {
    const bonus = input.balance?.bonusCredits ?? 0;
    const used = input.balance?.creditsUsedPeriod ?? 0;
    const remaining = Math.max(0, monthlyAllowance + bonus - used);
    if (remaining < creditsRequired) {
      return {
        allowed: false,
        code: 'credits_exhausted',
        reason: `Insufficient AI credits (${remaining} remaining, ${creditsRequired} needed). Purchase a credit pack or upgrade your plan in Billing.`,
        creditsRequired,
        creditsRemaining: remaining,
      };
    }
    return { allowed: true, creditsRequired, creditsRemaining: remaining };
  }

  return { allowed: true, creditsRequired, creditsRemaining: null };
}

export function shouldSendCreditWarning(balance: UsageBalanceRecord | null): 'none' | 'low_80' | 'exhausted' {
  if (!balance || balance.monthlyAllowance === null || balance.monthlyAllowance <= 0) return 'none';
  const total = balance.monthlyAllowance + balance.bonusCredits;
  const remaining = total - balance.creditsUsedPeriod;
  if (remaining <= 0) return 'exhausted';
  if (balance.creditsUsedPeriod / total >= 0.8) return 'low_80';
  return 'none';
}

export function formatInvoiceNumber(prefix: string, seq: number): string {
  const cleanPrefix = (prefix || 'AIGO').replace(/[^A-Z0-9-]/gi, '').toUpperCase().slice(0, 12) || 'AIGO';
  const year = new Date().getUTCFullYear();
  return `${cleanPrefix}-${year}-${String(seq).padStart(5, '0')}`;
}

export function computeRevenueAnalytics(input: {
  transactions: BillingTransactionRecord[];
  subscriptions: BillingSubscriptionRecord[];
  plans: BillingPlanRecord[];
  range: '7d' | '30d' | '90d' | 'all';
  nowMs?: number;
}) {
  const now = input.nowMs ?? Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const cutoff =
    input.range === '7d'
      ? now - 7 * dayMs
      : input.range === '30d'
      ? now - 30 * dayMs
      : input.range === '90d'
      ? now - 90 * dayMs
      : 0;

  const rangedTx = input.transactions.filter((t) => t.createdAt >= cutoff);
  const rangedSubs = input.subscriptions.filter((s) => s.createdAt >= cutoff);

  const succeededTx = rangedTx.filter(
    (t) => (t.status === 'succeeded' || t.status === 'partially_refunded' || t.status === 'refunded') && t.kind !== 'refund'
  );
  const failedTx = rangedTx.filter((t) => t.status === 'failed');

  const grossRevenueCents = succeededTx.reduce((sum, t) => sum + t.amountCents, 0);
  const refundTotalsCents = rangedTx.reduce((sum, t) => sum + t.refundedCents, 0);
  const totalRevenueCents = Math.max(0, grossRevenueCents - refundTotalsCents);

  const activeSubs = input.subscriptions.filter(
    (s) => s.status === 'active' || s.status === 'trialing' || s.status === 'grace_period'
  );
  const mrrCents = activeSubs.reduce((sum, s) => {
    const net = Math.max(0, s.unitAmountCents - s.discountAmountCents);
    if (s.billingInterval === 'annual') return sum + Math.round(net / 12);
    if (s.billingInterval === 'free') return sum;
    return sum + net;
  }, 0);
  const arrCents = mrrCents * 12;

  const canceledSubscriptions = input.subscriptions.filter(
    (s) => s.status === 'canceled' && (s.canceledAt ?? s.updatedAt) >= cutoff
  ).length;

  const planLookup = new Map(input.plans.map((p) => [p.id, p.name]));
  const byPlanMap = new Map<string, { planId: string; planName: string; revenueCents: number; transactions: number; activeSubscribers: number }>();
  for (const tx of succeededTx) {
    const key = tx.planId ?? 'credits';
    const label = tx.planId ? planLookup.get(tx.planId) ?? tx.planId : 'Credit Packs';
    const cur = byPlanMap.get(key) ?? { planId: key, planName: label, revenueCents: 0, transactions: 0, activeSubscribers: 0 };
    cur.revenueCents += Math.max(0, tx.amountCents - tx.refundedCents);
    cur.transactions += 1;
    byPlanMap.set(key, cur);
  }
  for (const sub of activeSubs) {
    const cur = byPlanMap.get(sub.planId) ?? {
      planId: sub.planId,
      planName: planLookup.get(sub.planId) ?? sub.planName,
      revenueCents: 0,
      transactions: 0,
      activeSubscribers: 0,
    };
    cur.activeSubscribers += 1;
    byPlanMap.set(sub.planId, cur);
  }

  const byProviderMap = new Map<string, { provider: string; revenueCents: number; transactions: number; failed: number }>();
  for (const tx of rangedTx) {
    if (tx.provider === 'free') continue;
    const cur = byProviderMap.get(tx.provider) ?? {
      provider: tx.provider,
      revenueCents: 0,
      transactions: 0,
      failed: 0,
    };
    if (tx.status === 'failed') {
      cur.failed += 1;
    } else if (tx.kind !== 'refund') {
      cur.revenueCents += Math.max(0, tx.amountCents - tx.refundedCents);
      cur.transactions += 1;
    }
    byProviderMap.set(tx.provider, cur);
  }

  const days = input.range === '7d' ? 7 : input.range === '30d' ? 30 : input.range === '90d' ? 90 : 30;
  const todayUtc = new Date(now);
  const startUtc = Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), todayUtc.getUTCDate());
  const growthMap = new Map<string, number>();
  for (const sub of input.subscriptions) {
    const k = new Date(sub.createdAt).toISOString().slice(0, 10);
    growthMap.set(k, (growthMap.get(k) ?? 0) + 1);
  }
  const growthSeries: Array<{ date: string; label: string; count: number }> = [];
  for (let i = days - 1; i >= 0; i--) {
    const ms = startUtc - i * dayMs;
    const date = new Date(ms).toISOString().slice(0, 10);
    const label = new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    growthSeries.push({ date, label, count: growthMap.get(date) ?? 0 });
  }

  return {
    totalRevenueCents,
    grossRevenueCents,
    refundTotalsCents,
    mrrCents,
    arrCents,
    activeSubscriptions: activeSubs.length,
    newSubscribers: rangedSubs.length,
    canceledSubscriptions,
    failedPayments: failedTx.length,
    revenueByPlan: [...byPlanMap.values()].sort((a, b) => b.revenueCents - a.revenueCents || b.activeSubscribers - a.activeSubscribers),
    providerBreakdown: [...byProviderMap.values()].sort((a, b) => b.revenueCents - a.revenueCents),
    growthSeries,
  };
}

export function buildTransactionsCsv(transactions: BillingTransactionRecord[]): string {
  const headers = [
    'ID',
    'Date (ISO)',
    'User ID',
    'Provider',
    'Reference',
    'Kind',
    'Status',
    'Amount',
    'Discount',
    'Tax',
    'Refunded',
    'Currency',
    'Verified',
  ];
  const rows = transactions.map((t) => [
    t.id,
    new Date(t.createdAt).toISOString(),
    t.userId,
    t.provider,
    t.providerReference,
    t.kind,
    t.status,
    (t.amountCents / 100).toFixed(2),
    (t.discountCents / 100).toFixed(2),
    (t.taxCents / 100).toFixed(2),
    (t.refundedCents / 100).toFixed(2),
    t.currency,
    t.verifiedServerSide ? 'yes' : 'no',
  ]);
  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\r\n');
}

export function isProviderAvailableForCountry(
  provider: PaymentProviderSettingsRecord,
  countryCode: string | null | undefined
): boolean {
  if (!provider.enabled) return false;
  if (!countryCode || provider.supportedCountries.length === 0) return true;
  const upper = countryCode.trim().toUpperCase();
  return provider.supportedCountries.includes(upper);
}
