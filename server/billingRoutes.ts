import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from './auth.ts';
import {
  buildInitialPlanStructure,
  buildSpecDraftCreditPackages,
  buildSpecDraftPlans,
  buildTransactionsCsv,
  checkCreditAndModelEntitlement,
  computePlanEffectivePrice,
  computeRevenueAnalytics,
  computeSubscriptionTransition,
  defaultBillingSettings,
  defaultProviderSettings,
  estimateOperationCredits,
  formatInvoiceNumber,
  getCreditPolicy,
  getFreePlanOrDefault,
  getPlanEntitlementFlags,
  getWalletBuckets,
  isModelAllowedForPlan,
  isProviderAvailableForCountry,
  recordFailedAiAttempt,
  releaseCreditReservation,
  reserveCreditsAtomic,
  settleCreditReservation,
  shouldSendCreditWarning,
  validateAndComputeCoupon,
  verifyPaystackWebhookSignature,
  verifyStripeWebhookSignature,
  type BillingCouponRecord,
  type BillingCustomerRecord,
  type BillingInterval,
  type BillingInvoiceRecord,
  type BillingNotificationRecord,
  type BillingPlanEntitlements,
  type BillingPlanFeature,
  type BillingPlanRecord,
  type BillingStoreState,
  type BillingSubscriptionRecord,
  type BillingTransactionRecord,
  type CreditOperationType,
  type CreditPackageRecord,
  type PaymentProviderId,
  type PaymentProviderSettingsRecord,
  type SubscriptionStatus,
  type UsageBalanceRecord,
} from './billingEngine.ts';
import { requireOwner } from './ownerAuth.ts';
import { getSupabaseAdminClient } from './supabaseAdmin.ts';
import { failUserCreditReservation, getUserCreditReservation, getUserCreditWalletSummary, grantUserCredits, listUserCreditLedger, reserveUserCredits, settleUserCreditReservation } from './creditWalletRepository.ts';
import { mutateStore, readStore, recordOwnerAuditLog } from './store.ts';

export const billingRouter = Router();

export interface RawBodyRequest extends Request {
  rawBody?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function getStripeSecretKey(): string {
  return process.env.STRIPE_SECRET_KEY?.trim() || '';
}

function getStripeWebhookSecret(): string {
  return process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
}

function getPaystackSecretKey(): string {
  return process.env.PAYSTACK_SECRET_KEY?.trim() || '';
}

function getPaystackWebhookSecret(): string {
  return process.env.PAYSTACK_WEBHOOK_SECRET?.trim() || process.env.PAYSTACK_SECRET_KEY?.trim() || '';
}

function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseAdminClient());
}

async function persistSupabasePlan(plan: BillingPlanRecord): Promise<void> {
  const client = getSupabaseAdminClient();
  if (!client) throw new Error('Supabase server access is not configured.');
  if (plan.isPopular) {
    const { error: popularError } = await client.from('billing_plans')
      .update({ is_popular: false })
      .neq('id', plan.id);
    if (popularError) throw new Error(popularError.message);
  }
  const { error: planError } = await client.from('billing_plans').upsert({
    id: plan.id,
    slug: plan.slug,
    name: plan.name,
    description: plan.description,
    sort_order: plan.sortOrder,
    is_free: plan.isFree,
    is_custom_pricing: plan.isCustomPricing,
    is_popular: plan.isPopular,
    published: plan.published,
    archived: plan.archived,
    currency: plan.currency,
    price_monthly_cents: plan.priceMonthlyCents,
    price_annual_cents: plan.priceAnnualCents,
    custom_interval_label: plan.customIntervalLabel,
    custom_interval_days: plan.customIntervalDays,
    custom_interval_price_cents: plan.customIntervalPriceCents,
    promo_price_monthly_cents: plan.promoPriceMonthlyCents,
    promo_price_annual_cents: plan.promoPriceAnnualCents,
    promo_label: plan.promoLabel,
    promo_ends_at: plan.promoEndsAt === null ? null : new Date(plan.promoEndsAt).toISOString(),
    trial_days: 0,
    allow_upgrade: plan.allowUpgrade,
    allow_downgrade: plan.allowDowngrade,
    allowed_models: plan.allowedModels,
    cta_label: plan.ctaLabel,
    badge_label: plan.badgeLabel,
    status_rules: {
      gracePeriodDays: plan.gracePeriodDays,
      downgradeTiming: plan.downgradeTiming,
      upgradeTiming: plan.upgradeTiming,
    },
    created_by: plan.createdBy,
    checkout_enabled: Boolean(plan.checkoutEnabled),
  }, { onConflict: 'id' });
  if (planError) throw new Error(planError.message);

  const ent = plan.entitlements;
  const extraLimits = {
    publishedBadgeRequired: ent.publishedBadgeRequired ?? null,
    githubSyncIncluded: ent.githubSyncIncluded ?? false,
    modelTier: ent.modelTier ?? 'free',
    rolloverMonths: 0,
    extraSeatPriceCents: ent.extraSeatPriceCents ?? null,
  };
  const { error: entitlementError } = await client.from('plan_entitlements').upsert({
    plan_id: plan.id,
    monthly_ai_credits: ent.monthlyAiCredits,
    daily_ai_limit: ent.dailyAiLimit,
    max_projects: ent.maxProjects,
    storage_limit_mb: ent.storageLimitMb,
    ai_generation_limit: ent.aiGenerationLimit,
    image_generation_limit: ent.imageGenerationLimit,
    max_team_members: ent.maxTeamMembers,
    credits_per_build: ent.creditsPerBuild,
    credits_per_chat: ent.creditsPerChat,
    credits_per_image: ent.creditsPerImage,
    credit_expiration_days: ent.creditExpirationDays,
    reset_schedule: ent.resetSchedule,
    priority_processing: ent.priorityProcessing,
    custom_integrations: ent.customIntegrations,
    extra_limits: extraLimits,
  }, { onConflict: 'plan_id' });
  if (entitlementError) throw new Error(entitlementError.message);

  const { error: deleteFeaturesError } = await client.from('plan_features').delete().eq('plan_id', plan.id);
  if (deleteFeaturesError) throw new Error(deleteFeaturesError.message);
  if (plan.features.length > 0) {
    const { error: featureError } = await client.from('plan_features').insert(plan.features.map((feature) => ({
      plan_id: plan.id,
      label: feature.label,
      detail: feature.detail,
      included: feature.included,
      sort_order: feature.sortOrder,
    })));
    if (featureError) throw new Error(featureError.message);
  }
}

async function loadSupabaseBillingCatalog(includeUnpublished = false) {
  const client = getSupabaseAdminClient();
  if (!client) return null;
  let planQuery = client.from('billing_plans').select('*').order('sort_order');
  if (!includeUnpublished) planQuery = planQuery.eq('published', true).eq('archived', false);
  const [plansResult, packagesResult, providersResult, settingsResult] = await Promise.all([
    planQuery,
    client.from('credit_packages').select('*').eq('active', true).order('sort_order'),
    client.from('payment_provider_settings').select('*'),
    client.from('billing_settings').select('*').eq('id', 1).maybeSingle(),
  ]);
  for (const result of [plansResult, packagesResult, providersResult, settingsResult]) {
    if (result.error) throw new Error(result.error.message);
  }

  const rows = (plansResult.data ?? []) as Array<Record<string, any>>;
  const planIds = rows.map((row) => String(row.id));
  const [featuresResult, entitlementsResult] = planIds.length > 0
    ? await Promise.all([
        client.from('plan_features').select('*').in('plan_id', planIds).order('sort_order'),
        client.from('plan_entitlements').select('*').in('plan_id', planIds),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];
  if (featuresResult.error) throw new Error(featuresResult.error.message);
  if (entitlementsResult.error) throw new Error(entitlementsResult.error.message);

  const featuresByPlan = new Map<string, Array<Record<string, any>>>();
  for (const feature of (featuresResult.data ?? []) as Array<Record<string, any>>) {
    const key = String(feature.plan_id);
    featuresByPlan.set(key, [...(featuresByPlan.get(key) ?? []), feature]);
  }
  const entitlementsByPlan = new Map<string, Record<string, any>>();
  for (const entitlement of (entitlementsResult.data ?? []) as Array<Record<string, any>>) {
    entitlementsByPlan.set(String(entitlement.plan_id), entitlement);
  }

  const plans: BillingPlanRecord[] = rows.map((row) => {
    const entitlement = entitlementsByPlan.get(String(row.id)) ?? {};
    const extra = (entitlement.extra_limits && typeof entitlement.extra_limits === 'object'
      ? entitlement.extra_limits
      : {}) as Record<string, any>;
    const rules = (row.status_rules && typeof row.status_rules === 'object'
      ? row.status_rules
      : {}) as Record<string, any>;
    const features = (featuresByPlan.get(String(row.id)) ?? []).map((feature) => ({
      id: String(feature.id),
      label: String(feature.label),
      detail: String(feature.detail ?? ''),
      included: Boolean(feature.included),
      sortOrder: Number(feature.sort_order ?? 0),
    }));
    return {
      id: String(row.id),
      slug: String(row.slug),
      name: String(row.name),
      description: String(row.description ?? ''),
      sortOrder: Number(row.sort_order ?? 0),
      isFree: Boolean(row.is_free),
      isCustomPricing: Boolean(row.is_custom_pricing),
      isPopular: Boolean(row.is_popular),
      published: Boolean(row.published),
      archived: Boolean(row.archived),
      checkoutEnabled: Boolean(row.checkout_enabled),
      currency: String(row.currency ?? 'USD'),
      priceMonthlyCents: row.price_monthly_cents === null ? null : Number(row.price_monthly_cents),
      priceAnnualCents: row.price_annual_cents === null ? null : Number(row.price_annual_cents),
      customIntervalLabel: row.custom_interval_label ?? null,
      customIntervalDays: row.custom_interval_days === null ? null : Number(row.custom_interval_days),
      customIntervalPriceCents: row.custom_interval_price_cents === null ? null : Number(row.custom_interval_price_cents),
      promoPriceMonthlyCents: row.promo_price_monthly_cents === null ? null : Number(row.promo_price_monthly_cents),
      promoPriceAnnualCents: row.promo_price_annual_cents === null ? null : Number(row.promo_price_annual_cents),
      promoLabel: row.promo_label ?? null,
      promoEndsAt: row.promo_ends_at ? new Date(String(row.promo_ends_at)).getTime() : null,
      trialDays: Number(row.trial_days ?? 0),
      allowUpgrade: Boolean(row.allow_upgrade),
      allowDowngrade: Boolean(row.allow_downgrade),
      allowedModels: Array.isArray(row.allowed_models) ? row.allowed_models.map(String) : [],
      ctaLabel: String(row.cta_label ?? 'Get started'),
      badgeLabel: row.badge_label ?? null,
      features,
      entitlements: {
        monthlyAiCredits: entitlement.monthly_ai_credits === null || entitlement.monthly_ai_credits === undefined ? null : Number(entitlement.monthly_ai_credits),
        dailyAiLimit: entitlement.daily_ai_limit === null || entitlement.daily_ai_limit === undefined ? null : Number(entitlement.daily_ai_limit),
        maxProjects: entitlement.max_projects === null || entitlement.max_projects === undefined ? null : Number(entitlement.max_projects),
        storageLimitMb: entitlement.storage_limit_mb === null || entitlement.storage_limit_mb === undefined ? null : Number(entitlement.storage_limit_mb),
        aiGenerationLimit: entitlement.ai_generation_limit === null || entitlement.ai_generation_limit === undefined ? null : Number(entitlement.ai_generation_limit),
        imageGenerationLimit: entitlement.image_generation_limit === null || entitlement.image_generation_limit === undefined ? null : Number(entitlement.image_generation_limit),
        maxTeamMembers: entitlement.max_team_members === null || entitlement.max_team_members === undefined ? null : Number(entitlement.max_team_members),
        creditsPerBuild: Number(entitlement.credits_per_build ?? 5),
        creditsPerChat: Number(entitlement.credits_per_chat ?? 1),
        creditsPerImage: Number(entitlement.credits_per_image ?? 2),
        creditExpirationDays: entitlement.credit_expiration_days === null || entitlement.credit_expiration_days === undefined ? null : Number(entitlement.credit_expiration_days),
        resetSchedule: entitlement.reset_schedule ?? 'monthly',
        priorityProcessing: Boolean(entitlement.priority_processing),
        customIntegrations: Boolean(entitlement.custom_integrations),
        publishedBadgeRequired: typeof extra.publishedBadgeRequired === 'boolean' ? extra.publishedBadgeRequired : undefined,
        githubSyncIncluded: typeof extra.githubSyncIncluded === 'boolean' ? extra.githubSyncIncluded : undefined,
        modelTier: ['free', 'standard', 'advanced'].includes(extra.modelTier) ? extra.modelTier : undefined,
        rolloverMonths: Number(extra.rolloverMonths ?? 0),
        extraSeatPriceCents: extra.extraSeatPriceCents === null || extra.extraSeatPriceCents === undefined ? null : Number(extra.extraSeatPriceCents),
      },
      gracePeriodDays: Number(rules.gracePeriodDays ?? 7),
      downgradeTiming: rules.downgradeTiming === 'immediate' ? 'immediate' : 'period_end',
      upgradeTiming: rules.upgradeTiming === 'period_end' ? 'period_end' : 'immediate',
      createdBy: String(row.created_by ?? 'system'),
      createdAt: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
      updatedAt: row.updated_at ? new Date(String(row.updated_at)).getTime() : Date.now(),
    };
  });

  const creditPackages = ((packagesResult.data ?? []) as Array<Record<string, any>>).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ''),
    credits: Number(row.credits),
    priceCents: Number(row.price_cents),
    currency: String(row.currency ?? 'USD'),
    expirationDays: row.expiration_days === null ? null : Number(row.expiration_days),
    active: Boolean(row.active),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).getTime() : Date.now(),
  }));

  const providers: PaymentProviderSettingsRecord[] = ((providersResult.data ?? []) as Array<Record<string, any>>).map((row) => ({
    provider: row.provider,
    enabled: Boolean(row.enabled),
    mode: row.mode === 'live' ? 'live' : 'test',
    publicKey: String(row.public_key ?? ''),
    currency: String(row.currency ?? 'USD'),
    supportedCountries: Array.isArray(row.supported_countries) ? row.supported_countries.map(String) : [],
    webhookVerified: Boolean(row.webhook_verified),
    lastWebhookAt: row.last_webhook_at ? new Date(String(row.last_webhook_at)).getTime() : null,
    updatedBy: row.updated_by ?? null,
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).getTime() : Date.now(),
  }));

  const settingsRow = (settingsResult.data ?? {}) as Record<string, any>;
  return {
    plans,
    creditPackages,
    providers,
    settings: {
      defaultCurrency: String(settingsRow.default_currency ?? 'USD'),
      taxEnabled: Boolean(settingsRow.tax_enabled),
      taxLabel: String(settingsRow.tax_label ?? 'VAT'),
      taxRatePercent: Number(settingsRow.tax_rate_percent ?? 0),
      refundPolicy: String(settingsRow.refund_policy ?? ''),
      renewalPolicy: String(settingsRow.renewal_policy ?? ''),
      billingEmail: String(settingsRow.billing_email ?? ''),
      cancellationPolicy: settingsRow.cancellation_policy === 'immediate' ? 'immediate' as const : 'period_end' as const,
    },
  };
}

function resolveAppOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function getBilling(state: ReturnType<typeof readStore>): BillingStoreState {
  if (!state.billing) {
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
  return state.billing;
}

function getProviderRecord(billing: BillingStoreState, provider: PaymentProviderId): PaymentProviderSettingsRecord {
  const found = billing.providerSettings.find((p) => p.provider === provider);
  if (found) return found;
  const fallback = defaultProviderSettings().find((p) => p.provider === provider)!;
  billing.providerSettings.push(fallback);
  return fallback;
}

function toPublicProviderInfo(p: PaymentProviderSettingsRecord, includeOwnerMeta = false, req?: Request) {
  const secretConfigured = p.provider === 'stripe' ? Boolean(getStripeSecretKey()) : Boolean(getPaystackSecretKey());
  const webhookSecretConfigured =
    p.provider === 'stripe' ? Boolean(getStripeWebhookSecret()) : Boolean(getPaystackWebhookSecret());
  const readyForCheckout = p.enabled && secretConfigured;
  const base = {
    provider: p.provider,
    enabled: p.enabled,
    mode: p.mode,
    publicKey:
      p.publicKey ||
      (p.provider === 'stripe'
        ? process.env.VITE_STRIPE_PUBLIC_KEY?.trim() || ''
        : process.env.VITE_PAYSTACK_PUBLIC_KEY?.trim() || ''),
    currency: p.currency,
    supportedCountries: p.supportedCountries,
    webhookVerified: p.webhookVerified,
    lastWebhookAt: p.lastWebhookAt,
  };
  if (!includeOwnerMeta) {
    return { ...base, readyForCheckout };
  }
  const origin = req ? resolveAppOrigin(req) : '';
  return {
    ...base,
    secretConfigured,
    webhookSecretConfigured,
    readyForCheckout,
    webhookUrl: origin ? `${origin}/api/webhooks/${p.provider}` : `/api/webhooks/${p.provider}`,
  };
}

function pushNotification(
  billing: BillingStoreState,
  input: {
    userId: string;
    eventType: string;
    title: string;
    message: string;
    toggleKey?: keyof BillingStoreState['settings']['notifications'];
  }
): void {
  if (input.toggleKey && !billing.settings.notifications[input.toggleKey]) return;
  const record: BillingNotificationRecord = {
    id: makeId('notif'),
    userId: input.userId,
    eventType: input.eventType,
    title: input.title,
    message: input.message,
    read: false,
    createdAt: Date.now(),
  };
  billing.notifications.unshift(record);
  if (billing.notifications.length > 2000) {
    billing.notifications.length = 2000;
  }
}

function ensureCustomer(
  billing: BillingStoreState,
  user: { uid: string; email: string; name: string },
  countryCode?: string | null
): BillingCustomerRecord {
  const now = Date.now();
  let customer = billing.customers.find((c) => c.userId === user.uid);
  if (!customer) {
    customer = {
      id: makeId('cust'),
      userId: user.uid,
      email: user.email,
      displayName: user.name,
      countryCode: countryCode ? countryCode.trim().toUpperCase().slice(0, 2) : null,
      preferredCurrency: billing.settings.defaultCurrency || 'USD',
      stripeCustomerId: null,
      paystackCustomerCode: null,
      taxId: null,
      createdAt: now,
      updatedAt: now,
    };
    billing.customers.push(customer);
  } else {
    customer.email = user.email || customer.email;
    customer.displayName = user.name || customer.displayName;
    if (countryCode && /^[A-Za-z]{2}$/.test(countryCode.trim())) {
      customer.countryCode = countryCode.trim().toUpperCase();
    }
    customer.updatedAt = now;
  }
  return customer;
}

function periodEndForInterval(startMs: number, interval: BillingInterval, customDays?: number | null): number {
  if (interval === 'annual') return startMs + 365 * DAY_MS;
  if (interval === 'custom' && customDays && customDays > 0) return startMs + customDays * DAY_MS;
  return startMs + 30 * DAY_MS;
}

function ensureUsageBalanceForPlan(
  billing: BillingStoreState,
  userId: string,
  plan: BillingPlanRecord,
  resetPeriod = false
): UsageBalanceRecord {
  const now = Date.now();
  const todayStr = new Date(now).toISOString().slice(0, 10);
  let bal = billing.usageBalances.find((b) => b.userId === userId);
  const nextResetAt =
    plan.entitlements.resetSchedule === 'daily'
      ? now + DAY_MS
      : plan.entitlements.resetSchedule === 'never'
      ? now + 3650 * DAY_MS
      : plan.isFree
      ? Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth() + 1, 1)
      : now + 30 * DAY_MS;

  if (!bal) {
    bal = {
      userId,
      planId: plan.id,
      monthlyAllowance: plan.entitlements.monthlyAiCredits,
      bonusCredits: 0,
      creditsUsedPeriod: 0,
      dailyRequestsUsed: 0,
      dailyWindowDate: todayStr,
      imageGenerationsUsed: 0,
      periodStart: now,
      nextResetAt,
      updatedAt: now,
    };
    billing.usageBalances.push(bal);
    return bal;
  }

  bal.planId = plan.id;
  bal.monthlyAllowance = plan.entitlements.monthlyAiCredits;
  if (bal.dailyWindowDate !== todayStr) {
    bal.dailyWindowDate = todayStr;
    bal.dailyRequestsUsed = 0;
  }
  if (resetPeriod || (plan.entitlements.resetSchedule !== 'never' && now >= bal.nextResetAt)) {
    bal.creditsUsedPeriod = 0;
    bal.imageGenerationsUsed = 0;
    bal.periodStart = now;
    bal.nextResetAt = nextResetAt;
    billing.usageTransactions.unshift({
      id: makeId('ul'),
      userId,
      workspaceId: null,
      projectId: null,
      feature: 'plan_reset',
      model: null,
      creditsDelta: plan.entitlements.monthlyAiCredits ?? 0,
      balanceAfter: (plan.entitlements.monthlyAiCredits ?? 0) + bal.bonusCredits,
      referenceId: plan.id,
      description: `Credits reset for ${plan.name} plan`,
      createdAt: now,
    });
  }
  bal.updatedAt = now;
  return bal;
}

function getLatestSubscription(billing: BillingStoreState, userId: string): BillingSubscriptionRecord | null {
  const subs = billing.subscriptions
    .filter((s) => s.userId === userId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return subs[0] ?? null;
}

function createPaidInvoice(
  billing: BillingStoreState,
  input: {
    userId: string;
    subscriptionId: string | null;
    transactionId: string;
    currency: string;
    subtotalCents: number;
    discountCents: number;
    taxCents: number;
    totalCents: number;
    description: string;
  }
): BillingInvoiceRecord {
  const now = Date.now();
  const seq = billing.settings.nextInvoiceSeq;
  billing.settings.nextInvoiceSeq = seq + 1;
  const invoice: BillingInvoiceRecord = {
    id: makeId('inv'),
    invoiceNumber: formatInvoiceNumber(billing.settings.invoicePrefix, seq),
    userId: input.userId,
    subscriptionId: input.subscriptionId,
    transactionId: input.transactionId,
    status: 'paid',
    currency: input.currency.toUpperCase(),
    subtotalCents: input.subtotalCents,
    discountCents: input.discountCents,
    taxCents: input.taxCents,
    totalCents: input.totalCents,
    lineItems: [
      {
        description: input.description,
        quantity: 1,
        unitAmountCents: input.subtotalCents,
        amountCents: input.subtotalCents,
      },
    ],
    issuedAt: now,
    paidAt: now,
  };
  billing.invoices.unshift(invoice);
  return invoice;
}

function finalizeVerifiedTransaction(
  billing: BillingStoreState,
  tx: BillingTransactionRecord,
  options: { providerSubscriptionId?: string | null; paymentMethod?: { brand: string; last4: string; expMonth?: number | null; expYear?: number | null; id: string } }
): { subscription: BillingSubscriptionRecord | null; invoice: BillingInvoiceRecord | null; alreadyProcessed: boolean } {
  if (tx.status === 'succeeded' || tx.status === 'refunded' || tx.status === 'partially_refunded') {
    const existingSub = tx.subscriptionId ? billing.subscriptions.find((s) => s.id === tx.subscriptionId) ?? null : null;
    const existingInv = billing.invoices.find((i) => i.transactionId === tx.id) ?? null;
    return { subscription: existingSub, invoice: existingInv, alreadyProcessed: true };
  }

  const now = Date.now();
  tx.status = 'succeeded';
  tx.verifiedServerSide = true;
  tx.updatedAt = now;

  if (options.paymentMethod && (tx.provider === 'stripe' || tx.provider === 'paystack')) {
    const existingPm = billing.paymentMethods.find(
      (pm) => pm.userId === tx.userId && pm.providerPaymentMethodId === options.paymentMethod!.id
    );
    if (!existingPm) {
      billing.paymentMethods.forEach((pm) => {
        if (pm.userId === tx.userId) pm.isDefault = false;
      });
      billing.paymentMethods.unshift({
        id: makeId('pm'),
        userId: tx.userId,
        provider: tx.provider,
        providerPaymentMethodId: options.paymentMethod.id,
        brand: options.paymentMethod.brand,
        last4: options.paymentMethod.last4,
        expMonth: options.paymentMethod.expMonth ?? null,
        expYear: options.paymentMethod.expYear ?? null,
        isDefault: true,
        createdAt: now,
      });
    }
  }

  if (tx.creditPackageId) {
    const pkg = billing.creditPackages.find((p) => p.id === tx.creditPackageId);
    if (pkg) {
      let bal = billing.usageBalances.find((b) => b.userId === tx.userId);
      if (!bal) {
        bal = {
          userId: tx.userId,
          planId: null,
          monthlyAllowance: null,
          bonusCredits: 0,
          creditsUsedPeriod: 0,
          dailyRequestsUsed: 0,
          dailyWindowDate: new Date(now).toISOString().slice(0, 10),
          imageGenerationsUsed: 0,
          periodStart: now,
          nextResetAt: now + 30 * DAY_MS,
          updatedAt: now,
        };
        billing.usageBalances.push(bal);
      }
      bal.bonusCredits += pkg.credits;
      bal.purchasedCredits = (bal.purchasedCredits ?? 0) + pkg.credits;
      bal.updatedAt = now;
      const buckets = getWalletBuckets(bal);
      const remaining =
        buckets.availableCredits !== null ? buckets.availableCredits : bal.bonusCredits;
      billing.usageTransactions.unshift({
        id: makeId('ul'),
        userId: tx.userId,
        workspaceId: null,
        projectId: null,
        feature: 'credit_purchase',
        model: null,
        creditsDelta: pkg.credits,
        balanceAfter: remaining,
        referenceId: tx.id,
        description: `Purchased ${pkg.name} (+${pkg.credits} AI credits)`,
        createdAt: now,
      });
      const invoice = createPaidInvoice(billing, {
        userId: tx.userId,
        subscriptionId: null,
        transactionId: tx.id,
        currency: tx.currency,
        subtotalCents: tx.amountCents + tx.discountCents - tx.taxCents,
        discountCents: tx.discountCents,
        taxCents: tx.taxCents,
        totalCents: tx.amountCents,
        description: `${pkg.name} (${pkg.credits} AI credits)`,
      });
      pushNotification(billing, {
        userId: tx.userId,
        eventType: 'payment_succeeded',
        title: 'Credit pack added',
        message: `${pkg.credits} AI credits from ${pkg.name} have been added to your account.`,
        toggleKey: 'paymentSucceeded',
      });
      pushNotification(billing, {
        userId: tx.userId,
        eventType: 'invoice_available',
        title: `Invoice ${invoice.invoiceNumber} ready`,
        message: 'Your paid receipt is now available in Billing.',
        toggleKey: 'invoiceAvailable',
      });
      return { subscription: null, invoice, alreadyProcessed: false };
    }
  }

  let sub = tx.subscriptionId ? billing.subscriptions.find((s) => s.id === tx.subscriptionId) ?? null : null;
  const plan = tx.planId ? billing.plans.find((p) => p.id === tx.planId) ?? null : null;
  if (sub && plan) {
    sub.status = plan.trialDays > 0 && sub.trialEnd && sub.trialEnd > now ? 'trialing' : 'active';
    sub.providerSubscriptionId = options.providerSubscriptionId ?? sub.providerSubscriptionId;
    sub.cancelAtPeriodEnd = false;
    sub.canceledAt = null;
    sub.scheduledPlanId = null;
    sub.scheduledInterval = null;
    sub.currentPeriodStart = now;
    sub.currentPeriodEnd = periodEndForInterval(now, sub.billingInterval, plan.customIntervalDays);
    sub.updatedAt = now;

    if (sub.appliedCouponId) {
      const coupon = billing.coupons.find((c) => c.id === sub!.appliedCouponId);
      if (coupon) {
        coupon.redemptionsCount += 1;
        billing.couponRedemptions.push({
          id: makeId('cred'),
          couponId: coupon.id,
          userId: tx.userId,
          subscriptionId: sub.id,
          discountAmountCents: tx.discountCents,
          currency: tx.currency,
          redeemedAt: now,
        });
      }
    }

    ensureUsageBalanceForPlan(billing, tx.userId, plan, true);
  }

  const invoice = createPaidInvoice(billing, {
    userId: tx.userId,
    subscriptionId: sub?.id ?? null,
    transactionId: tx.id,
    currency: tx.currency,
    subtotalCents: tx.amountCents + tx.discountCents - tx.taxCents,
    discountCents: tx.discountCents,
    taxCents: tx.taxCents,
    totalCents: tx.amountCents,
    description: plan ? `${plan.name} subscription (${sub?.billingInterval ?? 'monthly'})` : 'AigoBuild payment',
  });

  pushNotification(billing, {
    userId: tx.userId,
    eventType: 'payment_succeeded',
    title: 'Payment confirmed',
    message: plan
      ? `Your ${plan.name} plan is now active and your allowance has been updated.`
      : 'Your payment has been verified.',
    toggleKey: 'paymentSucceeded',
  });
  pushNotification(billing, {
    userId: tx.userId,
    eventType: 'subscription_activated',
    title: plan ? `${plan.name} activated` : 'Subscription activated',
    message: `Invoice ${invoice.invoiceNumber} is ready in your billing history.`,
    toggleKey: 'subscriptionActivated',
  });

  return { subscription: sub, invoice, alreadyProcessed: false };
}

// ============================================================================
// EXPORTED HELPERS FOR server.ts AI ENFORCEMENT
// ============================================================================
export function getActivePlanAndBalanceForUser(userId: string): {
  plan: BillingPlanRecord | null;
  subscription: BillingSubscriptionRecord | null;
  balance: UsageBalanceRecord | null;
} {
  const billing = getBilling(readStore());
  const sub = getLatestSubscription(billing, userId);
  if (!sub || (sub.status !== 'active' && sub.status !== 'trialing' && sub.status !== 'grace_period')) {
    return { plan: null, subscription: sub, balance: null };
  }
  const storedPlan = billing.plans.find((p) => p.id === sub.planId) ?? null;
  const plan = storedPlan?.isFree ? getFreePlanOrDefault([storedPlan]) : storedPlan;
  const balance = billing.usageBalances.find((b) => b.userId === userId) ?? null;
  return { plan, subscription: sub, balance };
}

export function checkUserAiEntitlement(input: {
  userId: string;
  requestedModel: string;
  feature: 'ai_build' | 'ai_chat' | 'image_gen';
}): ReturnType<typeof checkCreditAndModelEntitlement> {
  const billing = getBilling(readStore());
  const policy = getCreditPolicy(billing.settings);
  const { plan, balance } = getActivePlanAndBalanceForUser(input.userId);
  if (!plan || plan.isFree) {
    if (input.requestedModel !== 'auto' && !policy.modelTiers.freeModels.includes(input.requestedModel)) {
      return {
        allowed: false,
        code: 'model_not_allowed',
        reason: `Free plan allows Free models only (${policy.modelTiers.freeModels.join(', ')}). Auto is available without paid-model fallback.`,
        creditsRequired: 0,
        creditsRemaining: null,
      };
    }
    const freePlan = plan ? getFreePlanOrDefault([plan]) : getFreePlanOrDefault(billing.plans);
    const freeBalance = isSupabaseConfigured()
      ? null
      : balance ?? billing.usageBalances.find((item) => item.userId === input.userId) ?? null;
    // The free tier has a finite monthly credit wallet; Auto remains allowed but cannot fall back to paid models.
    return checkCreditAndModelEntitlement({
      plan: { ...freePlan, allowedModels: [] },
      balance: freeBalance,
      requestedModel: input.requestedModel,
      feature: input.feature,
    });
  }
  return checkCreditAndModelEntitlement({
    plan,
    balance,
    requestedModel: input.requestedModel,
    feature: input.feature,
  });
}

export function consumeAiCredits(input: {
  userId: string;
  workspaceId: string | null;
  projectId: string | null;
  feature: 'ai_build' | 'ai_chat' | 'image_gen';
  model: string;
  description: string;
}): void {
  mutateStore((state) => {
    const billing = getBilling(state);
    const sub = getLatestSubscription(billing, input.userId);
    const hasActiveSubscription = Boolean(
      sub && (sub.status === 'active' || sub.status === 'trialing' || sub.status === 'grace_period')
    );
    const plan = hasActiveSubscription
      ? billing.plans.find((p) => p.id === sub?.planId) ?? null
      : getFreePlanOrDefault(billing.plans);
    if (!plan) return;
    const policy = getCreditPolicy(billing.settings);
    const effectivePlan = !hasActiveSubscription || plan.isFree ? { ...plan, allowedModels: [] } : plan;
    if (!isModelAllowedForPlan({ plan: effectivePlan, requestedModel: input.model, policy }).allowed) return;
    const bal = ensureUsageBalanceForPlan(billing, input.userId, effectivePlan, false);
    const cost =
      input.feature === 'ai_build'
        ? plan.entitlements.creditsPerBuild
        : input.feature === 'image_gen'
        ? plan.entitlements.creditsPerImage
        : plan.entitlements.creditsPerChat;

    bal.dailyRequestsUsed += 1;
    bal.creditsUsedPeriod += cost;
    if (input.feature === 'image_gen') {
      bal.imageGenerationsUsed += 1;
    }
    bal.updatedAt = Date.now();

    const remaining =
      bal.monthlyAllowance === null
        ? bal.bonusCredits
        : Math.max(0, bal.monthlyAllowance + bal.bonusCredits - bal.creditsUsedPeriod);

    billing.usageTransactions.unshift({
      id: makeId('ul'),
      userId: input.userId,
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      feature: input.feature,
      model: input.model,
      creditsDelta: -cost,
      balanceAfter: remaining,
      referenceId: input.projectId,
      description: input.description.slice(0, 160),
      createdAt: Date.now(),
    });
    if (billing.usageTransactions.length > 5000) {
      billing.usageTransactions.length = 5000;
    }

    const warning = shouldSendCreditWarning(bal);
    if (warning === 'low_80') {
      const alreadyRecent = billing.notifications.some(
        (n) => n.userId === input.userId && n.eventType === 'credit_low' && Date.now() - n.createdAt < DAY_MS
      );
      if (!alreadyRecent) {
        pushNotification(billing, {
          userId: input.userId,
          eventType: 'credit_low',
          title: 'AI credits running low',
          message: `You have ${remaining} credits remaining in this billing cycle.`,
          toggleKey: 'creditLow',
        });
      }
    } else if (warning === 'exhausted') {
      pushNotification(billing, {
        userId: input.userId,
        eventType: 'credit_exhausted',
        title: 'AI credits exhausted',
        message: 'Purchase a credit pack or upgrade your plan in Billing to keep building.',
        toggleKey: 'creditLow',
      });
    }
  });
}

export function getUserEntitlementFlags(userId: string) {
  const store = readStore();
  const billing = getBilling(store);
  const policy = getCreditPolicy(billing.settings);
  const sub = getLatestSubscription(billing, userId);
  const activeSub =
    sub && (sub.status === 'active' || sub.status === 'trialing' || sub.status === 'grace_period')
      ? sub
      : null;
  const plan = activeSub ? billing.plans.find((p) => p.id === activeSub.planId) ?? null : null;
  if (!plan) {
    return {
      hasActivePlan: false,
      planName: null as string | null,
      badgeRequired: false,
      githubSyncAllowed: true,
      modelTier: 'free' as const,
      rolloverMonths: 0,
      badgeConfig: policy.publishedBadge,
    };
  }
  const flags = getPlanEntitlementFlags(plan);
  return {
    hasActivePlan: true,
    planName: plan.name,
    ...flags,
    badgeConfig: policy.publishedBadge,
  };
}

export function getUserModelAccessSummary(userId: string | null) {
  const store = readStore();
  const billing = getBilling(store);
  const policy = getCreditPolicy(billing.settings);
  if (!userId) {
    return {
      hasActivePlan: false,
      planName: null as string | null,
      modelTier: 'free' as const,
      creditsPerChat: policy.chat.simple,
      creditsPerBuild: policy.build.standard,
      ownerFreeModels: policy.modelTiers.freeModels,
      noSilentPaidFallbackForFree: policy.modelTiers.noSilentPaidFallbackForFree,
      canAccessModel: (modelId: string, isFreeModel: boolean) => {
        if (isFreeModel || modelId === 'auto') return { allowed: true as const };
        return {
          allowed: false as const,
          reason: 'Sign in and choose a paid plan to unlock individual premium models. Auto (Groq) is available now.',
        };
      },
    };
  }
  const { plan } = getActivePlanAndBalanceForUser(userId);
  if (!plan) {
    return {
      hasActivePlan: false,
      planName: null as string | null,
      modelTier: 'free' as const,
      creditsPerChat: policy.chat.simple,
      creditsPerBuild: policy.build.standard,
      ownerFreeModels: policy.modelTiers.freeModels,
      noSilentPaidFallbackForFree: policy.modelTiers.noSilentPaidFallbackForFree,
      canAccessModel: (modelId: string, isFreeModel: boolean) => {
        if (isFreeModel || modelId === 'auto' || policy.modelTiers.freeModels.includes(modelId)) {
          return { allowed: true as const };
        }
        return {
          allowed: false as const,
          reason: `Free plan allows Free models only (${policy.modelTiers.freeModels.join(', ')}). Auto is available without paid-model fallback.`,
        };
      },
    };
  }
  const flags = getPlanEntitlementFlags(plan);
  return {
    hasActivePlan: true,
    planName: plan.name,
    modelTier: flags.modelTier,
    creditsPerChat: plan.entitlements.creditsPerChat,
    creditsPerBuild: plan.entitlements.creditsPerBuild,
    ownerFreeModels: policy.modelTiers.freeModels,
    noSilentPaidFallbackForFree: policy.modelTiers.noSilentPaidFallbackForFree,
    canAccessModel: (modelId: string, isFreeModel: boolean) => {
      if (isFreeModel || modelId === 'auto') return { allowed: true as const };
      const check = isModelAllowedForPlan({ plan, requestedModel: modelId, policy });
      return check.allowed
        ? { allowed: true as const }
        : { allowed: false as const, reason: check.reason || `Upgrade from ${plan.name} to unlock ${modelId}.` };
    },
  };
}

export async function reserveUserAiCredits(input: {
  userId: string;
  workspaceId: string | null;
  projectId: string | null;
  idempotencyKey: string;
  operationType: CreditOperationType;
  complexity?: string;
  model: string;
  approvedCredits?: number;
}): Promise<{
  ok: boolean;
  enforced: boolean;
  reservationId?: string;
  reservedCredits?: number;
  maxRetries?: number;
  deduplicated?: boolean;
  code?: 'model_not_allowed' | 'credits_exhausted' | 'approval_required' | 'credit_service_unavailable';
  error?: string;
}> {
  if (isSupabaseConfigured()) {
    try {
      const billing = getBilling(readStore());
      const active = getActivePlanAndBalanceForUser(input.userId);
      const policy = getCreditPolicy(billing.settings);
      const modelPlan = active.plan?.isFree ? { ...active.plan, allowedModels: [] } : active.plan;
      const modelAllowed = modelPlan
        ? isModelAllowedForPlan({ plan: modelPlan, requestedModel: input.model, policy }).allowed
        : input.model === 'auto' || policy.modelTiers.freeModels.includes(input.model);
      if (!modelAllowed) {
        return {
          ok: false,
          enforced: true,
          code: 'model_not_allowed',
          error: `Free plan allows Free models only (${policy.modelTiers.freeModels.join(', ')}). Upgrade to access ${input.model}.`,
        };
      }
      const estimate = estimateOperationCredits({
        policy,
        operationType: input.operationType,
        complexity: input.complexity,
      });
      const approved = input.approvedCredits ?? estimate.estimatedCredits;
      if (estimate.estimatedCredits > approved) {
        return {
          ok: false, enforced: true, code: 'approval_required',
          error: `This operation requires ${estimate.estimatedCredits} credits, exceeding your approved budget of ${approved} credits. Please approve the updated estimate first.`,
        };
      }

      // The Free plan receives 20 credits per UTC calendar month, with no rollover.
      // Paid allowances are granted per active subscription period when that plan exists.
      let allowance: number | null = 20;
      let bucketType: 'promotional' | 'subscription' | 'purchased' = 'subscription';
      let sourceType: 'welcome' | 'plan_allowance' = 'plan_allowance';
      let idempotencyKey = `free_monthly:${input.userId}:${new Date().toISOString().slice(0, 7)}`;
      let expiresAt = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)).toISOString();
      let sourceReference: string | null = null;

      if (active.plan && active.subscription) {
        allowance = active.plan.entitlements.monthlyAiCredits;
        idempotencyKey = `subscription_period:${active.subscription.id}:${active.subscription.currentPeriodStart}`;
        expiresAt = new Date(active.subscription.currentPeriodEnd).toISOString();
        sourceReference = active.subscription.id;
      }

      if (allowance === null) {
        return { ok: true, enforced: false };
      }
      if (allowance > 0) {
        await grantUserCredits({
          userId: input.userId,
          bucketType,
          sourceType,
          idempotencyKey,
          credits: allowance,
          expiresAt,
          sourceReference,
          description: active.plan ? `${active.plan.name} subscription allowance` : 'Free monthly AI allowance',
          metadata: { planId: active.plan?.id ?? 'free', periodStart: active.subscription?.currentPeriodStart ?? null },
        });
      }

      const reservation = await reserveUserCredits({
        userId: input.userId,
        idempotencyKey: input.idempotencyKey,
        amount: estimate.estimatedCredits,
        operationType: input.operationType,
        complexity: estimate.complexity,
        model: input.model,
        maxRetries: estimate.includedRetries,
        reason: `Reserved for ${input.operationType} (${estimate.complexity})`,
      });
      if (!reservation.ok) {
        return {
          ok: false,
          enforced: true,
          code: reservation.code === 'credits_exhausted' ? 'credits_exhausted' : 'credit_service_unavailable',
          error: reservation.code === 'credits_exhausted'
            ? `Insufficient credits (${reservation.available_credits ?? 0} available, ${reservation.required_credits ?? estimate.estimatedCredits} required).`
            : 'The credit wallet could not reserve credits. Please try again.',
        };
      }
      return {
        ok: true,
        enforced: true,
        reservationId: reservation.reservation_id,
        reservedCredits: reservation.reserved_credits,
        maxRetries: reservation.max_retries,
        deduplicated: reservation.deduplicated,
      };
    } catch (error) {
      return {
        ok: false,
        enforced: true,
        code: 'credit_service_unavailable',
        error: error instanceof Error ? error.message : 'The credit service is temporarily unavailable.',
      };
    }
  }

  return mutateStore((state) => {
    const billing = getBilling(state);
    const sub = getLatestSubscription(billing, input.userId);
    const hasActiveSubscription = Boolean(
      sub && (sub.status === 'active' || sub.status === 'trialing' || sub.status === 'grace_period')
    );
    const plan = hasActiveSubscription
      ? billing.plans.find((p) => p.id === sub?.planId) ?? null
      : getFreePlanOrDefault(billing.plans);
    if (!plan) {
      return {
        ok: false,
        enforced: true,
        code: 'credit_service_unavailable',
        error: 'The Free plan credit allowance is not configured. AI requests are paused until billing is available.',
      };
    }

    const policy = getCreditPolicy(billing.settings);
    const effectivePlan = !hasActiveSubscription || plan.isFree ? { ...plan, allowedModels: [] } : plan;
    const modelAllowed = isModelAllowedForPlan({ plan: effectivePlan, requestedModel: input.model, policy }).allowed;
    if (!modelAllowed) {
      return {
        ok: false,
        enforced: true,
        code: 'model_not_allowed',
        error: `Free plan allows Free models only (${policy.modelTiers.freeModels.join(', ')}). No silent paid-model fallback is permitted.`,
      };
    }
    const balance = ensureUsageBalanceForPlan(billing, input.userId, effectivePlan, false);
    if (!billing.creditReservations) billing.creditReservations = [];

    const est = estimateOperationCredits({
      policy,
      operationType: input.operationType,
      complexity: input.complexity,
    });

    const res = reserveCreditsAtomic({
      balance,
      plan: effectivePlan,
      policy,
      reservations: billing.creditReservations,
      userId: input.userId,
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      idempotencyKey: input.idempotencyKey,
      operationType: input.operationType,
      complexity: est.complexity,
      model: input.model,
      amount: est.estimatedCredits,
      approvedCredits: input.approvedCredits,
      maxRetries: est.includedRetries,
    });

    if (!res.ok) {
      return { ok: false, enforced: true, code: res.code, error: res.error };
    }
    return {
      ok: true,
      enforced: true,
      reservationId: res.reservation?.id,
      reservedCredits: res.reservation?.reservedCredits,
      maxRetries: res.reservation?.maxRetries,
      deduplicated: res.deduplicated,
    };
  });
}

