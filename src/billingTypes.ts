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

export interface CreditPolicyRules {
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

export interface PlanEntitlementFlags {
  badgeRequired: boolean;
  githubSyncAllowed: boolean;
  modelTier: ModelTier;
  rolloverMonths: number;
}

export interface CreditEstimateResponse {
  operationType: CreditOperationType;
  complexity: string;
  label: string;
  baseCredits: number;
  estimatedCredits: number;
  requiresApproval: boolean;
  includedRetries: number;
  chargeOnFailedAiAttempt: boolean;
  ruleStatus: CreditPolicyStatus;
  pricingStatus: CreditPolicyStatus;
  modelAllowed: boolean;
  modelReason?: string;
  wallet: {
    subscriptionCredits: number;
    purchasedCredits: number;
    reservedCredits: number;
    availableCredits: number | null;
    spendingOrder: CreditSpendingOrder;
  };
  sufficientCredits: boolean;
  planName: string | null;
  notes: string[];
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

export interface BillingPlan {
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

export interface BillingCreditPackage {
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

export interface BillingCoupon {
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

export interface BillingSubscription {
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

export interface BillingTransaction {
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

export interface BillingInvoice {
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

export interface BillingPaymentMethod {
  id: string;
  userId: string;
  provider: PaymentProviderId;
  brand: string;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
  isDefault: boolean;
  createdAt: number;
}

export interface BillingUsageBalance {
  userId: string;
  planId: string | null;
  monthlyAllowance: number | null;
  bonusCredits: number;
  creditsUsedPeriod: number;
  subscriptionCredits?: number;
  purchasedCredits?: number;
  reservedCredits?: number;
  availableCredits?: number;
  dailyRequestsUsed: number;
  dailyWindowDate: string;
  imageGenerationsUsed: number;
  periodStart: number;
  nextResetAt: number;
  updatedAt: number;
}

export interface BillingUsageLedgerEntry {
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

export interface BillingProviderPublicInfo {
  provider: PaymentProviderId;
  enabled: boolean;
  mode: 'test' | 'live';
  publicKey: string;
  currency: string;
  supportedCountries: string[];
  webhookVerified: boolean;
  lastWebhookAt: number | null;
  secretConfigured?: boolean;
  webhookSecretConfigured?: boolean;
  readyForCheckout?: boolean;
  webhookUrl?: string;
}

export interface BillingSettings {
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
  creditPolicy?: CreditPolicyRules;
  updatedBy: string | null;
  updatedAt: number;
}

export interface BillingNotification {
  id: string;
  userId: string;
  eventType: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: number;
}

export interface PublicPricingResponse {
  source: 'supabase' | 'server-store';
  currency: string;
  taxEnabled: boolean;
  taxLabel: string;
  taxRatePercent: number;
  renewalPolicy: string;
  refundPolicy: string;
  plans: BillingPlan[];
  creditPackages: BillingCreditPackage[];
  providers: BillingProviderPublicInfo[];
}

export interface CustomerBillingResponse {
  customer: {
    userId: string;
    email: string;
    displayName: string;
    countryCode: string | null;
    preferredCurrency: string;
  };
  subscription: BillingSubscription | null;
  currentPlan: BillingPlan | null;
  availablePlans: BillingPlan[];
  creditPackages: BillingCreditPackage[];
  usageBalance: BillingUsageBalance | null;
  usageTransactions: BillingUsageLedgerEntry[];
  invoices: BillingInvoice[];
  transactions: BillingTransaction[];
  paymentMethods: BillingPaymentMethod[];
  notifications: BillingNotification[];
  providers: BillingProviderPublicInfo[];
  settings: {
    defaultCurrency: string;
    taxEnabled: boolean;
    taxLabel: string;
    taxRatePercent: number;
    billingEmail: string;
    refundPolicy: string;
    renewalPolicy: string;
    cancellationPolicy: 'immediate' | 'period_end';
  };
  creditPolicy?: CreditPolicyRules;
  entitlementFlags?: PlanEntitlementFlags;
}

export interface OwnerBillingOverviewResponse {
  range: '7d' | '30d' | '90d' | 'all';
  source: 'supabase' | 'server-store';
  metrics: {
    totalRevenueCents: number;
    grossRevenueCents: number;
    refundTotalsCents: number;
    mrrCents: number;
    arrCents: number;
    activeSubscriptions: number;
    newSubscribers: number;
    canceledSubscriptions: number;
    failedPayments: number;
  };
  revenueByPlan: Array<{
    planId: string;
    planName: string;
    revenueCents: number;
    transactions: number;
    activeSubscribers: number;
  }>;
  providerBreakdown: Array<{
    provider: string;
    revenueCents: number;
    transactions: number;
    failed: number;
  }>;
  growthSeries: Array<{ date: string; label: string; count: number }>;
  recentTransactions: BillingTransaction[];
  currency: string;
  supabaseConfigured: boolean;
  providers: BillingProviderPublicInfo[];
}

export function formatBillingMoney(cents: number | null | undefined, currency = 'USD'): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return 'Custom';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: (currency || 'USD').toUpperCase(),
      maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${(currency || 'USD').toUpperCase()}`;
  }
}
