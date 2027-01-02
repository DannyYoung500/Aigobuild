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

export type CreditPolicyStatus = 'agreed' | 'proposed' | 'pending';
export type CreditOperationType = 'build' | 'edit' | 'chat' | 'fix_error' | 'image_gen' | 'video_gen';
export type BuildComplexity = 'simple' | 'standard' | 'complex' | 'major_rebuild';
export type EditComplexity = 'small' | 'medium' | 'major';
export type ChatComplexity = 'simple' | 'technical' | 'code_explanation' | 'complex_code' | 'large_analysis' | 'agent_task';
export type FixComplexity = 'small' | 'medium' | 'complex' | 'multiple';
export type ImageQuality = 'standard' | 'high_quality' | 'premium';
export type VideoQuality = 'basic' | 'standard' | 'premium';
export type CreditSpendingOrder = 'subscription_first' | 'purchased_first' | 'expiring_soonest';
export type ModelTier = 'free' | 'standard' | 'advanced';
export type HostingPricingModel =
  | 'included_with_overage'
  | 'separate_subscription'
  | 'pay_as_you_go'
  | 'hybrid';

export interface CreditPolicyRulesRecord {
  build: {
    status: CreditPolicyStatus;
    pricingStatus: CreditPolicyStatus;
    simple: number;
    standard: number;
    complex: number;
    majorRebuild: number;
    includedRetries: number;
    chargeOnFailedAttemptAfterRetry: boolean;
    requireApprovalAboveBase: boolean;
  };
  edit: {
    status: CreditPolicyStatus;
    pricingStatus: CreditPolicyStatus;
    small: number;
    medium: number;
    major: number;
    requireApprovalAboveBase: boolean;
    chargeFailedEdit: boolean;
  };
  chat: {
    status: CreditPolicyStatus;
    pricingStatus: CreditPolicyStatus;
    simple: number;
    technical: number;
    codeExplanation: number;
    complexCode: number;
    largeAnalysis: number;
    requireApprovalForAgent: boolean;
  };
  fixError: {
    status: CreditPolicyStatus;
    pricingStatus: CreditPolicyStatus;
    small: number;
    medium: number;
    complex: number;
    includedRetries: number;
    chargeOnFailedAttemptAfterRetry: boolean;
    requireApprovalForMultiple: boolean;
  };
  imageStudio: {
    status: CreditPolicyStatus;
    pricingStatus: CreditPolicyStatus;
    standard: number;
    highQuality: number;
    premium: number;
    upscaleAddon: number;
    variation: number;
    backgroundRemoval: number;
    releaseOnFailure: boolean;
    bundles: Array<{ id: string; name: string; quantity: number; priceCredits: number }>;
  };
  videoStudio: {
    status: CreditPolicyStatus;
    pricingStatus: CreditPolicyStatus;
    basic5s: number;
    basic10s: number;
    standard5s: number;
    standard10s: number;
    premium5s: number;
    premium10s: number;
    releaseOnFailure: boolean;
    bundles: Array<{ id: string; name: string; credits: number; intendedUse: string }>;
  };
  wallet: {
    status: CreditPolicyStatus;
    paidRolloverMonths: number;
    freeRolloverAllowed: boolean;
    spendingOrder: CreditSpendingOrder;
    purchasedCreditExpiryDays: number | null;
    separateBucketsEnabled: boolean;
    lowCreditWarningPercent: number;
  };
  modelTiers: {
    freeModels: string[];
    standardModels: string[];
    advancedModels: string[];
    noSilentPaidFallbackForFree: boolean;
  };
  publishedBadge: {
    status: CreditPolicyStatus;
    text: string;
    position: 'bottom-right' | 'bottom-left';
    linkUrl: string;
    trackClickAnalytics: boolean;
  };
  hosting: {
    status: 'pending' | 'agreed';
    selectedModel: HostingPricingModel;
    notes: string;
  };
  updatedBy: string | null;
  updatedAt: number;
}

export interface CreditReservationRecord {
  id: string;
  userId: string;
  workspaceId: string | null;
  projectId: string | null;
  idempotencyKey: string;
  operationType: CreditOperationType;
  complexity: string;
  model: string;
  reservedCredits: number;
  approvedCredits: number;
  chargedCredits: number;
  attemptsUsed: number;
  maxRetries: number;
  status: 'reserved' | 'settled' | 'released' | 'failed_attempt_charged';
  bucketBreakdown: { subscription: number; purchased: number } | null;
  reason: string;
  createdAt: number;
  updatedAt: number;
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
  publishedBadgeRequired?: boolean;
  githubSyncIncluded?: boolean;
  modelTier?: ModelTier;
  rolloverMonths?: number;
  extraSeatPriceCents?: number | null;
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
  checkoutEnabled?: boolean;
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
  subscriptionCredits?: number;
  purchasedCredits?: number;
  reservedCredits?: number;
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
  feature:
    | 'ai_build'
    | 'ai_chat'
    | 'image_gen'
    | 'video_gen'
    | 'ai_edit'
    | 'fix_error'
    | 'credit_grant'
    | 'credit_purchase'
    | 'plan_reset'
    | 'refund_adjustment';
  model: string | null;
  creditsDelta: number;
  balanceAfter: number;
  referenceId: string | null;
  description: string;
  operationType?: string;
  complexityClass?: string;
  idempotencyKey?: string;
  status?: 'reserved' | 'settled' | 'released' | 'failed_attempt_charged';
  reason?: string;
  bucketBreakdown?: { subscription: number; purchased: number };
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
  creditPolicy?: CreditPolicyRulesRecord;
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
  creditReservations?: CreditReservationRecord[];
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
    creditPolicy: defaultCreditPolicyRules(),
    updatedBy: null,
    updatedAt: 0,
  };
}

/**
 * Default policy rules derived directly from the AigoBuild Credits, Pricing & Platform Cost Rules PDF.
 * Every section retains its explicit status ('agreed' | 'proposed' | 'pending') and is owner-editable.
 */