export async function settleUserAiCredits(input: {
  reservationId: string;
  actualCredits?: number;
  description?: string;
}): Promise<{ chargedCredits: number; releasedCredits: number }> {
  if (isSupabaseConfigured()) {
    const result = await settleUserCreditReservation({
      reservationId: input.reservationId,
      actualCredits: input.actualCredits,
      description: input.description,
    });
    return {
      chargedCredits: result.charged_credits ?? 0,
      releasedCredits: result.released_credits ?? 0,
    };
  }
  return mutateStore((state) => {
    const billing = getBilling(state);
    const reservation = billing.creditReservations?.find((r) => r.id === input.reservationId);
    if (!reservation) return { chargedCredits: 0, releasedCredits: 0 };
    const balance = billing.usageBalances.find((b) => b.userId === reservation.userId);
    if (!balance) return { chargedCredits: 0, releasedCredits: 0 };
    const policy = getCreditPolicy(billing.settings);
    const settled = settleCreditReservation({
      balance,
      reservation,
      ledger: billing.usageTransactions,
      policy,
      actualCredits: input.actualCredits,
      description: input.description,
    });
    return {
      chargedCredits: settled.chargedCredits,
      releasedCredits: settled.releasedCredits,
    };
  });
}

export async function failUserAiCredits(input: {
  reservationId: string;
  aiAttempted: boolean;
  reason: string;
}) {
  if (isSupabaseConfigured()) {
    try {
      return await failUserCreditReservation({
        reservationId: input.reservationId,
        aiAttempted: input.aiAttempted,
        reason: input.reason,
      });
    } catch (error) {
      return {
        action: 'persistence_error' as const,
        retries_remaining: 0,
        charged_credits: 0,
        error: error instanceof Error ? error.message : 'Credit failure could not be recorded.',
      };
    }
  }
  return mutateStore((state) => {
    const billing = getBilling(state);
    const reservation = billing.creditReservations?.find((r) => r.id === input.reservationId);
    if (!reservation) return { action: 'already_finalized' as const, retriesRemaining: 0, chargedCredits: 0 };
    const balance = billing.usageBalances.find((b) => b.userId === reservation.userId);
    if (!balance) return { action: 'already_finalized' as const, retriesRemaining: 0, chargedCredits: 0 };
    const policy = getCreditPolicy(billing.settings);
    return recordFailedAiAttempt({
      balance,
      reservation,
      ledger: billing.usageTransactions,
      policy,
      aiAttempted: input.aiAttempted,
      reason: input.reason,
    });
  });
}

// ============================================================================
// ZOD SCHEMAS
// ============================================================================
const PlanFeatureSchema = z.object({
  id: z.string().max(80).optional(),
  label: z.string().trim().min(1).max(160),
  detail: z.string().trim().max(240).optional().default(''),
  included: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(500).optional().default(0),
});

const EntitlementsSchema = z.object({
  monthlyAiCredits: z.number().int().min(0).max(10_000_000).nullable().optional().default(null),
  dailyAiLimit: z.number().int().min(0).max(100_000).nullable().optional().default(null),
  maxProjects: z.number().int().min(0).max(100_000).nullable().optional().default(null),
  storageLimitMb: z.number().int().min(0).max(10_000_000).nullable().optional().default(null),
  aiGenerationLimit: z.number().int().min(0).max(10_000_000).nullable().optional().default(null),
  imageGenerationLimit: z.number().int().min(0).max(10_000_000).nullable().optional().default(null),
  maxTeamMembers: z.number().int().min(1).max(100_000).nullable().optional().default(null),
  creditsPerBuild: z.number().int().min(0).max(1000).optional().default(2),
  creditsPerChat: z.number().int().min(0).max(1000).optional().default(1),
  creditsPerImage: z.number().int().min(0).max(1000).optional().default(2),
  creditExpirationDays: z.number().int().min(1).max(3650).nullable().optional().default(null),
  resetSchedule: z.enum(['daily', 'monthly', 'billing_cycle', 'never']).optional().default('monthly'),
  priorityProcessing: z.boolean().optional().default(false),
  customIntegrations: z.boolean().optional().default(false),
});

const PlanCreateSchema = z.object({
  slug: z.string().trim().min(1).max(60).optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).optional().default(''),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
  isFree: z.boolean().optional().default(false),
  isCustomPricing: z.boolean().optional().default(false),
  isPopular: z.boolean().optional().default(false),
  published: z.boolean().optional().default(false),
  archived: z.boolean().optional().default(false),
  currency: z.string().trim().min(3).max(3).optional().default('USD'),
  priceMonthlyCents: z.number().int().min(0).max(100_000_000).nullable().optional().default(null),
  priceAnnualCents: z.number().int().min(0).max(1_000_000_000).nullable().optional().default(null),
  customIntervalLabel: z.string().trim().max(60).nullable().optional().default(null),
  customIntervalDays: z.number().int().min(1).max(3650).nullable().optional().default(null),
  customIntervalPriceCents: z.number().int().min(0).max(1_000_000_000).nullable().optional().default(null),
  promoPriceMonthlyCents: z.number().int().min(0).max(100_000_000).nullable().optional().default(null),
  promoPriceAnnualCents: z.number().int().min(0).max(1_000_000_000).nullable().optional().default(null),
  promoLabel: z.string().trim().max(60).nullable().optional().default(null),
  promoEndsAt: z.number().int().min(0).nullable().optional().default(null),
  trialDays: z.number().int().min(0).max(365).optional().default(0),
  allowUpgrade: z.boolean().optional().default(true),
  allowDowngrade: z.boolean().optional().default(true),
  allowedModels: z.array(z.string().trim().min(1).max(80)).max(20).optional().default(['gemini-helium']),
  ctaLabel: z.string().trim().min(1).max(60).optional().default('Get started'),
  badgeLabel: z.string().trim().max(40).nullable().optional().default(null),
  checkoutEnabled: z.boolean().optional().default(false),
  features: z.array(PlanFeatureSchema).max(40).optional().default([]),
  entitlements: EntitlementsSchema.optional(),
  gracePeriodDays: z.number().int().min(0).max(90).optional().default(7),
  downgradeTiming: z.enum(['immediate', 'period_end']).optional().default('period_end'),
  upgradeTiming: z.enum(['immediate', 'period_end']).optional().default('immediate'),
});

const CouponSchema = z.object({
  code: z.string().trim().min(2).max(40),
  description: z.string().trim().max(240).optional().default(''),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().int().min(1).max(100_000_000),
  currency: z.string().trim().min(3).max(3).optional().default('USD'),
  duration: z.enum(['once', 'recurring']).optional().default('once'),
  durationMonths: z.number().int().min(1).max(120).nullable().optional().default(null),
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().optional().default(null),
  applicablePlanIds: z.array(z.string().trim().min(1).max(80)).max(50).optional().default([]),
  active: z.boolean().optional().default(true),
  expiresAt: z.number().int().min(0).nullable().optional().default(null),
});

const CreditPackageSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240).optional().default(''),
  credits: z.number().int().min(1).max(10_000_000),
  priceCents: z.number().int().min(0).max(100_000_000),
  currency: z.string().trim().min(3).max(3).optional().default('USD'),
  expirationDays: z.number().int().min(1).max(3650).nullable().optional().default(null),
  active: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
});

function slugifyPlan(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || `plan-${crypto.randomBytes(3).toString('hex')}`
  );
}

function defaultEntitlements(): BillingPlanEntitlements {
  return {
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
  };
}

// ============================================================================
// 1. PUBLIC PRICING & COUPON VALIDATION
// ============================================================================
billingRouter.get('/billing/plans', async (_req: Request, res: Response) => {
  try {
    if (isSupabaseConfigured()) {
      const catalog = await loadSupabaseBillingCatalog();
      if (catalog) {
        res.json({
          source: 'supabase',
          currency: catalog.settings.defaultCurrency,
          taxEnabled: catalog.settings.taxEnabled,
          taxLabel: catalog.settings.taxLabel,
          taxRatePercent: catalog.settings.taxRatePercent,
          renewalPolicy: catalog.settings.renewalPolicy,
          refundPolicy: catalog.settings.refundPolicy,
          plans: catalog.plans,
          creditPackages: catalog.creditPackages,
          providers: catalog.providers.map((p) => toPublicProviderInfo(p, false)),
        });
        return;
      }
    }
    const billing = getBilling(readStore());
    const publishedPlans = billing.plans
      .filter((p) => p.published && !p.archived)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);
    const creditPackages = billing.creditPackages
      .filter((p) => p.active)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.credits - b.credits);
    res.json({
      source: 'server-store',
      currency: billing.settings.defaultCurrency,
      taxEnabled: billing.settings.taxEnabled,
      taxLabel: billing.settings.taxLabel,
      taxRatePercent: billing.settings.taxRatePercent,
      renewalPolicy: billing.settings.renewalPolicy,
      refundPolicy: billing.settings.refundPolicy,
      plans: publishedPlans,
      creditPackages,
      providers: billing.providerSettings.map((p) => toPublicProviderInfo(p, false)),
    });
  } catch (error) {
    res.status(503).json({ error: error instanceof Error ? error.message : 'Pricing catalog is temporarily unavailable.' });
  }
});

billingRouter.post('/billing/coupons/validate', (req: Request, res: Response) => {
  const schema = z.object({
    code: z.string().trim().min(1).max(40),
    planId: z.string().trim().min(1).max(80).optional(),
    interval: z.enum(['monthly', 'annual', 'custom', 'free']).optional().default('monthly'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ valid: false, error: 'Please enter a valid coupon code.' });
    return;
  }

  const billing = getBilling(readStore());
  const normalizedCode = parsed.data.code.toUpperCase();
  const coupon = billing.coupons.find((c) => c.code.toUpperCase() === normalizedCode);

  let amountCents = 0;
  let currency = billing.settings.defaultCurrency;
  if (parsed.data.planId) {
    const plan = billing.plans.find((p) => p.id === parsed.data.planId && p.published && !p.archived);
    if (!plan) {
      res.status(404).json({ valid: false, error: 'Selected plan is not available.' });
      return;
    }
    currency = plan.currency;
    const price = computePlanEffectivePrice({ plan, interval: parsed.data.interval });
    if (price.baseAmountCents === null) {
      res.json({ valid: false, error: 'Coupons do not apply to custom-priced plans.' });
      return;
    }
    amountCents = price.baseAmountCents;
  } else {
    amountCents = 10000;
  }

  const result = validateAndComputeCoupon({
    coupon,
    amountCents,
    planId: parsed.data.planId ?? null,
    currency,
  });

  if (!result.valid || !coupon) {
    res.status(400).json({ valid: false, error: result.error || 'Coupon is not valid.' });
    return;
  }

  res.json({
    valid: true,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    currency: coupon.currency,
    duration: coupon.duration,
    description: coupon.description,
    discountCents: parsed.data.planId ? result.discountCents : 0,
    finalAmountCents: parsed.data.planId ? result.finalAmountCents : 0,
  });
});

// ============================================================================
// 2. CUSTOMER BILLING ROUTES (requireAuth)
// ============================================================================
billingRouter.get('/billing/me', requireAuth, async (req: Request, res: Response) => {
  try {
  const user = req.authUser!;
  const billing = getBilling(readStore());
  const catalog = isSupabaseConfigured() ? await loadSupabaseBillingCatalog() : null;
  const customer = billing.customers.find((c) => c.userId === user.uid);
  const subscription = getLatestSubscription(billing, user.uid);
  const selectedPlan = subscription
    ? catalog?.plans.find((p) => p.id === subscription.planId) ?? billing.plans.find((p) => p.id === subscription.planId) ?? null
    : getFreePlanOrDefault(catalog?.plans ?? billing.plans);
  const currentPlan = selectedPlan?.isFree ? getFreePlanOrDefault([selectedPlan]) : selectedPlan;
  const availablePlans = catalog?.plans ?? billing.plans
    .filter((p) => p.published && !p.archived)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const creditPackages = catalog?.creditPackages ?? billing.creditPackages
    .filter((p) => p.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const billingSettings = catalog?.settings ?? billing.settings;
  const publicProviders = (catalog?.providers ?? billing.providerSettings).map((p) => toPublicProviderInfo(p, false));

  const rawBalance = billing.usageBalances.find((b) => b.userId === user.uid) ?? null;
  const buckets = getWalletBuckets(rawBalance);
  const wallet = isSupabaseConfigured() ? await getUserCreditWalletSummary(user.uid) : null;
  const durableLedger = isSupabaseConfigured() ? await listUserCreditLedger(user.uid, 100) : null;
  const policy = getCreditPolicy(billing.settings);
  const flags = getPlanEntitlementFlags(currentPlan);
  const monthlyAllowance = currentPlan?.entitlements.monthlyAiCredits ?? 20;
  const periodStart = subscription?.currentPeriodStart ?? Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1);
  const nextResetAt = subscription?.currentPeriodEnd ?? Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1);
  const durableUsageBalance = wallet ? {
    userId: user.uid,
    planId: currentPlan?.id ?? null,
    monthlyAllowance,
    bonusCredits: wallet.promotional_credits + wallet.purchased_credits,
    creditsUsedPeriod: typeof monthlyAllowance === 'number' ? Math.max(0, monthlyAllowance - wallet.subscription_credits) : 0,
    subscriptionCredits: wallet.subscription_credits,
    purchasedCredits: wallet.purchased_credits,
    reservedCredits: wallet.reserved_credits,
    availableCredits: wallet.available_credits,
    dailyRequestsUsed: 0,
    dailyWindowDate: new Date().toISOString().slice(0, 10),
    imageGenerationsUsed: 0,
    periodStart,
    nextResetAt,
    updatedAt: Date.now(),
  } : null;
  const mappedLedger = durableLedger?.map((entry) => {
    const metadata = (entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : {}) as Record<string, unknown>;
    const operationType = typeof metadata.operation_type === 'string' ? metadata.operation_type : undefined;
    const feature = entry.entry_type === 'purchase' ? 'credit_purchase'
      : entry.entry_type === 'grant' ? 'credit_grant'
      : entry.entry_type === 'release' || entry.entry_type === 'expiry' ? 'refund_adjustment'
      : operationType === 'build' ? 'ai_build'
      : operationType === 'edit' ? 'ai_edit'
      : operationType === 'fix_error' ? 'fix_error'
      : operationType === 'image_gen' ? 'image_gen'
      : operationType === 'video_gen' ? 'video_gen'
      : 'ai_chat';
    return {
      id: String(entry.id),
      userId: String(entry.user_id),
      workspaceId: null,
      projectId: null,
      feature,
      model: null,
      creditsDelta: Number(entry.credits_delta ?? 0),
      balanceAfter: Number(entry.available_after ?? 0),
      referenceId: entry.reservation_id ? String(entry.reservation_id) : entry.lot_id ? String(entry.lot_id) : null,
      description: String(entry.description ?? ''),
      operationType,
      status: entry.entry_type === 'reserve' ? 'reserved' : entry.entry_type === 'release' ? 'released' : 'settled',
      createdAt: new Date(String(entry.created_at)).getTime(),
    };
  }) ?? null;

  res.json({
    customer: {
      userId: user.uid,
      email: user.email,
      displayName: user.name,
      countryCode: customer?.countryCode ?? null,
      preferredCurrency: customer?.preferredCurrency ?? billingSettings.defaultCurrency,
    },
    subscription,
    currentPlan,
    availablePlans,
    creditPackages,
    usageBalance: durableUsageBalance ?? (rawBalance
      ? {
          ...rawBalance,
          subscriptionCredits: buckets.subscriptionCredits,
          purchasedCredits: buckets.purchasedCredits,
          reservedCredits: buckets.reservedCredits,
        }
      : null),
    usageTransactions: mappedLedger ?? billing.usageTransactions.filter((t) => t.userId === user.uid).slice(0, 100),
    invoices: billing.invoices.filter((i) => i.userId === user.uid).slice(0, 100),
    transactions: billing.transactions.filter((t) => t.userId === user.uid).slice(0, 100),
    paymentMethods: billing.paymentMethods.filter((m) => m.userId === user.uid),
    notifications: billing.notifications.filter((n) => n.userId === user.uid).slice(0, 50),
    providers: billing.providerSettings.map((p) => toPublicProviderInfo(p, false)),
    settings: {
      defaultCurrency: billingSettings.defaultCurrency,
      taxEnabled: billingSettings.taxEnabled,
      taxLabel: billingSettings.taxLabel,
      taxRatePercent: billingSettings.taxRatePercent,
      billingEmail: billingSettings.billingEmail,
      refundPolicy: billingSettings.refundPolicy,
      renewalPolicy: billingSettings.renewalPolicy,
      cancellationPolicy: billingSettings.cancellationPolicy,
    },
    creditPolicy: policy,
    entitlementFlags: flags,
  });
  } catch (error) {
    res.status(503).json({ error: error instanceof Error ? error.message : 'Billing data is temporarily unavailable.' });
  }
});

// Public / customer credit policy rules (never hardcoded in UI)
billingRouter.get('/billing/rules', (_req: Request, res: Response) => {
  const billing = getBilling(readStore());
  res.json({
    creditPolicy: getCreditPolicy(billing.settings),
  });
});

// Server-authoritative credit estimate & model entitlement preview
billingRouter.post('/billing/estimate', requireAuth, (req: Request, res: Response) => {
  const schema = z.object({
    operationType: z.enum(['build', 'edit', 'chat', 'fix_error', 'image_gen', 'video_gen']),
    complexity: z.string().trim().max(40).optional(),
    quality: z.enum(['basic', 'standard', 'high_quality', 'premium']).optional(),
    durationSec: z.union([z.literal(5), z.literal(10)]).optional(),
    quantity: z.number().int().min(1).max(50).optional(),
    upscale: z.boolean().optional(),
    backgroundRemoval: z.boolean().optional(),
    model: z.string().trim().min(1).max(80).optional().default('gemini-helium'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid estimate payload.' });
    return;
  }

  const user = req.authUser!;
  const billing = getBilling(readStore());
  const policy = getCreditPolicy(billing.settings);
  const { plan, balance } = getActivePlanAndBalanceForUser(user.uid);
  const effectivePlan = plan ?? getFreePlanOrDefault(billing.plans);
  const effectiveBalance = balance ?? billing.usageBalances.find((item) => item.userId === user.uid) ?? null;
  const est = estimateOperationCredits({
    policy,
    operationType: parsed.data.operationType,
    complexity: parsed.data.complexity,
    quality: parsed.data.quality,
    durationSec: parsed.data.durationSec,
    quantity: parsed.data.quantity,
    upscale: parsed.data.upscale,
    backgroundRemoval: parsed.data.backgroundRemoval,
  });
  const modelPlan = !plan || plan.isFree ? { ...effectivePlan, allowedModels: [] } : effectivePlan;
  const modelCheck = isModelAllowedForPlan({ plan: modelPlan, requestedModel: parsed.data.model, policy });
  const freeAllowance = effectivePlan.entitlements.monthlyAiCredits ?? 20;
  const wallet = effectiveBalance
    ? getWalletBuckets(effectiveBalance)
    : {
        subscriptionCredits: freeAllowance,
        purchasedCredits: 0,
        reservedCredits: 0,
        availableCredits: freeAllowance,
      };
  const sufficientCredits = wallet.availableCredits === null || wallet.availableCredits >= est.estimatedCredits;

  res.json({
    operationType: parsed.data.operationType,
    ...est,
    modelAllowed: modelCheck.allowed,
    modelReason: modelCheck.reason,
    wallet: {
      ...wallet,
      spendingOrder: policy.wallet.spendingOrder,
    },
    sufficientCredits,
    planName: effectivePlan.name,
  });
});

billingRouter.post('/billing/reservations', requireAuth, async (req: Request, res: Response) => {
  const schema = z.object({
    idempotencyKey: z.string().trim().min(6).max(120),
    operationType: z.enum(['build', 'edit', 'chat', 'fix_error', 'image_gen', 'video_gen']),
    complexity: z.string().trim().max(40).optional(),
    model: z.string().trim().min(1).max(80).optional().default('gemini-helium'),
    workspaceId: z.string().trim().max(128).nullable().optional().default(null),
    projectId: z.string().trim().max(128).nullable().optional().default(null),
    approvedCredits: z.number().int().min(0).max(100000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reservation request.' });
    return;
  }
  const result = await reserveUserAiCredits({
    userId: req.authUser!.uid,
    workspaceId: parsed.data.workspaceId,
    projectId: parsed.data.projectId,
    idempotencyKey: parsed.data.idempotencyKey,
    operationType: parsed.data.operationType,
    complexity: parsed.data.complexity,
    model: parsed.data.model,
    approvedCredits: parsed.data.approvedCredits,
  });
  if (!result.ok) {
    res.status(result.code === 'model_not_allowed' ? 403 : result.code === 'approval_required' ? 409 : 429).json(result);
    return;
  }
  res.json(result);
});

billingRouter.post('/billing/reservations/:id/settle', requireAuth, async (req: Request, res: Response) => {
  const schema = z.object({
    outcome: z.enum(['succeeded', 'failed_ai', 'failed_platform']),
    actualCredits: z.number().int().min(0).max(100000).optional(),
    reason: z.string().trim().max(240).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settle payload.' });
    return;
  }
  let reservationId = req.params.id;
  if (isSupabaseConfigured()) {
    const existing = await getUserCreditReservation(reservationId, req.authUser!.uid);
    if (!existing) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }
  } else {
    const billing = getBilling(readStore());
    const existing = billing.creditReservations?.find((r) => r.id === reservationId);
    if (!existing || existing.userId !== req.authUser!.uid) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }
  }
  if (parsed.data.outcome === 'succeeded') {
    const out = await settleUserAiCredits({
      reservationId,
      actualCredits: parsed.data.actualCredits,
      description: parsed.data.reason || undefined,
    });
    res.json({ ok: true, outcome: 'settled', ...out });
    return;
  }
  const out = await failUserAiCredits({
    reservationId,
    aiAttempted: parsed.data.outcome === 'failed_ai',
    reason: parsed.data.reason || (parsed.data.outcome === 'failed_ai' ? 'AI attempt unsuccessful' : 'Platform error before AI ran'),
  });
  res.json({ ok: true, ...out });
});

billingRouter.post('/billing/checkout', requireAuth, async (req: Request, res: Response) => {
  const schema = z.object({
    planId: z.string().trim().min(1).max(80),
    interval: z.enum(['monthly', 'annual', 'custom', 'free']).optional().default('monthly'),
    provider: z.enum(['stripe', 'paystack']).optional(),
    couponCode: z.string().trim().max(40).optional(),
    countryCode: z.string().trim().max(2).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid checkout request payload.' });
    return;
  }

  const user = req.authUser!;
  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdminClient();
    const { data: catalogPlan, error: catalogError } = await admin!
      .from('billing_plans')
      .select('id,is_free,is_custom_pricing,published,archived,checkout_enabled')
      .eq('id', parsed.data.planId)
      .maybeSingle();
    if (catalogError) {
      res.status(503).json({ error: 'Unable to verify the selected plan.' });
      return;
    }
    if (catalogPlan && (!catalogPlan.published || catalogPlan.archived)) {
      res.status(404).json({ error: 'Selected plan was not found or is not published.' });
      return;
    }
    if (catalogPlan && !catalogPlan.is_free && !catalogPlan.checkout_enabled) {
      res.status(409).json({ error: 'Checkout for this plan is not enabled yet. No payment has been initiated.' });
      return;
    }
    if (catalogPlan?.is_free) {
      res.status(409).json({ error: 'The Free plan is included by default. No checkout is required.' });
      return;
    }
  }
  const state = readStore();
  const billing = getBilling(state);
  const plan = billing.plans.find((p) => p.id === parsed.data.planId && p.published && !p.archived);
  if (!plan) {
    res.status(404).json({ error: 'Selected plan was not found or is not published.' });
    return;
  }

  if (plan.isCustomPricing) {
    mutateStore((s) => {
      const b = getBilling(s);
      ensureCustomer(b, user, parsed.data.countryCode);
      pushNotification(b, {
        userId: user.uid,
        eventType: 'enterprise_inquiry',
        title: `Custom plan inquiry submitted`,
        message: `Your request for ${plan.name} has been logged. Our team will reach out via ${user.email}.`,
      });
    });
    res.json({ status: 'inquiry_received', message: `Enterprise inquiry received for ${plan.name}.` });
    return;
  }

  const interval: BillingInterval = plan.isFree ? 'free' : parsed.data.interval;
  let coupon: BillingCouponRecord | null = null;
  if (parsed.data.couponCode) {
    coupon = billing.coupons.find((c) => c.code.toUpperCase() === parsed.data.couponCode!.toUpperCase()) ?? null;
  }

  const taxRate = billing.settings.taxEnabled ? billing.settings.taxRatePercent : 0;
  const pricing = computePlanEffectivePrice({
    plan,
    interval,
    coupon,
    taxRatePercent: taxRate,
  });

  if (pricing.error || pricing.totalCents === null) {
    res.status(400).json({ error: pricing.error || 'This plan does not have a configured price yet.' });
    return;
  }

  // Free plan activation (server-authoritative, no payment provider needed)
  if (plan.isFree || pricing.totalCents === 0) {
    const activated = mutateStore((s) => {
      const b = getBilling(s);
      const cust = ensureCustomer(b, user, parsed.data.countryCode);
      const now = Date.now();
      const prevSub = getLatestSubscription(b, user.uid);
      if (prevSub && prevSub.id) {
        prevSub.status = 'canceled';
        prevSub.canceledAt = now;
        prevSub.updatedAt = now;
      }
      const sub: BillingSubscriptionRecord = {
        id: makeId('sub'),
        customerId: cust.id,
        userId: user.uid,
        planId: plan.id,
        planName: plan.name,
        provider: 'free',
        providerSubscriptionId: null,
        status: 'active',
        billingInterval: interval,
        currency: plan.currency,
        unitAmountCents: 0,
        discountAmountCents: pricing.discountCents,
        currentPeriodStart: now,
        currentPeriodEnd: periodEndForInterval(now, interval, plan.customIntervalDays),
        trialEnd: null,
        gracePeriodEnd: null,
        cancelAtPeriodEnd: false,
        canceledAt: null,
        scheduledPlanId: null,
        scheduledInterval: null,
        appliedCouponId: coupon?.id ?? null,
        createdAt: now,
        updatedAt: now,
      };
      b.subscriptions.unshift(sub);
      const bal = ensureUsageBalanceForPlan(b, user.uid, plan, true);
      pushNotification(b, {
        userId: user.uid,
        eventType: 'subscription_activated',
        title: `${plan.name} plan activated`,
        message: `You are now on the ${plan.name} plan.`,
        toggleKey: 'subscriptionActivated',
      });
      return { sub, bal };
    });
    res.json({ status: 'activated', subscription: activated.sub, usageBalance: activated.bal });
    return;
  }

  // Paid plan: pick country-aware provider
  const country = parsed.data.countryCode?.trim().toUpperCase() || null;
  let providerId: PaymentProviderId =
    parsed.data.provider ??
    (country && ['NG', 'GH', 'ZA', 'KE'].includes(country) ? 'paystack' : 'stripe');

  let providerCfg = getProviderRecord(billing, providerId);
  if (!isProviderAvailableForCountry(providerCfg, country)) {
    const altId: PaymentProviderId = providerId === 'stripe' ? 'paystack' : 'stripe';
    const altCfg = getProviderRecord(billing, altId);
    if (altCfg.enabled) {
      providerId = altId;
      providerCfg = altCfg;
    }
  }

  if (!providerCfg.enabled) {
    res.status(503).json({
      error: `${providerId === 'stripe' ? 'Stripe' : 'Paystack'} is not enabled yet. The platform owner must enable a payment provider in Owner → Billing → Providers.`,
    });
    return;
  }

  const secretKey = providerId === 'stripe' ? getStripeSecretKey() : getPaystackSecretKey();
  if (!secretKey) {
    res.status(503).json({
      error: `${providerId === 'stripe' ? 'STRIPE_SECRET_KEY' : 'PAYSTACK_SECRET_KEY'} is not configured on the server. Live checkout cannot start until credentials are added to server environment secrets.`,
    });
    return;
  }

  const origin = resolveAppOrigin(req);
  const idempotencyKey = `chk_${user.uid}_${plan.id}_${interval}_${crypto.randomBytes(6).toString('hex')}`;
  const now = Date.now();
  const txId = makeId('tx');
  const subId = makeId('sub');

  const pendingSub: BillingSubscriptionRecord = {
    id: subId,
    customerId: '',
    userId: user.uid,
    planId: plan.id,
    planName: plan.name,
    provider: providerId,
    providerSubscriptionId: null,
    status: 'incomplete',
    billingInterval: interval,
    currency: plan.currency.toUpperCase(),
    unitAmountCents: pricing.baseAmountCents ?? 0,
    discountAmountCents: pricing.discountCents,
    currentPeriodStart: now,
    currentPeriodEnd: periodEndForInterval(now, interval, plan.customIntervalDays),
    trialEnd: plan.trialDays > 0 ? now + plan.trialDays * DAY_MS : null,
    gracePeriodEnd: null,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    scheduledPlanId: null,
    scheduledInterval: null,
    appliedCouponId: coupon?.id ?? null,
    createdAt: now,
    updatedAt: now,
  };

  try {
    let checkoutUrl = '';
    let providerRef = '';

    if (providerId === 'stripe') {
      const form = new URLSearchParams();
      form.set('mode', 'payment');
      form.set('success_url', `${origin}/billing?provider=stripe&session_id={CHECKOUT_SESSION_ID}&tx=${txId}`);
      form.set('cancel_url', `${origin}/billing?canceled=1`);
      form.set('customer_email', user.email);
      form.set('client_reference_id', txId);
      form.set('line_items[0][price_data][currency]', plan.currency.toLowerCase());
      form.set('line_items[0][price_data][unit_amount]', String(pricing.totalCents));
      form.set('line_items[0][price_data][product_data][name]', `AigoBuild ${plan.name} (${interval})`);
      form.set('line_items[0][quantity]', '1');
      form.set('metadata[tx_id]', txId);
      form.set('metadata[sub_id]', subId);
      form.set('metadata[user_id]', user.uid);
      form.set('metadata[plan_id]', plan.id);

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Idempotency-Key': idempotencyKey,
        },
        body: form.toString(),
      });
      const stripeBody = (await stripeRes.json()) as { id?: string; url?: string; error?: { message?: string } };
      if (!stripeRes.ok || !stripeBody.url || !stripeBody.id) {
        res.status(502).json({ error: stripeBody.error?.message || 'Unable to initialize Stripe checkout session.' });
        return;
      }
      checkoutUrl = stripeBody.url;
      providerRef = stripeBody.id;
    } else {
      const psRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: user.email,
          amount: pricing.totalCents,
          currency: plan.currency.toUpperCase(),
          reference: txId,
          callback_url: `${origin}/billing?provider=paystack&reference=${encodeURIComponent(txId)}&tx=${txId}`,
          metadata: {
            tx_id: txId,
            sub_id: subId,
            user_id: user.uid,
            plan_id: plan.id,
            interval,
          },
        }),
      });
      const psBody = (await psRes.json()) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string; reference?: string };
      };
      if (!psRes.ok || !psBody.status || !psBody.data?.authorization_url) {
        res.status(502).json({ error: psBody.message || 'Unable to initialize Paystack transaction.' });
        return;
      }
      checkoutUrl = psBody.data.authorization_url;
      providerRef = psBody.data.reference || txId;
    }

    mutateStore((s) => {
      const b = getBilling(s);
      const cust = ensureCustomer(b, user, parsed.data.countryCode);
      pendingSub.customerId = cust.id;
      b.subscriptions.unshift(pendingSub);
      b.transactions.unshift({
        id: txId,
        customerId: cust.id,
        userId: user.uid,
        subscriptionId: subId,
        planId: plan.id,
        creditPackageId: null,
        provider: providerId,
        providerReference: providerRef,
        idempotencyKey,
        kind: 'subscription',
        status: 'pending',
        amountCents: pricing.totalCents!,
        discountCents: pricing.discountCents,
        taxCents: pricing.taxCents,
        refundedCents: 0,
        currency: plan.currency.toUpperCase(),
        verifiedServerSide: false,
        failureReason: null,
        createdAt: now,
        updatedAt: now,
      });
    });

    res.json({
      status: 'checkout_ready',
      provider: providerId,
      transactionId: txId,
      reference: providerRef,
      checkoutUrl,
      amountCents: pricing.totalCents,
      currency: plan.currency.toUpperCase(),
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Payment provider initialization failed.',
    });
  }
});