export function defaultCreditPolicyRules(): CreditPolicyRulesRecord {
  return {
    build: {
      status: 'agreed',
      pricingStatus: 'proposed',
      simple: 3,
      standard: 5,
      complex: 8,
      majorRebuild: 12,
      includedRetries: 1,
      chargeOnFailedAttemptAfterRetry: true,
      requireApprovalAboveBase: true,
    },
    edit: {
      status: 'agreed',
      pricingStatus: 'proposed',
      small: 1,
      medium: 2,
      major: 4,
      requireApprovalAboveBase: true,
      chargeFailedEdit: false,
    },
    chat: {
      status: 'agreed',
      pricingStatus: 'proposed',
      simple: 0.2,
      technical: 0.2,
      codeExplanation: 0.2,
      complexCode: 0.2,
      largeAnalysis: 0.2,
      requireApprovalForAgent: true,
    },
    fixError: {
      status: 'agreed',
      pricingStatus: 'proposed',
      small: 1,
      medium: 2,
      complex: 4,
      includedRetries: 1,
      chargeOnFailedAttemptAfterRetry: true,
      requireApprovalForMultiple: true,
    },
    imageStudio: {
      status: 'agreed',
      pricingStatus: 'proposed',
      standard: 2,
      highQuality: 4,
      premium: 6,
      upscaleAddon: 2,
      variation: 1,
      backgroundRemoval: 1,
      releaseOnFailure: true,
      bundles: [
        { id: 'img_starter', name: 'Starter Pack', quantity: 5, priceCredits: 9 },
        { id: 'img_creator', name: 'Creator Pack', quantity: 10, priceCredits: 17 },
        { id: 'img_studio', name: 'Studio Pack', quantity: 25, priceCredits: 40 },
      ],
    },
    videoStudio: {
      status: 'agreed',
      pricingStatus: 'proposed',
      basic5s: 8,
      basic10s: 14,
      standard5s: 12,
      standard10s: 20,
      premium5s: 18,
      premium10s: 32,
      releaseOnFailure: true,
      bundles: [
        { id: 'vid_creator', name: 'Creator', credits: 40, intendedUse: 'A few short videos' },
        { id: 'vid_studio', name: 'Studio', credits: 100, intendedUse: 'Regular content creation' },
        { id: 'vid_pro', name: 'Professional', credits: 250, intendedUse: 'Frequent video production' },
        { id: 'vid_agency', name: 'Agency', credits: 500, intendedUse: 'Larger creative workloads' },
      ],
    },
    wallet: {
      status: 'pending',
      paidRolloverMonths: 2,
      freeRolloverAllowed: false,
      spendingOrder: 'subscription_first',
      purchasedCreditExpiryDays: null,
      separateBucketsEnabled: true,
      lowCreditWarningPercent: 80,
    },
    modelTiers: {
      freeModels: [
        'auto',
        'llama-3.3-70b-versatile',
        'openai/gpt-oss-120b',
        'openai/gpt-oss-20b',
        'llama-3.1-8b-instant',
        'gemini-helium',
      ],
      standardModels: ['auto', 'gemini-helium', 'gpt-4o-mini'],
      advancedModels: ['auto', 'gemini-helium', 'gpt-4o-mini', 'claude-3-5-sonnet-latest'],
      noSilentPaidFallbackForFree: true,
    },
    publishedBadge: {
      status: 'agreed',
      text: 'Edit with AigoBuild',
      position: 'bottom-right',
      linkUrl: 'https://aigobuild.app',
      trackClickAnalytics: true,
    },
    hosting: {
      status: 'pending',
      selectedModel: 'hybrid',
      notes: 'Hosting costs stay strictly separate from AI credits and require measurable usage pricing approval before launch.',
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
        mkFeature('20 monthly AI credits (no rollover)', 0),
        mkFeature('Free AI models only; Auto never falls back to paid models', 1),
        mkFeature('Basic project creation and previews', 2),
        mkFeature('Limited project storage', 3),
      ],
      entitlements: {
        monthlyAiCredits: 20,
        dailyAiLimit: null,
        maxProjects: 3,
        storageLimitMb: 100,
        aiGenerationLimit: null,
        imageGenerationLimit: null,
        maxTeamMembers: 1,
        creditsPerBuild: 5,
        creditsPerChat: 0.2,
        creditsPerImage: 2,
        creditExpirationDays: 30,
        resetSchedule: 'monthly',
        priorityProcessing: false,
        customIntegrations: false,
        publishedBadgeRequired: true,
        githubSyncIncluded: false,
        modelTier: 'free',
        rolloverMonths: 0,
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
        creditsPerChat: 0.2,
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
        creditsPerChat: 0.2,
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
        creditsPerChat: 0.2,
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
        creditsPerChat: 0.2,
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

export function getFreePlanOrDefault(
  plans: BillingPlanRecord[],
  actorEmail = 'system',
  nowMs = Date.now()
): BillingPlanRecord {
  const configuredFreePlan = plans.find((plan) => plan.isFree && !plan.archived);
  let sequence = 0;
  const plan = configuredFreePlan ??
    buildSpecDraftPlans(actorEmail, nowMs, (prefix) => prefix + '_free_default_' + (++sequence))[0];

  // Keep the Free tier aligned with the platform's approved wallet rules even when
  // an older draft plan is still present in the local store or billing catalogue.
  return {
    ...plan,
    isFree: true,
    priceMonthlyCents: 0,
    priceAnnualCents: 0,
    entitlements: {
      ...plan.entitlements,
      monthlyAiCredits: 20,
      dailyAiLimit: null,
      creditsPerBuild: 5,
      creditsPerChat: 0.2,
      creditExpirationDays: 30,
      resetSchedule: 'monthly',
      publishedBadgeRequired: true,
      githubSyncIncluded: false,
      modelTier: 'free',
      rolloverMonths: 0,
    },
  };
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
      : 0.2;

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

// ============================================================================
// CREDITS, PRICING & PLATFORM COST RULES ENGINE (Spec Sections 1–12)
// ============================================================================

export function getCreditPolicy(settings: BillingSettingsRecord | null | undefined): CreditPolicyRulesRecord {
  const base = defaultCreditPolicyRules();
  const cur = settings?.creditPolicy;
  if (!cur) return base;
  return {
    ...base,
    ...cur,
    build: { ...base.build, ...cur.build },
    edit: { ...base.edit, ...cur.edit },
    chat: { ...base.chat, ...cur.chat, simple: 0.2, technical: 0.2, codeExplanation: 0.2, complexCode: 0.2, largeAnalysis: 0.2 },
    fixError: { ...base.fixError, ...cur.fixError },
    imageStudio: { ...base.imageStudio, ...cur.imageStudio },
    videoStudio: { ...base.videoStudio, ...cur.videoStudio },
    wallet: { ...base.wallet, ...cur.wallet },
    modelTiers: { ...base.modelTiers, ...cur.modelTiers },
    publishedBadge: { ...base.publishedBadge, ...cur.publishedBadge },
    hosting: { ...base.hosting, ...cur.hosting },
  };
}

export function getPlanEntitlementFlags(plan: BillingPlanRecord | null): {
  badgeRequired: boolean;
  githubSyncAllowed: boolean;
  modelTier: ModelTier;
  rolloverMonths: number;
} {
  if (!plan) {
    return {
      badgeRequired: true,
      githubSyncAllowed: false,
      modelTier: 'free',
      rolloverMonths: 0,
    };
  }
  const slug = (plan.slug || plan.name || '').toLowerCase();
  const isFree = plan.isFree || slug.includes('free');
  const isStarter = slug.includes('starter');
  const isProOrHigher = slug.includes('pro') || slug.includes('business') || slug.includes('enterprise') || plan.isCustomPricing;

  const badgeRequired =
    typeof plan.entitlements.publishedBadgeRequired === 'boolean'
      ? plan.entitlements.publishedBadgeRequired
      : isFree || isStarter || !isProOrHigher;

  const githubSyncAllowed =
    typeof plan.entitlements.githubSyncIncluded === 'boolean'
      ? plan.entitlements.githubSyncIncluded
      : isProOrHigher;

  const modelTier: ModelTier =
    plan.entitlements.modelTier ?? (isFree ? 'free' : isStarter ? 'standard' : 'advanced');

  const rolloverMonths =
    typeof plan.entitlements.rolloverMonths === 'number'
      ? plan.entitlements.rolloverMonths
      : isFree
      ? 0
      : 2;

  return { badgeRequired, githubSyncAllowed, modelTier, rolloverMonths };
}

export function isModelAllowedForPlan(input: {
  plan: BillingPlanRecord | null;
  requestedModel: string;
  policy: CreditPolicyRulesRecord;
}): { allowed: boolean; tier: ModelTier; reason?: string } {
  const flags = getPlanEntitlementFlags(input.plan);
  if (!input.plan || input.requestedModel === 'auto') {
    return { allowed: true, tier: flags.modelTier };
  }

  const tier = flags.modelTier;
  const tierAllowedList =
    tier === 'free'
      ? input.policy.modelTiers.freeModels
      : tier === 'standard'
      ? input.policy.modelTiers.standardModels
      : input.policy.modelTiers.advancedModels;

  // Explicit plan allowedModels list takes precedence when configured by owner
  const explicit = Array.isArray(input.plan.allowedModels) && input.plan.allowedModels.length > 0
    ? input.plan.allowedModels
    : tierAllowedList;

  if (explicit.includes(input.requestedModel)) {
    // Free tier safeguard: never silently permit paid-only models even if misconfigured unless explicitly free-listed
    if (
      flags.modelTier === 'free' &&
      input.policy.modelTiers.noSilentPaidFallbackForFree &&
      !input.policy.modelTiers.freeModels.includes(input.requestedModel)
    ) {
      return {
        allowed: false,
        tier,
        reason: `Free plan allows Free models only (${input.policy.modelTiers.freeModels.join(', ')}). No silent paid-model fallback is permitted.`,
      };
    }
    return { allowed: true, tier };
  }

  return {
    allowed: false,
    tier,
    reason: `Your ${input.plan.name} plan (${tier} tier) does not include access to ${input.requestedModel}. Upgrade your plan in Billing to unlock it.`,
  };
}

const roundCreditAmount = (value: number): number => Math.round(value * 100) / 100;

export function getWalletBuckets(balance: UsageBalanceRecord | null): {
  subscriptionCredits: number;
  purchasedCredits: number;
  reservedCredits: number;
  availableCredits: number | null;
} {
  if (!balance) {
    return {
      subscriptionCredits: 0,
      purchasedCredits: 0,
      reservedCredits: 0,
      availableCredits: null,
    };
  }
  const reservedCredits = Math.max(0, roundCreditAmount(balance.reservedCredits ?? 0));
  if (balance.monthlyAllowance === null && balance.subscriptionCredits === undefined) {
    return {
      subscriptionCredits: 0,
      purchasedCredits: Math.max(0, roundCreditAmount(balance.purchasedCredits ?? balance.bonusCredits ?? 0)),
      reservedCredits,
      availableCredits: null,
    };
  }
  const subscriptionCredits =
    typeof balance.subscriptionCredits === 'number'
      ? Math.max(0, roundCreditAmount(balance.subscriptionCredits))
      : Math.max(0, roundCreditAmount((balance.monthlyAllowance ?? 0) - balance.creditsUsedPeriod));
  const purchasedCredits =
    typeof balance.purchasedCredits === 'number'
      ? Math.max(0, roundCreditAmount(balance.purchasedCredits))
      : Math.max(0, roundCreditAmount(balance.bonusCredits ?? 0));
  const availableCredits = Math.max(0, subscriptionCredits + purchasedCredits - reservedCredits);
  return { subscriptionCredits, purchasedCredits, reservedCredits, availableCredits };
}

export function estimateOperationCredits(input: {
  policy: CreditPolicyRulesRecord;
  operationType: CreditOperationType;
  complexity?: string;
  quality?: ImageQuality | VideoQuality;
  durationSec?: 5 | 10;
  quantity?: number;
  upscale?: boolean;
  backgroundRemoval?: boolean;
}): {
  label: string;
  complexity: string;
  baseCredits: number;
  estimatedCredits: number;
  requiresApproval: boolean;
  includedRetries: number;
  chargeOnFailedAiAttempt: boolean;
  ruleStatus: CreditPolicyStatus;
  pricingStatus: CreditPolicyStatus;
  notes: string[];
} {
  const { policy } = input;
  const qty = Math.max(1, Math.min(50, Math.round(input.quantity ?? 1)));
  const notes: string[] = [];

  if (input.operationType === 'build') {
    const cx = (input.complexity || 'standard') as BuildComplexity;
    const baseCredits =
      cx === 'simple'
        ? policy.build.simple
        : cx === 'complex'
        ? policy.build.complex
        : cx === 'major_rebuild'
        ? policy.build.majorRebuild
        : policy.build.standard;
    notes.push('Includes 1 automatic retry at no extra charge if the first AI attempt fails.');
    if (policy.build.chargeOnFailedAttemptAfterRetry) {
      notes.push('If both AI attempts fail, the approved build credits are charged. Platform failures before AI runs release your reservation.');
    }
    return {
      label: `${cx.replace('_', ' ')} build`,
      complexity: cx,
      baseCredits,
      estimatedCredits: baseCredits,
      requiresApproval: policy.build.requireApprovalAboveBase && cx !== 'simple',
      includedRetries: policy.build.includedRetries,
      chargeOnFailedAiAttempt: policy.build.chargeOnFailedAttemptAfterRetry,
      ruleStatus: policy.build.status,
      pricingStatus: policy.build.pricingStatus,
      notes,
    };
  }

  if (input.operationType === 'edit') {
    const cx = (input.complexity || 'small') as EditComplexity;
    const baseCredits =
      cx === 'major'
        ? policy.edit.major
        : cx === 'medium'
        ? policy.edit.medium
        : policy.edit.small;
    notes.push('Existing project is preserved; extra scope always asks for approval first.');
    return {
      label: `${cx} edit`,
      complexity: cx,
      baseCredits,
      estimatedCredits: baseCredits,
      requiresApproval: policy.edit.requireApprovalAboveBase && cx === 'major',
      includedRetries: 0,
      chargeOnFailedAiAttempt: policy.edit.chargeFailedEdit,
      ruleStatus: policy.edit.status,
      pricingStatus: policy.edit.pricingStatus,
      notes,
    };
  }

  if (input.operationType === 'fix_error') {
    const cx = (input.complexity || 'small') as FixComplexity;
    const baseCredits =
      cx === 'complex'
        ? policy.fixError.complex
        : cx === 'medium'
        ? policy.fixError.medium
        : cx === 'multiple'
        ? policy.fixError.complex
        : policy.fixError.small;
    notes.push('Includes 1 free automatic retry inside your approved fix budget.');
    if (cx === 'multiple') {
      notes.push('Multiple interconnected errors require explicit approval before execution.');
    }
    return {
      label: cx === 'multiple' ? 'Multiple interconnected errors' : `${cx} error fix`,
      complexity: cx,
      baseCredits,
      estimatedCredits: baseCredits,
      requiresApproval: cx === 'multiple' ? policy.fixError.requireApprovalForMultiple : false,
      includedRetries: policy.fixError.includedRetries,
      chargeOnFailedAiAttempt: policy.fixError.chargeOnFailedAttemptAfterRetry,
      ruleStatus: policy.fixError.status,
      pricingStatus: policy.fixError.pricingStatus,
      notes,
    };
  }

  if (input.operationType === 'image_gen') {
    const q = (input.quality || 'standard') as ImageQuality;
    const perImage =
      q === 'premium'
        ? policy.imageStudio.premium
        : q === 'high_quality'
        ? policy.imageStudio.highQuality
        : policy.imageStudio.standard;
    const addons =
      (input.upscale ? policy.imageStudio.upscaleAddon : 0) +
      (input.backgroundRemoval ? policy.imageStudio.backgroundRemoval : 0);
    const total = (perImage + addons) * qty;
    notes.push('Charged per successful image only; failed generations release reserved credits.');
    return {
      label: `${q.replace('_', ' ')} image${qty > 1 ? ` ×${qty}` : ''}`,
      complexity: q,
      baseCredits: perImage,
      estimatedCredits: total,
      requiresApproval: q === 'premium' || Boolean(input.upscale) || qty > 1,
      includedRetries: 0,
      chargeOnFailedAiAttempt: !policy.imageStudio.releaseOnFailure,
      ruleStatus: policy.imageStudio.status,
      pricingStatus: policy.imageStudio.pricingStatus,
      notes,
    };
  }

  if (input.operationType === 'video_gen') {
    const q = (input.quality || 'standard') as VideoQuality;
    const dur = input.durationSec === 10 ? 10 : 5;
    const unit =
      q === 'premium'
        ? dur === 10
          ? policy.videoStudio.premium10s
          : policy.videoStudio.premium5s
        : q === 'basic'
        ? dur === 10
          ? policy.videoStudio.basic10s
          : policy.videoStudio.basic5s
        : dur === 10
        ? policy.videoStudio.standard10s
        : policy.videoStudio.standard5s;
    notes.push('Preliminary proposal — charged on successful generation; failed generations release reserved credits.');
    return {
      label: `${q} video (${dur}s)${qty > 1 ? ` ×${qty}` : ''}`,
      complexity: `${q}_${dur}s`,
      baseCredits: unit,
      estimatedCredits: unit * qty,
      requiresApproval: true,
      includedRetries: 0,
      chargeOnFailedAiAttempt: !policy.videoStudio.releaseOnFailure,
      ruleStatus: policy.videoStudio.status,
      pricingStatus: policy.videoStudio.pricingStatus,
      notes,
    };
  }

  // chat
  const cx = (input.complexity || 'simple') as ChatComplexity;
  const baseCredits =
    cx === 'large_analysis'
      ? policy.chat.largeAnalysis
      : cx === 'complex_code'
      ? policy.chat.complexCode
      : cx === 'agent_task'
      ? policy.chat.largeAnalysis
      : cx === 'technical'
      ? policy.chat.technical
      : cx === 'code_explanation'
      ? policy.chat.codeExplanation
      : policy.chat.simple;
  notes.push('Charged per completed AI response (no double charge for internal retries).');
  return {
    label: cx.replace(/_/g, ' '),
    complexity: cx,
    baseCredits,
    estimatedCredits: baseCredits,
    requiresApproval: cx === 'agent_task' && policy.chat.requireApprovalForAgent,
    includedRetries: 0,
    chargeOnFailedAiAttempt: false,
    ruleStatus: policy.chat.status,
    pricingStatus: policy.chat.pricingStatus,
    notes,
  };
}

export function allocateBucketDeduction(input: {
  amount: number;
  subscriptionCredits: number;
  purchasedCredits: number;
  spendingOrder: CreditSpendingOrder;
}): { subscription: number; purchased: number; shortfall: number } {
  const need = Math.max(0, roundCreditAmount(input.amount));
  const subAvail = Math.max(0, roundCreditAmount(input.subscriptionCredits));
  const purAvail = Math.max(0, roundCreditAmount(input.purchasedCredits));

  if (input.spendingOrder === 'purchased_first') {
    const purchased = Math.min(purAvail, need);
    const rem = need - purchased;
    const subscription = Math.min(subAvail, rem);
    return { subscription, purchased, shortfall: Math.max(0, rem - subscription) };
  }

  // Default: subscription_first (and expiring_soonest uses subscription first until expiry buckets are confirmed)
  const subscription = Math.min(subAvail, need);
  const rem = need - subscription;
  const purchased = Math.min(purAvail, rem);
  return { subscription, purchased, shortfall: Math.max(0, rem - purchased) };
}

export function reserveCreditsAtomic(input: {
  balance: UsageBalanceRecord;
  plan: BillingPlanRecord | null;
  policy: CreditPolicyRulesRecord;
  reservations: CreditReservationRecord[];
  userId: string;
  workspaceId: string | null;
  projectId: string | null;
  idempotencyKey: string;
  operationType: CreditOperationType;
  complexity: string;
  model: string;
  amount: number;
  approvedCredits?: number;
  maxRetries?: number;
  nowMs?: number;
  makeId?: (prefix: string) => string;
}): {
  ok: boolean;
  deduplicated?: boolean;
  reservation?: CreditReservationRecord;
  code?: 'model_not_allowed' | 'credits_exhausted' | 'approval_required';
  error?: string;
} {
  const now = input.nowMs ?? Date.now();
  const makeId = input.makeId ?? ((p) => `${p}_${crypto.randomBytes(6).toString('hex')}`);

  // Idempotency check prevents duplicate reservations or charges on double-clicks/retries
  const existing = input.reservations.find(
    (r) => r.userId === input.userId && r.idempotencyKey === input.idempotencyKey
  );
  if (existing) {
    return { ok: true, deduplicated: true, reservation: existing };
  }

  const modelCheck = isModelAllowedForPlan({
    plan: input.plan,
    requestedModel: input.model,
    policy: input.policy,
  });
  if (!modelCheck.allowed) {
    return { ok: false, code: 'model_not_allowed', error: modelCheck.reason };
  }

  const needed = Math.max(0, roundCreditAmount(input.amount));
  const approved = typeof input.approvedCredits === 'number' ? Math.max(0, roundCreditAmount(input.approvedCredits)) : needed;
  if (needed > approved) {
    return {
      ok: false,
      code: 'approval_required',
      error: `This operation requires ${needed} credits, exceeding your approved budget of ${approved} credits. Please approve the updated estimate first.`,
    };
  }

  // Synchronize explicit wallet buckets if upgrading an older balance record
  const buckets = getWalletBuckets(input.balance);
  if (buckets.availableCredits !== null && buckets.availableCredits < needed) {
    return {
      ok: false,
      code: 'credits_exhausted',
      error: `Insufficient available credits (${buckets.availableCredits} available, ${needed} required; ${buckets.reservedCredits} currently reserved).`,
    };
  }

  if (input.balance.monthlyAllowance !== null && input.balance.subscriptionCredits === undefined) {
    input.balance.subscriptionCredits = buckets.subscriptionCredits;
    input.balance.purchasedCredits = buckets.purchasedCredits;
  }
  input.balance.reservedCredits = buckets.reservedCredits + needed;
  input.balance.updatedAt = now;

  const reservation: CreditReservationRecord = {
    id: makeId('res'),
    userId: input.userId,
    workspaceId: input.workspaceId,
    projectId: input.projectId,
    idempotencyKey: input.idempotencyKey,
    operationType: input.operationType,
    complexity: input.complexity,
    model: input.model,
    reservedCredits: needed,
    approvedCredits: approved,
    chargedCredits: 0,
    attemptsUsed: 0,
    maxRetries: Math.max(0, input.maxRetries ?? 0),
    status: 'reserved',
    bucketBreakdown: null,
    reason: `Reserved for ${input.operationType} (${input.complexity})`,
    createdAt: now,
    updatedAt: now,
  };
  input.reservations.unshift(reservation);
  if (input.reservations.length > 5000) {
    input.reservations.length = 5000;
  }

  return { ok: true, reservation };
}

export function settleCreditReservation(input: {
  balance: UsageBalanceRecord;
  reservation: CreditReservationRecord;
  ledger: UsageLedgerRecord[];
  policy: CreditPolicyRulesRecord;
  actualCredits?: number;
  status?: 'settled' | 'failed_attempt_charged';
  description?: string;
  nowMs?: number;
  makeId?: (prefix: string) => string;
}): {
  ok: boolean;
  alreadyFinalized?: boolean;
  chargedCredits: number;
  releasedCredits: number;
  ledgerEntry?: UsageLedgerRecord;
} {
  if (input.reservation.status !== 'reserved') {
    return {
      ok: true,
      alreadyFinalized: true,
      chargedCredits: input.reservation.chargedCredits,
      releasedCredits: Math.max(0, input.reservation.reservedCredits - input.reservation.chargedCredits),
    };
  }

  const now = input.nowMs ?? Date.now();
  const makeId = input.makeId ?? ((p) => `${p}_${crypto.randomBytes(6).toString('hex')}`);

  // Hard cap: never exceed the customer's approved/reserved credit budget!
  const cap = Math.min(input.reservation.reservedCredits, input.reservation.approvedCredits);
  const charge = Math.max(0, Math.min(cap, roundCreditAmount(input.actualCredits ?? input.reservation.reservedCredits)));
  const released = Math.max(0, input.reservation.reservedCredits - charge);

  const curReserved = Math.max(0, roundCreditAmount(input.balance.reservedCredits ?? 0));
  input.balance.reservedCredits = Math.max(0, curReserved - input.reservation.reservedCredits);

  const subAvail =
    typeof input.balance.subscriptionCredits === 'number'
      ? Math.max(0, roundCreditAmount(input.balance.subscriptionCredits))
      : input.balance.monthlyAllowance === null
      ? 0
      : Math.max(0, roundCreditAmount(input.balance.monthlyAllowance - input.balance.creditsUsedPeriod));
  const purAvail =
    typeof input.balance.purchasedCredits === 'number'
      ? Math.max(0, roundCreditAmount(input.balance.purchasedCredits))
      : Math.max(0, roundCreditAmount(input.balance.bonusCredits ?? 0));

  const split = allocateBucketDeduction({
    amount: charge,
    subscriptionCredits: subAvail,
    purchasedCredits: purAvail,
    spendingOrder: input.policy.wallet.spendingOrder,
  });

  if (input.balance.monthlyAllowance !== null || typeof input.balance.subscriptionCredits === 'number') {
    input.balance.subscriptionCredits = Math.max(0, subAvail - split.subscription);
  }
  input.balance.purchasedCredits = Math.max(0, purAvail - split.purchased);
  input.balance.bonusCredits = Math.max(0, input.balance.purchasedCredits);
  input.balance.creditsUsedPeriod += charge;
  input.balance.dailyRequestsUsed += 1;
  if (input.reservation.operationType === 'image_gen') {
    input.balance.imageGenerationsUsed += 1;
  }
  input.balance.updatedAt = now;

  const finalStatus = input.status ?? 'settled';
  input.reservation.chargedCredits = charge;
  input.reservation.status = finalStatus;
  input.reservation.bucketBreakdown = { subscription: split.subscription, purchased: split.purchased };
  input.reservation.reason =
    input.description ||
    (finalStatus === 'failed_attempt_charged'
      ? `Charged approved credits after unsuccessful AI attempt (${input.reservation.attemptsUsed} attempt(s))`
      : `Settled ${charge} credit(s) for ${input.reservation.operationType}`);
  input.reservation.updatedAt = now;

  const bucketsAfter = getWalletBuckets(input.balance);
  const feature: UsageLedgerRecord['feature'] =
    input.reservation.operationType === 'build'
      ? 'ai_build'
      : input.reservation.operationType === 'edit'
      ? 'ai_edit'
      : input.reservation.operationType === 'fix_error'
      ? 'fix_error'
      : input.reservation.operationType === 'image_gen'
      ? 'image_gen'
      : input.reservation.operationType === 'video_gen'
      ? 'video_gen'
      : 'ai_chat';

  const entry: UsageLedgerRecord = {
    id: makeId('ul'),
    userId: input.reservation.userId,
    workspaceId: input.reservation.workspaceId,
    projectId: input.reservation.projectId,
    feature,
    model: input.reservation.model,
    creditsDelta: -charge,
    balanceAfter: bucketsAfter.availableCredits ?? input.balance.bonusCredits,
    referenceId: input.reservation.id,
    description: input.reservation.reason.slice(0, 180),
    operationType: input.reservation.operationType,
    complexityClass: input.reservation.complexity,
    idempotencyKey: input.reservation.idempotencyKey,
    status: finalStatus,
    reason: input.reservation.reason,
    bucketBreakdown: { subscription: split.subscription, purchased: split.purchased },
    createdAt: now,
  };
  input.ledger.unshift(entry);
  if (input.ledger.length > 5000) input.ledger.length = 5000;

  return { ok: true, chargedCredits: charge, releasedCredits: released, ledgerEntry: entry };
}

export function releaseCreditReservation(input: {
  balance: UsageBalanceRecord;
  reservation: CreditReservationRecord;
  ledger: UsageLedgerRecord[];
  reason: string;
  nowMs?: number;
  makeId?: (prefix: string) => string;
}): { ok: boolean; alreadyFinalized?: boolean; releasedCredits: number; ledgerEntry?: UsageLedgerRecord } {
  if (input.reservation.status !== 'reserved') {
    return { ok: true, alreadyFinalized: true, releasedCredits: 0 };
  }
  const now = input.nowMs ?? Date.now();
  const makeId = input.makeId ?? ((p) => `${p}_${crypto.randomBytes(6).toString('hex')}`);

  const released = input.reservation.reservedCredits;
  const curReserved = Math.max(0, roundCreditAmount(input.balance.reservedCredits ?? 0));
  input.balance.reservedCredits = Math.max(0, curReserved - released);
  input.balance.updatedAt = now;

  input.reservation.status = 'released';
  input.reservation.chargedCredits = 0;
  input.reservation.reason = input.reason.slice(0, 180);
  input.reservation.updatedAt = now;

  const bucketsAfter = getWalletBuckets(input.balance);
  const feature: UsageLedgerRecord['feature'] =
    input.reservation.operationType === 'build'
      ? 'ai_build'
      : input.reservation.operationType === 'edit'
      ? 'ai_edit'
      : input.reservation.operationType === 'fix_error'
      ? 'fix_error'
      : input.reservation.operationType === 'image_gen'
      ? 'image_gen'
      : input.reservation.operationType === 'video_gen'
      ? 'video_gen'
      : 'ai_chat';

  const entry: UsageLedgerRecord = {
    id: makeId('ul'),
    userId: input.reservation.userId,
    workspaceId: input.reservation.workspaceId,
    projectId: input.reservation.projectId,
    feature,
    model: input.reservation.model,
    creditsDelta: 0,
    balanceAfter: bucketsAfter.availableCredits ?? input.balance.bonusCredits,
    referenceId: input.reservation.id,
    description: `Reservation released: ${input.reason}`.slice(0, 180),
    operationType: input.reservation.operationType,
    complexityClass: input.reservation.complexity,
    idempotencyKey: input.reservation.idempotencyKey,
    status: 'released',
    reason: input.reason,
    createdAt: now,
  };
  input.ledger.unshift(entry);
  if (input.ledger.length > 5000) input.ledger.length = 5000;

  return { ok: true, releasedCredits: released, ledgerEntry: entry };
}

/**
 * Applies the agreed failed-attempt rule for Build / Fix Error operations:
 * - Pre-AI platform failure releases the reservation (never charge!).
 * - Actual unsuccessful AI attempt allows `maxRetries` (1 free retry) inside the same approved budget.
 * - If all attempts fail after AI ran, settles the original approved credits with status `failed_attempt_charged`.
 */
export function recordFailedAiAttempt(input: {
  balance: UsageBalanceRecord;
  reservation: CreditReservationRecord;
  ledger: UsageLedgerRecord[];
  policy: CreditPolicyRulesRecord;
  aiAttempted: boolean;
  reason: string;
  nowMs?: number;
}): {
  action: 'released_platform_failure' | 'retry_allowed' | 'charged_after_retries' | 'already_finalized';
  retriesRemaining: number;
  chargedCredits: number;
} {
  if (input.reservation.status !== 'reserved') {
    return {
      action: 'already_finalized',
      retriesRemaining: 0,
      chargedCredits: input.reservation.chargedCredits,
    };
  }
  const now = input.nowMs ?? Date.now();
  if (!input.aiAttempted) {
    releaseCreditReservation({
      balance: input.balance,
      reservation: input.reservation,
      ledger: input.ledger,
      reason: `Platform failure before AI attempt: ${input.reason}`,
      nowMs: now,
    });
    return { action: 'released_platform_failure', retriesRemaining: 0, chargedCredits: 0 };
  }

  input.reservation.attemptsUsed += 1;
  input.reservation.updatedAt = now;
  const maxAttempts = 1 + Math.max(0, input.reservation.maxRetries);
  if (input.reservation.attemptsUsed < maxAttempts) {
    return {
      action: 'retry_allowed',
      retriesRemaining: maxAttempts - input.reservation.attemptsUsed,
      chargedCredits: 0,
    };
  }

  const shouldCharge =
    input.reservation.operationType === 'build'
      ? input.policy.build.chargeOnFailedAttemptAfterRetry
      : input.reservation.operationType === 'fix_error'
      ? input.policy.fixError.chargeOnFailedAttemptAfterRetry
      : input.reservation.operationType === 'edit'
      ? input.policy.edit.chargeFailedEdit
      : false;

  if (!shouldCharge) {
    releaseCreditReservation({
      balance: input.balance,
      reservation: input.reservation,
      ledger: input.ledger,
      reason: `Released after unsuccessful ${input.reservation.operationType} attempt: ${input.reason}`,
      nowMs: now,
    });
    return { action: 'released_platform_failure', retriesRemaining: 0, chargedCredits: 0 };
  }

  const settled = settleCreditReservation({
    balance: input.balance,
    reservation: input.reservation,
    ledger: input.ledger,
    policy: input.policy,
    actualCredits: input.reservation.reservedCredits,
    status: 'failed_attempt_charged',
    description: `Unsuccessful AI ${input.reservation.operationType} after ${input.reservation.attemptsUsed} attempt(s): ${input.reason}`,
    nowMs: now,
  });
  return {
    action: 'charged_after_retries',
    retriesRemaining: 0,
    chargedCredits: settled.chargedCredits,
  };
}

/**
 * Server-side published-site badge injection (Section 11 — AGREED).
 * Minimal floating pill at bottom-right/bottom-left: "◆ Edit with AigoBuild".
 * Idempotent: skips injection if already present.
 */
export function injectPublishedBadgeHtml(
  html: string,
  badge: { text: string; position: 'bottom-right' | 'bottom-left'; linkUrl: string }
): string {
  if (!html || html.includes('data-aigobuild-badge="true"')) return html;
  const safeText = (badge.text || 'Edit with AigoBuild')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const safeUrl = /^https?:\/\//i.test(badge.linkUrl || '') ? badge.linkUrl : 'https://aigobuild.app';
  const sideCss = badge.position === 'bottom-left' ? 'left:14px;' : 'right:14px;';
  const snippet = `\n<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" data-aigobuild-badge="true" style="position:fixed;bottom:14px;${sideCss}z-index:2147483647;display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:9999px;background:rgba(15,15,20,0.92);color:#fafafa;border:1px solid rgba(139,92,246,0.45);font:500 12px/1 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;text-decoration:none;box-shadow:0 8px 24px -8px rgba(0,0,0,0.55);backdrop-filter:blur(8px);"><span style="color:#a78bfa;font-size:11px;line-height:1;">&#9670;</span><span>${safeText}</span></a>\n`;

  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${snippet}</body>`);
  }
  return `${html}${snippet}`;
}

/**
 * Exact draft plan structure from the AigoBuild Credits & Pricing Working Specification PDF.
 * ALL paid plans start UNPUBLISHED (draft) so the owner explicitly reviews margins before publishing.
 */
export function buildSpecDraftPlans(
  actorEmail: string,
  nowMs = Date.now(),
  makeId: (prefix: string) => string = (p) => `${p}_${crypto.randomBytes(6).toString('hex')}`
): BillingPlanRecord[] {
  const mkFeature = (label: string, sortOrder: number, detail = '', included = true): BillingPlanFeature => ({
    id: makeId('feat'),
    label,
    detail,
    included,
    sortOrder,
  });
  const annual15 = (monthlyCents: number) => Math.round((monthlyCents * 12 * 0.85) / 100) * 100;

  return [
    {
      id: makeId('plan'),
      slug: 'free',
      name: 'Free',
      description: 'Baseline free allowance: 20 credits/month, no daily cap, no rollover. Auto (Groq) uses credits with no paid fallback.',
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
      badgeLabel: 'Draft',
      features: [
        mkFeature('20 monthly AI credits (no rollover)', 0),
        mkFeature('Free models only (no silent paid fallback)', 1),
        mkFeature('Published-site badge required', 2, 'Minimal floating pill: Edit with AigoBuild'),
        mkFeature('GitHub Sync', 3, 'Upgrade to Pro to unlock', false),
      ],
      entitlements: {
        monthlyAiCredits: 20,
        dailyAiLimit: null,
        maxProjects: 3,
        storageLimitMb: 100,
        aiGenerationLimit: null,
        imageGenerationLimit: null,
        maxTeamMembers: 1,
        creditsPerBuild: 5,
        creditsPerChat: 0.2,
        creditsPerImage: 2,
        creditExpirationDays: 30,
        resetSchedule: 'monthly',
        priorityProcessing: false,
        customIntegrations: false,
        publishedBadgeRequired: true,
        githubSyncIncluded: false,
        modelTier: 'free',
        rolloverMonths: 0,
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
      slug: 'starter-80',
      name: 'Starter',
      description: 'Baseline Starter tier (draft): 80 monthly credits, Free + Standard models, 2-month rollover.',
      sortOrder: 1,
      isFree: false,
      isCustomPricing: false,
      isPopular: false,
      published: false,
      archived: false,
      currency: 'USD',
      priceMonthlyCents: 1200,
      priceAnnualCents: annual15(1200),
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
      allowedModels: ['gemini-helium', 'gpt-4o-mini'],
      ctaLabel: 'Choose Starter',
      badgeLabel: 'Draft',
      features: [
        mkFeature('80 monthly AI credits (2-month rollover proposal)', 0),
        mkFeature('Free + Standard AI models', 1),
        mkFeature('Published-site badge required', 2),
        mkFeature('GitHub Sync', 3, 'Upgrade to Pro to unlock', false),
      ],
      entitlements: {
        monthlyAiCredits: 80,
        dailyAiLimit: null,
        maxProjects: 10,
        storageLimitMb: 500,
        aiGenerationLimit: null,
        imageGenerationLimit: null,
        maxTeamMembers: 1,
        creditsPerBuild: 5,
        creditsPerChat: 0.2,
        creditsPerImage: 2,
        creditExpirationDays: 60,
        resetSchedule: 'monthly',
        priorityProcessing: false,
        customIntegrations: false,
        publishedBadgeRequired: true,
        githubSyncIncluded: false,
        modelTier: 'standard',
        rolloverMonths: 2,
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
      slug: 'pro-160',
      name: 'Pro',
      description: 'Baseline Pro tier (draft): 160 monthly credits, Advanced models, removable badge & GitHub Sync.',
      sortOrder: 2,
      isFree: false,
      isCustomPricing: false,
      isPopular: true,
      published: false,
      archived: false,
      currency: 'USD',
      priceMonthlyCents: 2500,
      priceAnnualCents: annual15(2500),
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
      ctaLabel: 'Choose Pro',
      badgeLabel: 'Popular · Draft',
      features: [
        mkFeature('160 monthly AI credits (2-month rollover proposal)', 0),
        mkFeature('Free + Standard + Advanced AI models', 1),
        mkFeature('Removable published-site badge', 2),
        mkFeature('GitHub Sync included', 3),
      ],
      entitlements: {
        monthlyAiCredits: 160,
        dailyAiLimit: null,
        maxProjects: 40,
        storageLimitMb: 2048,
        aiGenerationLimit: null,
        imageGenerationLimit: null,
        maxTeamMembers: 1,
        creditsPerBuild: 5,
        creditsPerChat: 0.2,
        creditsPerImage: 2,
        creditExpirationDays: 60,
        resetSchedule: 'monthly',
        priorityProcessing: true,
        customIntegrations: false,
        publishedBadgeRequired: false,
        githubSyncIncluded: true,
        modelTier: 'advanced',
        rolloverMonths: 2,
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
      slug: 'business-400',
      name: 'Business',
      description: 'Baseline Business tier (draft): 400 shared credits, 5 members, removable badge & team GitHub Sync.',
      sortOrder: 3,
      isFree: false,
      isCustomPricing: false,
      isPopular: false,
      published: false,
      archived: false,
      currency: 'USD',
      priceMonthlyCents: 5900,
      priceAnnualCents: annual15(5900),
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
      badgeLabel: 'Draft',
      features: [
        mkFeature('400 shared monthly AI credits', 0),
        mkFeature('5 included team members (extra seats owner-configured)', 1),
        mkFeature('Free + Standard + Advanced AI models', 2),
        mkFeature('Removable published-site badge', 3),
        mkFeature('GitHub Sync included for shared/team projects', 4),
      ],
      entitlements: {
        monthlyAiCredits: 400,
        dailyAiLimit: null,
        maxProjects: null,
        storageLimitMb: 10240,
        aiGenerationLimit: null,
        imageGenerationLimit: null,
        maxTeamMembers: 5,
        creditsPerBuild: 5,
        creditsPerChat: 0.2,
        creditsPerImage: 2,
        creditExpirationDays: 60,
        resetSchedule: 'monthly',
        priorityProcessing: true,
        customIntegrations: true,
        publishedBadgeRequired: false,
        githubSyncIncluded: true,
        modelTier: 'advanced',
        rolloverMonths: 2,
        extraSeatPriceCents: null,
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
      slug: 'enterprise',
      name: 'Enterprise',
      description: 'Custom owner-configured pricing, shared credit pools, model access, badge policy, and GitHub Sync.',
      sortOrder: 4,
      isFree: false,
      isCustomPricing: true,
      isPopular: false,
      published: false,
      archived: false,
      currency: 'USD',
      priceMonthlyCents: null,
      priceAnnualCents: null,
      customIntervalLabel: 'Custom',
      customIntervalDays: null,
      customIntervalPriceCents: null,
      promoPriceMonthlyCents: null,
      promoPriceAnnualCents: null,
      promoLabel: null,
      promoEndsAt: null,
      trialDays: 0,
      allowUpgrade: false,
      allowDowngrade: false,
      allowedModels: ['gemini-helium', 'gpt-4o-mini', 'claude-3-5-sonnet-latest'],
      ctaLabel: 'Contact sales',
      badgeLabel: 'Draft',
      features: [
        mkFeature('Custom shared AI credit allowance', 0),
        mkFeature('Owner-configurable model tier access', 1),
        mkFeature('Owner-configurable badge & GitHub Sync policy', 2),
      ],
      entitlements: {
        monthlyAiCredits: null,
        dailyAiLimit: null,
        maxProjects: null,
        storageLimitMb: null,
        aiGenerationLimit: null,
        imageGenerationLimit: null,
        maxTeamMembers: null,
        creditsPerBuild: 5,
        creditsPerChat: 0.2,
        creditsPerImage: 2,
        creditExpirationDays: null,
        resetSchedule: 'monthly',
        priorityProcessing: true,
        customIntegrations: true,
        publishedBadgeRequired: false,
        githubSyncIncluded: true,
        modelTier: 'advanced',
        rolloverMonths: 2,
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

export function buildSpecDraftCreditPackages(
  nowMs = Date.now(),
  makeId: (prefix: string) => string = (p) => `${p}_${crypto.randomBytes(6).toString('hex')}`
): CreditPackageRecord[] {
  return [
    {
      id: makeId('cpkg'),
      name: '40 Credits Pack (Proposed)',
      description: 'Proposed extra credit top-up tracked separately from subscription credits.',
      credits: 40,
      priceCents: 1000,
      currency: 'USD',
      expirationDays: null,
      active: false,
      sortOrder: 0,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: makeId('cpkg'),
      name: '80 Credits Pack (Proposed)',
      description: 'Proposed extra credit top-up tracked separately from subscription credits.',
      credits: 80,
      priceCents: 1800,
      currency: 'USD',
      expirationDays: null,
      active: false,
      sortOrder: 1,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
    {
      id: makeId('cpkg'),
      name: '160 Credits Pack (Proposed)',
      description: 'Proposed extra credit top-up tracked separately from subscription credits.',
      credits: 160,
      priceCents: 3200,
      currency: 'USD',
      expirationDays: null,
      active: false,
      sortOrder: 2,
      createdAt: nowMs,
      updatedAt: nowMs,
    },
  ];
}