billingRouter.post('/billing/credits/purchase', requireAuth, async (req: Request, res: Response) => {
  const schema = z.object({
    creditPackageId: z.string().trim().min(1).max(80),
    provider: z.enum(['stripe', 'paystack']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credit package request.' });
    return;
  }

  const user = req.authUser!;
  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdminClient();
    const { data: catalogPackage, error: packageError } = await admin!
      .from('credit_packages')
      .select('id,active')
      .eq('id', parsed.data.creditPackageId)
      .maybeSingle();
    if (packageError) {
      res.status(503).json({ error: 'Unable to verify the credit package.' });
      return;
    }
    if (catalogPackage && !catalogPackage.active) {
      res.status(409).json({ error: 'This credit package is not available for purchase yet.' });
      return;
    }
  }
  const billing = getBilling(readStore());
  const pkg = billing.creditPackages.find((p) => p.id === parsed.data.creditPackageId && p.active);
  if (!pkg) {
    res.status(404).json({ error: 'Credit package not found or inactive.' });
    return;
  }

  const providerId: PaymentProviderId = parsed.data.provider ?? 'stripe';
  const providerCfg = getProviderRecord(billing, providerId);
  if (!providerCfg.enabled) {
    res.status(503).json({
      error: `${providerId === 'stripe' ? 'Stripe' : 'Paystack'} is not enabled yet in Owner Billing settings.`,
    });
    return;
  }

  const secretKey = providerId === 'stripe' ? getStripeSecretKey() : getPaystackSecretKey();
  if (!secretKey) {
    res.status(503).json({
      error: `${providerId === 'stripe' ? 'STRIPE_SECRET_KEY' : 'PAYSTACK_SECRET_KEY'} is not configured on the server.`,
    });
    return;
  }

  const origin = resolveAppOrigin(req);
  const taxCents = billing.settings.taxEnabled
    ? Math.round((pkg.priceCents * billing.settings.taxRatePercent) / 100)
    : 0;
  const totalCents = pkg.priceCents + taxCents;
  const txId = makeId('tx');
  const idempotencyKey = `crd_${user.uid}_${pkg.id}_${crypto.randomBytes(6).toString('hex')}`;
  const now = Date.now();

  try {
    let checkoutUrl = '';
    let providerRef = '';
    if (providerId === 'stripe') {
      const form = new URLSearchParams();
      form.set('mode', 'payment');
      form.set('success_url', `${origin}/billing?provider=stripe&session_id={CHECKOUT_SESSION_ID}&tx=${txId}`);
      form.set('cancel_url', `${origin}/billing?canceled=1`);
      form.set('customer_email', user.email);
      form.set('client_reference_id', txId);
      form.set('line_items[0][price_data][currency]', pkg.currency.toLowerCase());
      form.set('line_items[0][price_data][unit_amount]', String(totalCents));
      form.set('line_items[0][price_data][product_data][name]', `${pkg.name} (+${pkg.credits} AI Credits)`);
      form.set('line_items[0][quantity]', '1');
      form.set('metadata[tx_id]', txId);
      form.set('metadata[user_id]', user.uid);
      form.set('metadata[credit_package_id]', pkg.id);

      const sr = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Idempotency-Key': idempotencyKey,
        },
        body: form.toString(),
      });
      const sb = (await sr.json()) as { id?: string; url?: string; error?: { message?: string } };
      if (!sr.ok || !sb.url || !sb.id) {
        res.status(502).json({ error: sb.error?.message || 'Unable to start Stripe credit checkout.' });
        return;
      }
      checkoutUrl = sb.url;
      providerRef = sb.id;
    } else {
      const pr = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          amount: totalCents,
          currency: pkg.currency.toUpperCase(),
          reference: txId,
          callback_url: `${origin}/billing?provider=paystack&reference=${encodeURIComponent(txId)}&tx=${txId}`,
          metadata: { tx_id: txId, user_id: user.uid, credit_package_id: pkg.id },
        }),
      });
      const pb = (await pr.json()) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string; reference?: string };
      };
      if (!pr.ok || !pb.status || !pb.data?.authorization_url) {
        res.status(502).json({ error: pb.message || 'Unable to initialize Paystack credit checkout.' });
        return;
      }
      checkoutUrl = pb.data.authorization_url;
      providerRef = pb.data.reference || txId;
    }

    mutateStore((s) => {
      const b = getBilling(s);
      const cust = ensureCustomer(b, user);
      b.transactions.unshift({
        id: txId,
        customerId: cust.id,
        userId: user.uid,
        subscriptionId: null,
        planId: null,
        creditPackageId: pkg.id,
        provider: providerId,
        providerReference: providerRef,
        idempotencyKey,
        kind: 'credits',
        status: 'pending',
        amountCents: totalCents,
        discountCents: 0,
        taxCents,
        refundedCents: 0,
        currency: pkg.currency.toUpperCase(),
        verifiedServerSide: false,
        failureReason: null,
        createdAt: now,
        updatedAt: now,
      });
    });

    res.json({ status: 'checkout_ready', provider: providerId, transactionId: txId, checkoutUrl });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Credit checkout failed.' });
  }
});

billingRouter.post('/billing/verify-payment', requireAuth, async (req: Request, res: Response) => {
  const schema = z.object({
    provider: z.enum(['stripe', 'paystack']),
    reference: z.string().trim().min(1).max(200),
    transactionId: z.string().trim().max(120).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment verification payload.' });
    return;
  }

  const user = req.authUser!;
  const billing = getBilling(readStore());
  const tx = billing.transactions.find(
    (t) =>
      t.userId === user.uid &&
      (t.id === parsed.data.transactionId || t.providerReference === parsed.data.reference)
  );
  if (!tx) {
    res.status(404).json({ error: 'Transaction record not found for this account.' });
    return;
  }
  if (tx.status === 'succeeded') {
    res.json({ verified: true, alreadyProcessed: true, transaction: tx });
    return;
  }

  const secretKey = parsed.data.provider === 'stripe' ? getStripeSecretKey() : getPaystackSecretKey();
  if (!secretKey) {
    res.status(503).json({
      error: 'Payment verification secret is not configured on the server.',
    });
    return;
  }

  try {
    if (parsed.data.provider === 'stripe') {
      const sr = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(parsed.data.reference)}`,
        { headers: { Authorization: `Bearer ${secretKey}` } }
      );
      const sb = (await sr.json()) as { payment_status?: string; amount_total?: number; subscription?: string };
      if (!sr.ok || sb.payment_status !== 'paid') {
        res.status(402).json({ verified: false, error: 'Stripe has not confirmed payment for this session yet.' });
        return;
      }
      if (typeof sb.amount_total === 'number' && sb.amount_total < tx.amountCents) {
        res.status(400).json({ verified: false, error: 'Verified payment amount does not match expected total.' });
        return;
      }
      const finalized = mutateStore((s) => {
        const b = getBilling(s);
        const rec = b.transactions.find((t) => t.id === tx.id);
        if (!rec) return null;
        return finalizeVerifiedTransaction(b, rec, { providerSubscriptionId: sb.subscription ?? null });
      });
      res.json({ verified: true, ...finalized });
    } else {
      const pr = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(parsed.data.reference)}`,
        { headers: { Authorization: `Bearer ${secretKey}` } }
      );
      const pb = (await pr.json()) as {
        status?: boolean;
        data?: {
          status?: string;
          amount?: number;
          authorization?: { brand?: string; last4?: string; exp_month?: string; exp_year?: string; authorization_code?: string };
        };
      };
      if (!pr.ok || !pb.status || pb.data?.status !== 'success') {
        res.status(402).json({ verified: false, error: 'Paystack has not confirmed payment for this reference yet.' });
        return;
      }
      if (typeof pb.data.amount === 'number' && pb.data.amount < tx.amountCents) {
        res.status(400).json({ verified: false, error: 'Verified payment amount does not match expected total.' });
        return;
      }
      const authz = pb.data.authorization;
      const finalized = mutateStore((s) => {
        const b = getBilling(s);
        const rec = b.transactions.find((t) => t.id === tx.id);
        if (!rec) return null;
        return finalizeVerifiedTransaction(b, rec, {
          paymentMethod:
            authz?.last4 && authz?.authorization_code
              ? {
                  id: authz.authorization_code,
                  brand: authz.brand || 'Card',
                  last4: authz.last4,
                  expMonth: authz.exp_month ? Number(authz.exp_month) : null,
                  expYear: authz.exp_year ? Number(authz.exp_year) : null,
                }
              : undefined,
        });
      });
      res.json({ verified: true, ...finalized });
    }
  } catch (err) {
    res.status(502).json({ verified: false, error: err instanceof Error ? err.message : 'Verification failed.' });
  }
});

billingRouter.post('/billing/subscription/change', requireAuth, (req: Request, res: Response) => {
  const schema = z.object({
    targetPlanId: z.string().trim().min(1).max(80),
    interval: z.enum(['monthly', 'annual', 'custom', 'free']).optional().default('monthly'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid plan change request.' });
    return;
  }

  const user = req.authUser!;
  const state = readStore();
  const billing = getBilling(state);
  const currentSub = getLatestSubscription(billing, user.uid);
  const currentPlan = currentSub ? billing.plans.find((p) => p.id === currentSub.planId) ?? null : null;
  const targetPlan = billing.plans.find((p) => p.id === parsed.data.targetPlanId && p.published && !p.archived);
  if (!targetPlan) {
    res.status(404).json({ error: 'Target plan not found.' });
    return;
  }

  const transition = computeSubscriptionTransition({
    currentPlan,
    targetPlan,
    targetInterval: parsed.data.interval,
    currentSub,
  });

  if (transition.requiresPayment) {
    res.json({
      action: 'checkout_required',
      transition,
      targetPlanId: targetPlan.id,
      interval: parsed.data.interval,
    });
    return;
  }

  if (transition.kind === 'custom') {
    res.json({ action: 'inquiry_required', transition });
    return;
  }

  const updated = mutateStore((s) => {
    const b = getBilling(s);
    const sub = getLatestSubscription(b, user.uid);
    if (!sub) return null;
    if (transition.timing === 'period_end') {
      sub.scheduledPlanId = targetPlan.id;
      sub.scheduledInterval = parsed.data.interval;
      sub.updatedAt = Date.now();
      pushNotification(b, {
        userId: user.uid,
        eventType: 'plan_changed',
        title: `Downgrade scheduled to ${targetPlan.name}`,
        message: `Your current plan stays active until ${new Date(sub.currentPeriodEnd).toLocaleDateString()}.`,
        toggleKey: 'planChanged',
      });
    } else {
      sub.planId = targetPlan.id;
      sub.planName = targetPlan.name;
      sub.billingInterval = parsed.data.interval;
      sub.scheduledPlanId = null;
      sub.scheduledInterval = null;
      sub.updatedAt = Date.now();
      ensureUsageBalanceForPlan(b, user.uid, targetPlan, true);
      pushNotification(b, {
        userId: user.uid,
        eventType: 'plan_changed',
        title: `Plan switched to ${targetPlan.name}`,
        message: `Your updated plan limits are now active.`,
        toggleKey: 'planChanged',
      });
    }
    return sub;
  });

  res.json({ action: 'updated', transition, subscription: updated });
});

billingRouter.post('/billing/subscription/cancel', requireAuth, (req: Request, res: Response) => {
  const user = req.authUser!;
  const result = mutateStore((s) => {
    const b = getBilling(s);
    const sub = getLatestSubscription(b, user.uid);
    if (!sub || (sub.status !== 'active' && sub.status !== 'trialing' && sub.status !== 'grace_period')) {
      return null;
    }
    const now = Date.now();
    if (b.settings.cancellationPolicy === 'immediate') {
      sub.status = 'canceled';
      sub.canceledAt = now;
      sub.cancelAtPeriodEnd = false;
    } else {
      sub.cancelAtPeriodEnd = true;
      sub.canceledAt = now;
    }
    sub.updatedAt = now;
    pushNotification(b, {
      userId: user.uid,
      eventType: 'subscription_canceled',
      title: sub.cancelAtPeriodEnd ? 'Cancellation scheduled' : 'Subscription canceled',
      message: sub.cancelAtPeriodEnd
        ? `Access continues until ${new Date(sub.currentPeriodEnd).toLocaleDateString()}. You can reactivate anytime before then.`
        : 'Your subscription has been canceled.',
      toggleKey: 'subscriptionCanceled',
    });
    return sub;
  });
  if (!result) {
    res.status(404).json({ error: 'No active subscription found to cancel.' });
    return;
  }
  res.json({ subscription: result });
});

billingRouter.post('/billing/subscription/reactivate', requireAuth, (req: Request, res: Response) => {
  const user = req.authUser!;
  const result = mutateStore((s) => {
    const b = getBilling(s);
    const sub = getLatestSubscription(b, user.uid);
    if (!sub || (!sub.cancelAtPeriodEnd && sub.status !== 'canceled')) return null;
    sub.cancelAtPeriodEnd = false;
    sub.canceledAt = null;
    if (sub.status === 'canceled' && sub.currentPeriodEnd > Date.now()) {
      sub.status = 'active';
    }
    sub.updatedAt = Date.now();
    pushNotification(b, {
      userId: user.uid,
      eventType: 'subscription_activated',
      title: 'Subscription reactivated',
      message: `Your ${sub.planName} subscription is active again.`,
      toggleKey: 'subscriptionActivated',
    });
    return sub;
  });
  if (!result) {
    res.status(400).json({ error: 'No eligible subscription found to reactivate.' });
    return;
  }
  res.json({ subscription: result });
});

billingRouter.post('/billing/notifications/:id/read', requireAuth, (req: Request, res: Response) => {
  const user = req.authUser!;
  const ok = mutateStore((s) => {
    const n = getBilling(s).notifications.find((x) => x.id === req.params.id && x.userId === user.uid);
    if (!n) return false;
    n.read = true;
    return true;
  });
  if (!ok) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ ok: true });
});

billingRouter.post('/billing/support-request', requireAuth, (req: Request, res: Response) => {
  const schema = z.object({
    subject: z.string().trim().min(3).max(120),
    message: z.string().trim().min(10).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please include a subject and brief description (min 10 chars).' });
    return;
  }
  const user = req.authUser!;
  mutateStore((s) => {
    pushNotification(getBilling(s), {
      userId: user.uid,
      eventType: 'support_request',
      title: `Billing support: ${parsed.data.subject}`,
      message: `Received from ${user.email}. We will respond via email.`,
    });
    recordOwnerAuditLog({
      actorUid: user.uid,
      actorEmail: user.email,
      action: 'billing_support_request',
      resourceType: 'billing',
      resourceId: user.uid,
      details: `${parsed.data.subject}: ${parsed.data.message.slice(0, 240)}`,
      outcome: 'success',
    });
  });
  res.json({ ok: true, message: 'Your billing support request has been submitted.' });
});

billingRouter.get('/billing/invoices/:id', requireAuth, (req: Request, res: Response) => {
  const user = req.authUser!;
  const inv = getBilling(readStore()).invoices.find((i) => i.id === req.params.id && i.userId === user.uid);
  if (!inv) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  res.json({ invoice: inv });
});

// ============================================================================
// 3. WEBHOOKS (Raw-body HMAC verification + idempotent event dedupe)
// ============================================================================
billingRouter.post('/webhooks/stripe', (req: RawBodyRequest, res: Response) => {
  const secret = getStripeWebhookSecret();
  if (!secret) {
    res.status(503).json({ error: 'STRIPE_WEBHOOK_SECRET is not configured on the server.' });
    return;
  }
  const rawBody = req.rawBody ?? '';
  const sig = req.headers['stripe-signature'] as string | undefined;
  if (!verifyStripeWebhookSignature({ rawBody, signatureHeader: sig, secret })) {
    res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
    return;
  }

  let event: { id?: string; type?: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    res.status(400).json({ error: 'Malformed webhook JSON payload.' });
    return;
  }
  if (!event.id || !event.type) {
    res.status(400).json({ error: 'Missing webhook event id or type.' });
    return;
  }

  const outcome = mutateStore((s) => {
    const b = getBilling(s);
    const provider = getProviderRecord(b, 'stripe');
    provider.webhookVerified = true;
    provider.lastWebhookAt = Date.now();

    if (b.billingEvents.some((e) => e.provider === 'stripe' && e.externalEventId === event.id)) {
      return { duplicate: true };
    }

    const obj = (event.data?.object ?? {}) as Record<string, unknown>;
    const meta = (obj.metadata ?? {}) as Record<string, string | undefined>;
    let userId: string | null = meta.user_id ?? null;

    if (event.type === 'checkout.session.completed') {
      const txId = meta.tx_id || (typeof obj.client_reference_id === 'string' ? obj.client_reference_id : '');
      const tx = b.transactions.find((t) => t.id === txId || t.providerReference === String(obj.id ?? ''));
      if (tx) {
        userId = tx.userId;
        finalizeVerifiedTransaction(b, tx, {
          providerSubscriptionId: typeof obj.subscription === 'string' ? obj.subscription : null,
        });
      }
    } else if (event.type === 'invoice.payment_failed') {
      const subId = typeof obj.subscription === 'string' ? obj.subscription : '';
      const sub = b.subscriptions.find((x) => x.providerSubscriptionId === subId);
      if (sub) {
        userId = sub.userId;
        sub.status = 'past_due';
        sub.gracePeriodEnd = Date.now() + b.settings.gracePeriodDays * DAY_MS;
        sub.updatedAt = Date.now();
        pushNotification(b, {
          userId: sub.userId,
          eventType: 'payment_failed',
          title: 'Payment failed',
          message: `We could not process your renewal for ${sub.planName}. Please update your payment method.`,
          toggleKey: 'paymentFailed',
        });
      }
    } else if (event.type === 'customer.subscription.deleted') {
      const subId = typeof obj.id === 'string' ? obj.id : '';
      const sub = b.subscriptions.find((x) => x.providerSubscriptionId === subId);
      if (sub) {
        userId = sub.userId;
        sub.status = 'expired';
        sub.updatedAt = Date.now();
      }
    }

    b.billingEvents.unshift({
      id: makeId('evt'),
      provider: 'stripe',
      externalEventId: event.id!,
      eventType: event.type!,
      userId,
      processed: true,
      errorMessage: null,
      createdAt: Date.now(),
    });
    if (b.billingEvents.length > 2000) b.billingEvents.length = 2000;
    return { duplicate: false };
  });

  res.json({ received: true, duplicate: outcome.duplicate });
});

billingRouter.post('/webhooks/paystack', (req: RawBodyRequest, res: Response) => {
  const secret = getPaystackWebhookSecret();
  if (!secret) {
    res.status(503).json({ error: 'PAYSTACK_WEBHOOK_SECRET is not configured on the server.' });
    return;
  }
  const rawBody = req.rawBody ?? '';
  const sig = req.headers['x-paystack-signature'] as string | undefined;
  if (!verifyPaystackWebhookSignature({ rawBody, signatureHeader: sig, secret })) {
    res.status(400).json({ error: 'Invalid Paystack webhook signature.' });
    return;
  }

  let payload: { event?: string; data?: Record<string, unknown> };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    res.status(400).json({ error: 'Malformed Paystack webhook JSON.' });
    return;
  }

  const ref = typeof payload.data?.reference === 'string' ? payload.data.reference : '';
  const eventId = `${payload.event || 'unknown'}:${ref || crypto.createHash('sha256').update(rawBody).digest('hex').slice(0, 16)}`;

  const outcome = mutateStore((s) => {
    const b = getBilling(s);
    const provider = getProviderRecord(b, 'paystack');
    provider.webhookVerified = true;
    provider.lastWebhookAt = Date.now();

    if (b.billingEvents.some((e) => e.provider === 'paystack' && e.externalEventId === eventId)) {
      return { duplicate: true };
    }

    let userId: string | null = null;
    if (payload.event === 'charge.success' && ref) {
      const tx = b.transactions.find((t) => t.providerReference === ref || t.id === ref);
      if (tx) {
        userId = tx.userId;
        const authz = (payload.data?.authorization ?? {}) as Record<string, string | undefined>;
        finalizeVerifiedTransaction(b, tx, {
          paymentMethod:
            authz.last4 && authz.authorization_code
              ? {
                  id: authz.authorization_code,
                  brand: authz.brand || 'Card',
                  last4: authz.last4,
                  expMonth: authz.exp_month ? Number(authz.exp_month) : null,
                  expYear: authz.exp_year ? Number(authz.exp_year) : null,
                }
              : undefined,
        });
      }
    } else if (payload.event === 'charge.failed' && ref) {
      const tx = b.transactions.find((t) => t.providerReference === ref || t.id === ref);
      if (tx) {
        userId = tx.userId;
        tx.status = 'failed';
        tx.failureReason = String(payload.data?.gateway_response ?? 'Payment declined');
        tx.updatedAt = Date.now();
        pushNotification(b, {
          userId: tx.userId,
          eventType: 'payment_failed',
          title: 'Paystack payment failed',
          message: tx.failureReason,
          toggleKey: 'paymentFailed',
        });
      }
    }

    b.billingEvents.unshift({
      id: makeId('evt'),
      provider: 'paystack',
      externalEventId: eventId,
      eventType: payload.event || 'unknown',
      userId,
      processed: true,
      errorMessage: null,
      createdAt: Date.now(),
    });
    if (b.billingEvents.length > 2000) b.billingEvents.length = 2000;
    return { duplicate: false };
  });

  res.json({ received: true, duplicate: outcome.duplicate });
});

// ============================================================================
// 4. OWNER-ONLY BILLING & PRICING CONTROL ROUTES (requireOwner)
// ============================================================================
billingRouter.get('/owner/billing/overview', requireOwner, (req: Request, res: Response) => {
  const rawRange = String(req.query.range ?? '30d');
  const range: '7d' | '30d' | '90d' | 'all' =
    rawRange === '7d' || rawRange === '90d' || rawRange === 'all' ? rawRange : '30d';
  const billing = getBilling(readStore());
  const analytics = computeRevenueAnalytics({
    transactions: billing.transactions,
    subscriptions: billing.subscriptions,
    plans: billing.plans,
    range,
  });

  res.json({
    range,
    source: isSupabaseConfigured() ? 'supabase' : 'server-store',
    metrics: {
      totalRevenueCents: analytics.totalRevenueCents,
      grossRevenueCents: analytics.grossRevenueCents,
      refundTotalsCents: analytics.refundTotalsCents,
      mrrCents: analytics.mrrCents,
      arrCents: analytics.arrCents,
      activeSubscriptions: analytics.activeSubscriptions,
      newSubscribers: analytics.newSubscribers,
      canceledSubscriptions: analytics.canceledSubscriptions,
      failedPayments: analytics.failedPayments,
    },
    revenueByPlan: analytics.revenueByPlan,
    providerBreakdown: analytics.providerBreakdown,
    growthSeries: analytics.growthSeries,
    recentTransactions: billing.transactions.slice(0, 30),
    currency: billing.settings.defaultCurrency,
    supabaseConfigured: isSupabaseConfigured(),
    providers: billing.providerSettings.map((p) => toPublicProviderInfo(p, true, req)),
  });
});

billingRouter.get('/owner/billing/export', requireOwner, (req: Request, res: Response) => {
  const billing = getBilling(readStore());
  const csv = buildTransactionsCsv(billing.transactions);
  recordOwnerAuditLog({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    action: 'billing_transactions_exported',
    resourceType: 'billing',
    resourceId: 'transactions',
    details: `Exported ${billing.transactions.length} billing transactions to CSV.`,
    outcome: 'success',
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="aigobuild-billing-transactions.csv"');
  res.send(csv);
});

billingRouter.get('/owner/billing/plans', requireOwner, async (_req: Request, res: Response) => {
  try {
    if (isSupabaseConfigured()) {
      const catalog = await loadSupabaseBillingCatalog(true);
      res.json({ plans: catalog?.plans ?? [] });
      return;
    }
    const billing = getBilling(readStore());
    res.json({ plans: [...billing.plans].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt) });
  } catch (error) {
    res.status(503).json({ error: error instanceof Error ? error.message : 'Unable to load plans.' });
  }
});

billingRouter.post('/owner/billing/plans/seed-structure', requireOwner, async (req: Request, res: Response) => {
  if (isSupabaseConfigured()) {
    try {
      const catalog = await loadSupabaseBillingCatalog(true);
      res.json({ plans: catalog?.plans ?? [] });
    } catch (error) {
      res.status(503).json({ error: error instanceof Error ? error.message : 'Unable to load plan structure.' });
    }
    return;
  }
  const actor = req.authUser!;
  const plans = mutateStore((s) => {
    const b = getBilling(s);
    const existingSlugs = new Set(b.plans.map((p) => p.slug));
    const templates = buildInitialPlanStructure(actor.email, Date.now(), makeId);
    const created: BillingPlanRecord[] = [];
    for (const tpl of templates) {
      if (!existingSlugs.has(tpl.slug)) {
        b.plans.push(tpl);
        created.push(tpl);
      }
    }
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_seed_plan_structure',
      resourceType: 'billing',
      resourceId: 'plans',
      details: `Created ${created.length} editable draft plans (no fixed paid prices).`,
      outcome: 'success',
    });
    return [...b.plans].sort((a, b2) => a.sortOrder - b2.sortOrder);
  });
  res.json({ plans });
});

billingRouter.post('/owner/billing/plans', requireOwner, async (req: Request, res: Response) => {
  const parsed = PlanCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plan payload.' });
    return;
  }
  const actor = req.authUser!;
  const now = Date.now();
  const data = parsed.data;
  const plan: BillingPlanRecord = {
    id: isSupabaseConfigured() ? crypto.randomUUID() : makeId('plan'),
    slug: data.slug ? slugifyPlan(data.slug) : slugifyPlan(data.name),
    name: data.name,
    description: data.description,
    sortOrder: data.sortOrder,
    isFree: data.isFree,
    isCustomPricing: data.isCustomPricing,
    isPopular: data.isPopular,
    published: data.published,
    archived: data.archived,
    currency: data.currency.toUpperCase(),
    priceMonthlyCents: data.isFree ? 0 : data.priceMonthlyCents,
    priceAnnualCents: data.isFree ? 0 : data.priceAnnualCents,
    customIntervalLabel: data.customIntervalLabel,
    customIntervalDays: data.customIntervalDays,
    customIntervalPriceCents: data.customIntervalPriceCents,
    promoPriceMonthlyCents: data.promoPriceMonthlyCents,
    promoPriceAnnualCents: data.promoPriceAnnualCents,
    promoLabel: data.promoLabel,
    promoEndsAt: data.promoEndsAt,
    trialDays: data.trialDays,
    allowUpgrade: data.allowUpgrade,
    allowDowngrade: data.allowDowngrade,
    allowedModels: data.allowedModels,
    ctaLabel: data.ctaLabel,
    badgeLabel: data.badgeLabel,
    checkoutEnabled: data.checkoutEnabled ?? false,
    features: data.features.map((f, i): BillingPlanFeature => ({
      id: f.id || makeId('feat'),
      label: f.label,
      detail: f.detail,
      included: f.included,
      sortOrder: f.sortOrder ?? i,
    })),
    entitlements: { ...defaultEntitlements(), ...(data.entitlements ?? {}) },
    gracePeriodDays: data.gracePeriodDays,
    downgradeTiming: data.downgradeTiming,
    upgradeTiming: data.upgradeTiming,
    createdBy: actor.email,
    createdAt: now,
    updatedAt: now,
  };

  if (isSupabaseConfigured()) {
    try {
      await persistSupabasePlan(plan);
    } catch (error) {
      res.status(503).json({ error: error instanceof Error ? error.message : 'Unable to save plan to Supabase.' });
      return;
    }
  } else {
    mutateStore((s) => {
      const b = getBilling(s);
      if (plan.isPopular) b.plans.forEach((p) => { p.isPopular = false; });
      b.plans.push(plan);
    });
  }
  recordOwnerAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'billing_plan_created',
    resourceType: 'billing',
    resourceId: plan.id,
    details: `Created plan "${plan.name}" (published=${plan.published}, checkoutEnabled=${plan.checkoutEnabled}).`,
    outcome: 'success',
  });
  res.status(201).json({ plan });
});

billingRouter.patch('/owner/billing/plans/:id', requireOwner, async (req: Request, res: Response) => {
  const parsed = PlanCreateSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plan update payload.' });
    return;
  }
  const actor = req.authUser!;
  if (isSupabaseConfigured()) {
    try {
      const catalog = await loadSupabaseBillingCatalog(true);
      const existing = catalog?.plans.find((p) => p.id === req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Plan not found.' });
        return;
      }
      const d = parsed.data;
      const updated: BillingPlanRecord = {
        ...existing,
        ...(d.slug !== undefined ? { slug: slugifyPlan(d.slug) } : {}),
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.description !== undefined ? { description: d.description } : {}),
        ...(d.sortOrder !== undefined ? { sortOrder: d.sortOrder } : {}),
        ...(d.isFree !== undefined ? { isFree: d.isFree } : {}),
        ...(d.isCustomPricing !== undefined ? { isCustomPricing: d.isCustomPricing } : {}),
        ...(d.isPopular !== undefined ? { isPopular: d.isPopular } : {}),
        ...(d.published !== undefined ? { published: d.published } : {}),
        ...(d.archived !== undefined ? { archived: d.archived } : {}),
        ...(d.currency !== undefined ? { currency: d.currency.toUpperCase() } : {}),
        ...(d.priceMonthlyCents !== undefined ? { priceMonthlyCents: d.isFree ? 0 : d.priceMonthlyCents } : {}),
        ...(d.priceAnnualCents !== undefined ? { priceAnnualCents: d.isFree ? 0 : d.priceAnnualCents } : {}),
        ...(d.customIntervalLabel !== undefined ? { customIntervalLabel: d.customIntervalLabel } : {}),
        ...(d.customIntervalDays !== undefined ? { customIntervalDays: d.customIntervalDays } : {}),
        ...(d.customIntervalPriceCents !== undefined ? { customIntervalPriceCents: d.customIntervalPriceCents } : {}),
        ...(d.promoPriceMonthlyCents !== undefined ? { promoPriceMonthlyCents: d.promoPriceMonthlyCents } : {}),
        ...(d.promoPriceAnnualCents !== undefined ? { promoPriceAnnualCents: d.promoPriceAnnualCents } : {}),
        ...(d.promoLabel !== undefined ? { promoLabel: d.promoLabel } : {}),
        ...(d.promoEndsAt !== undefined ? { promoEndsAt: d.promoEndsAt } : {}),
        trialDays: 0,
        ...(d.allowUpgrade !== undefined ? { allowUpgrade: d.allowUpgrade } : {}),
        ...(d.allowDowngrade !== undefined ? { allowDowngrade: d.allowDowngrade } : {}),
        ...(d.allowedModels !== undefined ? { allowedModels: d.allowedModels } : {}),
        ...(d.ctaLabel !== undefined ? { ctaLabel: d.ctaLabel } : {}),
        ...(d.badgeLabel !== undefined ? { badgeLabel: d.badgeLabel } : {}),
        ...(d.checkoutEnabled !== undefined ? { checkoutEnabled: d.checkoutEnabled } : {}),
        ...(d.gracePeriodDays !== undefined ? { gracePeriodDays: d.gracePeriodDays } : {}),
        ...(d.downgradeTiming !== undefined ? { downgradeTiming: d.downgradeTiming } : {}),
        ...(d.upgradeTiming !== undefined ? { upgradeTiming: d.upgradeTiming } : {}),
        ...(d.features !== undefined ? { features: d.features.map((feature, i) => ({
          id: feature.id || makeId('feat'),
          label: feature.label,
          detail: feature.detail,
          included: feature.included,
          sortOrder: feature.sortOrder ?? i,
        })) } : {}),
        ...(d.entitlements !== undefined ? { entitlements: { ...existing.entitlements, ...d.entitlements, rolloverMonths: 0 } } : {}),
        updatedAt: Date.now(),
      };
      await persistSupabasePlan(updated);
      recordOwnerAuditLog({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'billing_plan_updated',
        resourceType: 'billing',
        resourceId: updated.id,
        details: `Updated Supabase plan "${updated.name}" (published=${updated.published}, checkoutEnabled=${updated.checkoutEnabled}).`,
        outcome: 'success',
      });
      res.json({ plan: updated });
    } catch (error) {
      res.status(503).json({ error: error instanceof Error ? error.message : 'Unable to update plan in Supabase.' });
    }
    return;
  }
  const updated = mutateStore((s) => {
    const b = getBilling(s);
    const plan = b.plans.find((p) => p.id === req.params.id);
    if (!plan) return null;
    const d = parsed.data;
    if (d.isPopular === true) {
      b.plans.forEach((p) => {
        if (p.id !== plan.id) p.isPopular = false;
      });
    }
    Object.assign(plan, {
      ...(d.slug !== undefined ? { slug: slugifyPlan(d.slug) } : {}),
      ...(d.name !== undefined ? { name: d.name } : {}),
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.sortOrder !== undefined ? { sortOrder: d.sortOrder } : {}),
      ...(d.isFree !== undefined ? { isFree: d.isFree } : {}),
      ...(d.isCustomPricing !== undefined ? { isCustomPricing: d.isCustomPricing } : {}),
      ...(d.isPopular !== undefined ? { isPopular: d.isPopular } : {}),
      ...(d.published !== undefined ? { published: d.published } : {}),
      ...(d.archived !== undefined ? { archived: d.archived } : {}),
      ...(d.currency !== undefined ? { currency: d.currency.toUpperCase() } : {}),
      ...(d.priceMonthlyCents !== undefined ? { priceMonthlyCents: d.priceMonthlyCents } : {}),
      ...(d.priceAnnualCents !== undefined ? { priceAnnualCents: d.priceAnnualCents } : {}),
      ...(d.customIntervalLabel !== undefined ? { customIntervalLabel: d.customIntervalLabel } : {}),
      ...(d.customIntervalDays !== undefined ? { customIntervalDays: d.customIntervalDays } : {}),
      ...(d.customIntervalPriceCents !== undefined ? { customIntervalPriceCents: d.customIntervalPriceCents } : {}),
      ...(d.promoPriceMonthlyCents !== undefined ? { promoPriceMonthlyCents: d.promoPriceMonthlyCents } : {}),
      ...(d.promoPriceAnnualCents !== undefined ? { promoPriceAnnualCents: d.promoPriceAnnualCents } : {}),
      ...(d.promoLabel !== undefined ? { promoLabel: d.promoLabel } : {}),
      ...(d.promoEndsAt !== undefined ? { promoEndsAt: d.promoEndsAt } : {}),
      ...(d.trialDays !== undefined ? { trialDays: d.trialDays } : {}),
      ...(d.allowUpgrade !== undefined ? { allowUpgrade: d.allowUpgrade } : {}),
      ...(d.allowDowngrade !== undefined ? { allowDowngrade: d.allowDowngrade } : {}),
      ...(d.allowedModels !== undefined ? { allowedModels: d.allowedModels } : {}),
      ...(d.ctaLabel !== undefined ? { ctaLabel: d.ctaLabel } : {}),
      ...(d.badgeLabel !== undefined ? { badgeLabel: d.badgeLabel } : {}),
      ...(d.gracePeriodDays !== undefined ? { gracePeriodDays: d.gracePeriodDays } : {}),
      ...(d.downgradeTiming !== undefined ? { downgradeTiming: d.downgradeTiming } : {}),
      ...(d.upgradeTiming !== undefined ? { upgradeTiming: d.upgradeTiming } : {}),
      ...(d.features !== undefined
        ? {
            features: d.features.map((f, i) => ({
              id: f.id || makeId('feat'),
              label: f.label,
              detail: f.detail,
              included: f.included,
              sortOrder: f.sortOrder ?? i,
            })),
          }
        : {}),
      ...(d.entitlements !== undefined ? { entitlements: { ...plan.entitlements, ...d.entitlements } } : {}),
      updatedAt: Date.now(),
    });
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_plan_updated',
      resourceType: 'billing',
      resourceId: plan.id,
      details: `Updated plan "${plan.name}" (published=${plan.published}, archived=${plan.archived}).`,
      outcome: 'success',
    });
    return plan;
  });
  if (!updated) {
    res.status(404).json({ error: 'Plan not found.' });
    return;
  }
  res.json({ plan: updated });
});

billingRouter.delete('/owner/billing/plans/:id', requireOwner, async (req: Request, res: Response) => {
  const actor = req.authUser!;
  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdminClient();
    const { data: existing, error: readError } = await admin!
      .from('billing_plans')
      .select('id,name')
      .eq('id', req.params.id)
      .maybeSingle();
    if (readError) {
      res.status(503).json({ error: readError.message });
      return;
    }
    if (!existing) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }
    const { error: archiveError } = await admin!
      .from('billing_plans')
      .update({ archived: true, published: false, updated_at: new Date().toISOString() })
      .eq('id', req.params.id);
    if (archiveError) {
      res.status(503).json({ error: archiveError.message });
      return;
    }
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_plan_archived',
      resourceType: 'billing',
      resourceId: String(existing.id),
      details: `Archived Supabase plan "${existing.name}".`,
      outcome: 'success',
    });
    res.json({ status: 'archived', name: String(existing.name) });
    return;
  }
  const result = mutateStore((s) => {
    const b = getBilling(s);
    const idx = b.plans.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return { status: 'missing' as const };
    const activeSubs = b.subscriptions.some(
      (sub) => sub.planId === req.params.id && (sub.status === 'active' || sub.status === 'trialing')
    );
    if (activeSubs) {
      b.plans[idx].archived = true;
      b.plans[idx].published = false;
      b.plans[idx].updatedAt = Date.now();
      return { status: 'archived' as const, name: b.plans[idx].name };
    }
    const [removed] = b.plans.splice(idx, 1);
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_plan_deleted',
      resourceType: 'billing',
      resourceId: removed.id,
      details: `Deleted plan "${removed.name}".`,
      outcome: 'success',
    });
    return { status: 'deleted' as const, name: removed.name };
  });
  if (result.status === 'missing') {
    res.status(404).json({ error: 'Plan not found.' });
    return;
  }
  res.json(result);
});

// Coupons CRUD
billingRouter.get('/owner/billing/coupons', requireOwner, (_req: Request, res: Response) => {
  res.json({ coupons: getBilling(readStore()).coupons });
});

billingRouter.post('/owner/billing/coupons', requireOwner, (req: Request, res: Response) => {
  const parsed = CouponSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid coupon payload.' });
    return;
  }
  const actor = req.authUser!;
  const code = parsed.data.code.toUpperCase();
  if (parsed.data.discountType === 'percentage' && parsed.data.discountValue > 100) {
    res.status(400).json({ error: 'Percentage discounts cannot exceed 100%.' });
    return;
  }
  const now = Date.now();
  const created = mutateStore((s) => {
    const b = getBilling(s);
    if (b.coupons.some((c) => c.code.toUpperCase() === code)) return null;
    const coupon: BillingCouponRecord = {
      id: makeId('cpn'),
      code,
      description: parsed.data.description,
      discountType: parsed.data.discountType,
      discountValue: parsed.data.discountValue,
      currency: parsed.data.currency.toUpperCase(),
      duration: parsed.data.duration,
      durationMonths: parsed.data.durationMonths,
      maxRedemptions: parsed.data.maxRedemptions,
      redemptionsCount: 0,
      applicablePlanIds: parsed.data.applicablePlanIds,
      active: parsed.data.active,
      expiresAt: parsed.data.expiresAt,
      createdBy: actor.email,
      createdAt: now,
      updatedAt: now,
    };
    b.coupons.unshift(coupon);
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_coupon_created',
      resourceType: 'billing',
      resourceId: coupon.id,
      details: `Created coupon ${coupon.code}.`,
      outcome: 'success',
    });
    return coupon;
  });
  if (!created) {
    res.status(409).json({ error: `A coupon with code ${code} already exists.` });
    return;
  }
  res.status(201).json({ coupon: created });
});

billingRouter.patch('/owner/billing/coupons/:id', requireOwner, (req: Request, res: Response) => {
  const parsed = CouponSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid coupon update.' });
    return;
  }
  const actor = req.authUser!;
  const updated = mutateStore((s) => {
    const coupon = getBilling(s).coupons.find((c) => c.id === req.params.id);
    if (!coupon) return null;
    const d = parsed.data;
    Object.assign(coupon, {
      ...(d.code !== undefined ? { code: d.code.toUpperCase() } : {}),
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.discountType !== undefined ? { discountType: d.discountType } : {}),
      ...(d.discountValue !== undefined ? { discountValue: d.discountValue } : {}),
      ...(d.currency !== undefined ? { currency: d.currency.toUpperCase() } : {}),
      ...(d.duration !== undefined ? { duration: d.duration } : {}),
      ...(d.durationMonths !== undefined ? { durationMonths: d.durationMonths } : {}),
      ...(d.maxRedemptions !== undefined ? { maxRedemptions: d.maxRedemptions } : {}),
      ...(d.applicablePlanIds !== undefined ? { applicablePlanIds: d.applicablePlanIds } : {}),
      ...(d.active !== undefined ? { active: d.active } : {}),
      ...(d.expiresAt !== undefined ? { expiresAt: d.expiresAt } : {}),
      updatedAt: Date.now(),
    });
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_coupon_updated',
      resourceType: 'billing',
      resourceId: coupon.id,
      details: `Updated coupon ${coupon.code} (active=${coupon.active}).`,
      outcome: 'success',
    });
    return coupon;
  });
  if (!updated) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  res.json({ coupon: updated });
});

billingRouter.delete('/owner/billing/coupons/:id', requireOwner, (req: Request, res: Response) => {
  const actor = req.authUser!;
  const deleted = mutateStore((s) => {
    const b = getBilling(s);
    const idx = b.coupons.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return null;
    const [removed] = b.coupons.splice(idx, 1);
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_coupon_deleted',
      resourceType: 'billing',
      resourceId: removed.id,
      details: `Deleted coupon ${removed.code}.`,
      outcome: 'success',
    });
    return removed;
  });
  if (!deleted) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  res.json({ ok: true });
});

// Credit packages CRUD
billingRouter.get('/owner/billing/credit-packages', requireOwner, (_req: Request, res: Response) => {
  res.json({ creditPackages: getBilling(readStore()).creditPackages });
});

billingRouter.post('/owner/billing/credit-packages', requireOwner, (req: Request, res: Response) => {
  const parsed = CreditPackageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credit package payload.' });
    return;
  }
  const actor = req.authUser!;
  const now = Date.now();
  const pkg: CreditPackageRecord = {
    id: makeId('cpkg'),
    name: parsed.data.name,
    description: parsed.data.description,
    credits: parsed.data.credits,
    priceCents: parsed.data.priceCents,
    currency: parsed.data.currency.toUpperCase(),
    expirationDays: parsed.data.expirationDays,
    active: parsed.data.active,
    sortOrder: parsed.data.sortOrder,
    createdAt: now,
    updatedAt: now,
  };
  mutateStore((s) => {
    getBilling(s).creditPackages.push(pkg);
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_credit_package_created',
      resourceType: 'billing',
      resourceId: pkg.id,
      details: `Created credit package "${pkg.name}" (${pkg.credits} credits).`,
      outcome: 'success',
    });
  });
  res.status(201).json({ creditPackage: pkg });
});

billingRouter.patch('/owner/billing/credit-packages/:id', requireOwner, (req: Request, res: Response) => {
  const parsed = CreditPackageSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credit package update.' });
    return;
  }
  const actor = req.authUser!;
  const updated = mutateStore((s) => {
    const pkg = getBilling(s).creditPackages.find((p) => p.id === req.params.id);
    if (!pkg) return null;
    Object.assign(pkg, parsed.data, {
      ...(parsed.data.currency ? { currency: parsed.data.currency.toUpperCase() } : {}),
      updatedAt: Date.now(),
    });
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_credit_package_updated',
      resourceType: 'billing',
      resourceId: pkg.id,
      details: `Updated credit package "${pkg.name}".`,
      outcome: 'success',
    });
    return pkg;
  });
  if (!updated) {
    res.status(404).json({ error: 'Credit package not found.' });
    return;
  }
  res.json({ creditPackage: updated });
});

billingRouter.delete('/owner/billing/credit-packages/:id', requireOwner, (req: Request, res: Response) => {
  const actor = req.authUser!;
  const ok = mutateStore((s) => {
    const b = getBilling(s);
    const idx = b.creditPackages.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return false;
    const [removed] = b.creditPackages.splice(idx, 1);
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_credit_package_deleted',
      resourceType: 'billing',
      resourceId: removed.id,
      details: `Deleted credit package "${removed.name}".`,
      outcome: 'success',
    });
    return true;
  });
  if (!ok) {
    res.status(404).json({ error: 'Credit package not found.' });
    return;
  }
  res.json({ ok: true });
});

// Subscriptions & manual credits
billingRouter.get('/owner/billing/subscriptions', requireOwner, (_req: Request, res: Response) => {
  const billing = getBilling(readStore());
  const custMap = new Map(billing.customers.map((c) => [c.userId, c]));
  const subs = billing.subscriptions.map((sub) => ({
    ...sub,
    customerEmail: custMap.get(sub.userId)?.email ?? sub.userId,
    customerName: custMap.get(sub.userId)?.displayName ?? '',
  }));
  res.json({ subscriptions: subs, transactions: billing.transactions.slice(0, 100), events: billing.billingEvents.slice(0, 50) });
});

billingRouter.patch('/owner/billing/subscriptions/:id', requireOwner, (req: Request, res: Response) => {
  const schema = z.object({
    status: z.enum(['incomplete', 'trialing', 'active', 'past_due', 'grace_period', 'canceled', 'expired']).optional(),
    grantCredits: z.number().int().min(1).max(1_000_000).optional(),
    reason: z.string().trim().max(240).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid subscription override payload.' });
    return;
  }
  const actor = req.authUser!;
  const updated = mutateStore((s) => {
    const b = getBilling(s);
    const sub = b.subscriptions.find((x) => x.id === req.params.id);
    if (!sub) return null;
    if (parsed.data.status) {
      sub.status = parsed.data.status as SubscriptionStatus;
      sub.updatedAt = Date.now();
    }
    if (parsed.data.grantCredits) {
      let bal = b.usageBalances.find((u) => u.userId === sub.userId);
      if (!bal) {
        bal = {
          userId: sub.userId,
          planId: sub.planId,
          monthlyAllowance: null,
          bonusCredits: 0,
          creditsUsedPeriod: 0,
          dailyRequestsUsed: 0,
          dailyWindowDate: new Date().toISOString().slice(0, 10),
          imageGenerationsUsed: 0,
          periodStart: Date.now(),
          nextResetAt: Date.now() + 30 * DAY_MS,
          updatedAt: Date.now(),
        };
        b.usageBalances.push(bal);
      }
      bal.bonusCredits += parsed.data.grantCredits;
      bal.updatedAt = Date.now();
      b.usageTransactions.unshift({
        id: makeId('ul'),
        userId: sub.userId,
        workspaceId: null,
        projectId: null,
        feature: 'credit_grant',
        model: null,
        creditsDelta: parsed.data.grantCredits,
        balanceAfter: (bal.monthlyAllowance ?? 0) + bal.bonusCredits - bal.creditsUsedPeriod,
        referenceId: sub.id,
        description: parsed.data.reason || `Manual owner credit grant (+${parsed.data.grantCredits})`,
        createdAt: Date.now(),
      });
    }
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_subscription_override',
      resourceType: 'billing',
      resourceId: sub.id,
      details: `status=${sub.status}${parsed.data.grantCredits ? `, granted=${parsed.data.grantCredits} credits` : ''}.`,
      outcome: 'success',
    });
    return sub;
  });
  if (!updated) {
    res.status(404).json({ error: 'Subscription not found.' });
    return;
  }
  res.json({ subscription: updated });
});

billingRouter.post('/owner/billing/transactions/:id/refund', requireOwner, (req: Request, res: Response) => {
  const schema = z.object({
    amountCents: z.number().int().min(1).max(100_000_000).optional(),
    reason: z.string().trim().max(240).optional().default('Refund recorded by platform owner'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid refund payload.' });
    return;
  }
  const actor = req.authUser!;
  const updated = mutateStore((s) => {
    const b = getBilling(s);
    const tx = b.transactions.find((t) => t.id === req.params.id);
    if (!tx) return null;
    const refundable = Math.max(0, tx.amountCents - tx.refundedCents);
    const refundAmount = Math.min(refundable, parsed.data.amountCents ?? refundable);
    if (refundAmount <= 0) return null;
    tx.refundedCents += refundAmount;
    tx.status = tx.refundedCents >= tx.amountCents ? 'refunded' : 'partially_refunded';
    tx.updatedAt = Date.now();
    const inv = b.invoices.find((i) => i.transactionId === tx.id);
    if (inv && tx.status === 'refunded') inv.status = 'refunded';
    pushNotification(b, {
      userId: tx.userId,
      eventType: 'refund_recorded',
      title: 'Refund processed',
      message: parsed.data.reason,
    });
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_refund_recorded',
      resourceType: 'billing',
      resourceId: tx.id,
      details: `Recorded refund of ${refundAmount} (${tx.currency}): ${parsed.data.reason}`,
      outcome: 'success',
    });
    return tx;
  });
  if (!updated) {
    res.status(404).json({ error: 'Transaction not found or already fully refunded.' });
    return;
  }
  res.json({ transaction: updated });
});

// Payment provider settings (public metadata ONLY — zero secrets stored here)
billingRouter.get('/owner/billing/providers', requireOwner, (req: Request, res: Response) => {
  const billing = getBilling(readStore());
  res.json({ providers: billing.providerSettings.map((p) => toPublicProviderInfo(p, true, req)) });
});

billingRouter.patch('/owner/billing/providers/:provider', requireOwner, (req: Request, res: Response) => {
  const prov = req.params.provider;
  if (prov !== 'stripe' && prov !== 'paystack') {
    res.status(400).json({ error: 'Unsupported payment provider.' });
    return;
  }
  const schema = z.object({
    enabled: z.boolean().optional(),
    mode: z.enum(['test', 'live']).optional(),
    publicKey: z.string().trim().max(200).optional(),
    currency: z.string().trim().min(3).max(3).optional(),
    supportedCountries: z.array(z.string().trim().min(2).max(4)).max(100).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid provider settings payload.' });
    return;
  }
  // Prevent accidentally storing secret keys in the publicKey field
  if (parsed.data.publicKey && /^(sk_|rk_|whsec_)/i.test(parsed.data.publicKey)) {
    res.status(400).json({
      error: 'Do not enter secret keys (sk_*, rk_*, whsec_*) here. Secret keys must be stored in server environment secrets only.',
    });
    return;
  }

  const actor = req.authUser!;
  const updated = mutateStore((s) => {
    const rec = getProviderRecord(getBilling(s), prov);
    if (parsed.data.enabled !== undefined) rec.enabled = parsed.data.enabled;
    if (parsed.data.mode !== undefined) rec.mode = parsed.data.mode;
    if (parsed.data.publicKey !== undefined) rec.publicKey = parsed.data.publicKey;
    if (parsed.data.currency !== undefined) rec.currency = parsed.data.currency.toUpperCase();
    if (parsed.data.supportedCountries !== undefined) {
      rec.supportedCountries = parsed.data.supportedCountries.map((c) => c.toUpperCase());
    }
    rec.updatedBy = actor.email;
    rec.updatedAt = Date.now();
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_provider_updated',
      resourceType: 'billing',
      resourceId: prov,
      details: `Updated ${prov} (enabled=${rec.enabled}, mode=${rec.mode}, currency=${rec.currency}).`,
      outcome: 'success',
    });
    return rec;
  });

  res.json({ provider: toPublicProviderInfo(updated, true, req) });
});

// Billing settings
billingRouter.get('/owner/billing/settings', requireOwner, (_req: Request, res: Response) => {
  res.json({ settings: getBilling(readStore()).settings });
});

billingRouter.patch('/owner/billing/settings', requireOwner, (req: Request, res: Response) => {
  const schema = z.object({
    defaultCurrency: z.string().trim().min(3).max(3).optional(),
    supportedCurrencies: z.array(z.string().trim().min(3).max(3)).min(1).max(20).optional(),
    taxEnabled: z.boolean().optional(),
    taxLabel: z.string().trim().min(1).max(30).optional(),
    taxRatePercent: z.number().min(0).max(50).optional(),
    billingEmail: z.string().trim().max(120).optional(),
    invoicePrefix: z.string().trim().min(1).max(12).optional(),
    paymentRetryMax: z.number().int().min(0).max(10).optional(),
    paymentRetryIntervalHours: z.number().int().min(1).max(168).optional(),
    gracePeriodDays: z.number().int().min(0).max(90).optional(),
    cancellationPolicy: z.enum(['immediate', 'period_end']).optional(),
    refundPolicy: z.string().trim().max(600).optional(),
    renewalPolicy: z.string().trim().max(600).optional(),
    creditResetPolicy: z.enum(['monthly', 'billing_cycle', 'daily']).optional(),
    notifications: z
      .object({
        paymentSucceeded: z.boolean().optional(),
        paymentFailed: z.boolean().optional(),
        subscriptionActivated: z.boolean().optional(),
        upcomingRenewal: z.boolean().optional(),
        subscriptionCanceled: z.boolean().optional(),
        creditLow: z.boolean().optional(),
        planChanged: z.boolean().optional(),
        invoiceAvailable: z.boolean().optional(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid billing settings payload.' });
    return;
  }
  const actor = req.authUser!;
  const updated = mutateStore((s) => {
    const b = getBilling(s);
    const d = parsed.data;
    if (d.defaultCurrency) b.settings.defaultCurrency = d.defaultCurrency.toUpperCase();
    if (d.supportedCurrencies) b.settings.supportedCurrencies = d.supportedCurrencies.map((c) => c.toUpperCase());
    if (d.taxEnabled !== undefined) b.settings.taxEnabled = d.taxEnabled;
    if (d.taxLabel !== undefined) b.settings.taxLabel = d.taxLabel;
    if (d.taxRatePercent !== undefined) b.settings.taxRatePercent = d.taxRatePercent;
    if (d.billingEmail !== undefined) b.settings.billingEmail = d.billingEmail;
    if (d.invoicePrefix !== undefined) b.settings.invoicePrefix = d.invoicePrefix.toUpperCase();
    if (d.paymentRetryMax !== undefined) b.settings.paymentRetryMax = d.paymentRetryMax;
    if (d.paymentRetryIntervalHours !== undefined) b.settings.paymentRetryIntervalHours = d.paymentRetryIntervalHours;
    if (d.gracePeriodDays !== undefined) b.settings.gracePeriodDays = d.gracePeriodDays;
    if (d.cancellationPolicy !== undefined) b.settings.cancellationPolicy = d.cancellationPolicy;
    if (d.refundPolicy !== undefined) b.settings.refundPolicy = d.refundPolicy;
    if (d.renewalPolicy !== undefined) b.settings.renewalPolicy = d.renewalPolicy;
    if (d.creditResetPolicy !== undefined) b.settings.creditResetPolicy = d.creditResetPolicy;
    if (d.notifications) {
      b.settings.notifications = { ...b.settings.notifications, ...d.notifications };
    }
    b.settings.updatedBy = actor.email;
    b.settings.updatedAt = Date.now();
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'billing_settings_updated',
      resourceType: 'billing',
      resourceId: 'settings',
      details: `Updated global billing settings (currency=${b.settings.defaultCurrency}, tax=${b.settings.taxEnabled ? b.settings.taxRatePercent : 0}%).`,
      outcome: 'success',
    });
    return b.settings;
  });
  res.json({ settings: updated });
});

// Owner Credit Policy Rules (full editor for all PDF specification sections)
billingRouter.get('/owner/billing/credit-rules', requireOwner, (_req: Request, res: Response) => {
  const billing = getBilling(readStore());
  res.json({ creditPolicy: getCreditPolicy(billing.settings) });
});

billingRouter.patch('/owner/billing/credit-rules', requireOwner, (req: Request, res: Response) => {
  const CreditStatusSchema = z.enum(['agreed', 'proposed', 'pending']);
  const schema = z.object({
    build: z
      .object({
        status: CreditStatusSchema.optional(),
        pricingStatus: CreditStatusSchema.optional(),
        simple: z.number().int().min(0).max(500).optional(),
        standard: z.number().int().min(0).max(500).optional(),
        complex: z.number().int().min(0).max(500).optional(),
        majorRebuild: z.number().int().min(0).max(500).optional(),
        includedRetries: z.number().int().min(0).max(5).optional(),
        chargeOnFailedAttemptAfterRetry: z.boolean().optional(),
        requireApprovalAboveBase: z.boolean().optional(),
      })
      .optional(),
    edit: z
      .object({
        status: CreditStatusSchema.optional(),
        pricingStatus: CreditStatusSchema.optional(),
        small: z.number().int().min(0).max(500).optional(),
        medium: z.number().int().min(0).max(500).optional(),
        major: z.number().int().min(0).max(500).optional(),
        requireApprovalAboveBase: z.boolean().optional(),
        chargeFailedEdit: z.boolean().optional(),
      })
      .optional(),
    chat: z
      .object({
        status: CreditStatusSchema.optional(),
        pricingStatus: CreditStatusSchema.optional(),
        simple: z.number().int().min(0).max(500).optional(),
        technical: z.number().int().min(0).max(500).optional(),
        codeExplanation: z.number().int().min(0).max(500).optional(),
        complexCode: z.number().int().min(0).max(500).optional(),
        largeAnalysis: z.number().int().min(0).max(500).optional(),
        requireApprovalForAgent: z.boolean().optional(),
      })
      .optional(),
    fixError: z
      .object({
        status: CreditStatusSchema.optional(),
        pricingStatus: CreditStatusSchema.optional(),
        small: z.number().int().min(0).max(500).optional(),
        medium: z.number().int().min(0).max(500).optional(),
        complex: z.number().int().min(0).max(500).optional(),
        includedRetries: z.number().int().min(0).max(5).optional(),
        chargeOnFailedAttemptAfterRetry: z.boolean().optional(),
        requireApprovalForMultiple: z.boolean().optional(),
      })
      .optional(),
    imageStudio: z
      .object({
        status: CreditStatusSchema.optional(),
        pricingStatus: CreditStatusSchema.optional(),
        standard: z.number().int().min(0).max(500).optional(),
        highQuality: z.number().int().min(0).max(500).optional(),
        premium: z.number().int().min(0).max(500).optional(),
        upscaleAddon: z.number().int().min(0).max(500).optional(),
        variation: z.number().int().min(0).max(500).optional(),
        backgroundRemoval: z.number().int().min(0).max(500).optional(),
        releaseOnFailure: z.boolean().optional(),
      })
      .optional(),
    videoStudio: z
      .object({
        status: CreditStatusSchema.optional(),
        pricingStatus: CreditStatusSchema.optional(),
        basic5s: z.number().int().min(0).max(1000).optional(),
        basic10s: z.number().int().min(0).max(1000).optional(),
        standard5s: z.number().int().min(0).max(1000).optional(),
        standard10s: z.number().int().min(0).max(1000).optional(),
        premium5s: z.number().int().min(0).max(1000).optional(),
        premium10s: z.number().int().min(0).max(1000).optional(),
        releaseOnFailure: z.boolean().optional(),
      })
      .optional(),
    wallet: z
      .object({
        status: CreditStatusSchema.optional(),
        paidRolloverMonths: z.number().int().min(0).max(24).optional(),
        freeRolloverAllowed: z.boolean().optional(),
        spendingOrder: z.enum(['subscription_first', 'purchased_first', 'expiring_soonest']).optional(),
        purchasedCreditExpiryDays: z.number().int().min(1).max(3650).nullable().optional(),
        separateBucketsEnabled: z.boolean().optional(),
        lowCreditWarningPercent: z.number().int().min(5).max(99).optional(),
      })
      .optional(),
    modelTiers: z
      .object({
        freeModels: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
        standardModels: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
        advancedModels: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
        noSilentPaidFallbackForFree: z.boolean().optional(),
      })
      .optional(),
    publishedBadge: z
      .object({
        status: CreditStatusSchema.optional(),
        text: z.string().trim().min(1).max(60).optional(),
        position: z.enum(['bottom-right', 'bottom-left']).optional(),
        linkUrl: z.string().trim().max(240).optional(),
        trackClickAnalytics: z.boolean().optional(),
      })
      .optional(),
    hosting: z
      .object({
        status: z.enum(['pending', 'agreed']).optional(),
        selectedModel: z.enum(['included_with_overage', 'separate_subscription', 'pay_as_you_go', 'hybrid']).optional(),
        notes: z.string().trim().max(500).optional(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credit policy payload.' });
    return;
  }
  const actor = req.authUser!;
  const updated = mutateStore((s) => {
    const b = getBilling(s);
    const cur = getCreditPolicy(b.settings);
    const d = parsed.data;
    const next = {
      ...cur,
      build: d.build ? { ...cur.build, ...d.build } : cur.build,
      edit: d.edit ? { ...cur.edit, ...d.edit } : cur.edit,
      chat: d.chat ? { ...cur.chat, ...d.chat } : cur.chat,
      fixError: d.fixError ? { ...cur.fixError, ...d.fixError } : cur.fixError,
      imageStudio: d.imageStudio ? { ...cur.imageStudio, ...d.imageStudio } : cur.imageStudio,
      videoStudio: d.videoStudio ? { ...cur.videoStudio, ...d.videoStudio } : cur.videoStudio,
      wallet: d.wallet ? { ...cur.wallet, ...d.wallet } : cur.wallet,
      modelTiers: d.modelTiers ? { ...cur.modelTiers, ...d.modelTiers } : cur.modelTiers,
      publishedBadge: d.publishedBadge ? { ...cur.publishedBadge, ...d.publishedBadge } : cur.publishedBadge,
      hosting: d.hosting ? { ...cur.hosting, ...d.hosting } : cur.hosting,
      updatedBy: actor.email,
      updatedAt: Date.now(),
    };
    b.settings.creditPolicy = next;
    b.settings.updatedBy = actor.email;
    b.settings.updatedAt = Date.now();
    recordOwnerAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'credit_policy_updated',
      resourceType: 'billing',
      resourceId: 'credit-policy',
      details: `Updated credit policy rules (build=${next.build.simple}/${next.build.standard}/${next.build.complex}/${next.build.majorRebuild}, order=${next.wallet.spendingOrder}).`,
      outcome: 'success',
    });
    return next;
  });
  res.json({ creditPolicy: updated });
});

// One-click draft seeders from the PDF working specification (always UNPUBLISHED drafts!)
billingRouter.post('/owner/billing/plans/seed-spec-drafts', requireOwner, async (req: Request, res: Response) => {
  if (isSupabaseConfigured()) {
    try {
      const catalog = await loadSupabaseBillingCatalog(true);
      res.json({ addedCount: 0, plans: catalog?.plans ?? [], message: 'The published plan catalog is already stored in Supabase.' });
    } catch (error) {
      res.status(503).json({ error: error instanceof Error ? error.message : 'Unable to load plan catalog.' });
    }
    return;
  }
  const actor = req.authUser!;
  const added = mutateStore((s) => {
    const b = getBilling(s);
    const existingSlugs = new Set(b.plans.map((p) => p.slug.toLowerCase()));
    const drafts = buildSpecDraftPlans(actor.email, Date.now(), makeId).filter(
      (p) => !existingSlugs.has(p.slug.toLowerCase())
    );
    b.plans.push(...drafts);
    if (drafts.length > 0) {
      recordOwnerAuditLog({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'spec_draft_plans_seeded',
        resourceType: 'billing',
        resourceId: 'plans',
        details: `Loaded ${drafts.length} unpublished draft plans from working specification.`,
        outcome: 'success',
      });
    }
    return drafts;
  });
  res.json({ addedCount: added.length, plans: added });
});

billingRouter.post('/owner/billing/credit-packages/seed-spec-drafts', requireOwner, (req: Request, res: Response) => {
  const actor = req.authUser!;
  const added = mutateStore((s) => {
    const b = getBilling(s);
    const existingNames = new Set(b.creditPackages.map((c) => c.name.toLowerCase()));
    const drafts = buildSpecDraftCreditPackages(Date.now(), makeId).filter(
      (c) => !existingNames.has(c.name.toLowerCase())
    );
    b.creditPackages.push(...drafts);
    if (drafts.length > 0) {
      recordOwnerAuditLog({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: 'spec_draft_packages_seeded',
        resourceType: 'billing',
        resourceId: 'credit-packages',
        details: `Loaded ${drafts.length} inactive proposed credit packs from working specification.`,
        outcome: 'success',
      });
    }
    return drafts;
  });
  res.json({ addedCount: added.length, creditPackages: added });
});
