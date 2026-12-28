import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  buildInitialPlanStructure,
  buildTransactionsCsv,
  checkCreditAndModelEntitlement,
  computePlanEffectivePrice,
  computeRevenueAnalytics,
  computeSubscriptionTransition,
  defaultProviderSettings,
  formatInvoiceNumber,
  isProviderAvailableForCountry,
  shouldSendCreditWarning,
  validateAndComputeCoupon,
  verifyPaystackWebhookSignature,
  verifyStripeWebhookSignature,
  type BillingCouponRecord,
  type BillingPlanRecord,
  type BillingSubscriptionRecord,
  type BillingTransactionRecord,
  type UsageBalanceRecord,
} from './billingEngine.ts';
import { isAuthorizedOwner } from './ownerAuth.ts';

function makePlan(overrides: Partial<BillingPlanRecord> = {}): BillingPlanRecord {
  const base = buildInitialPlanStructure('owner@aigobuild.dev', 1000)[2]; // Pro
  return {
    ...base,
    priceMonthlyCents: 2900,
    priceAnnualCents: 29000,
    published: true,
    entitlements: {
      ...base.entitlements,
      monthlyAiCredits: 100,
      dailyAiLimit: 20,
      creditsPerBuild: 2,
      creditsPerChat: 1,
    },
    ...overrides,
  };
}

test('buildInitialPlanStructure creates editable draft structure with zero invented paid prices', () => {
  const plans = buildInitialPlanStructure('owner@aigobuild.dev', 1000);
  assert.deepEqual(
    plans.map((p) => p.name),
    ['Free', 'Starter', 'Pro', 'Business', 'Enterprise']
  );
  assert.equal(plans.every((p) => p.published === false), true);
  assert.equal(plans[0].isFree, true);
  assert.equal(plans[1].priceMonthlyCents, null);
  assert.equal(plans[2].priceMonthlyCents, null);
  assert.equal(plans[3].priceMonthlyCents, null);
  assert.equal(plans[4].isCustomPricing, true);
});

test('validateAndComputeCoupon enforces active state, expiry, limit, plan scope, currency, and clamping', () => {
  const now = 1_700_000_000_000;
  const pctCoupon: BillingCouponRecord = {
    id: 'c1',
    code: 'SAVE25',
    description: '',
    discountType: 'percentage',
    discountValue: 25,
    currency: 'USD',
    duration: 'once',
    durationMonths: null,
    maxRedemptions: 5,
    redemptionsCount: 2,
    applicablePlanIds: ['plan_pro'],
    active: true,
    expiresAt: now + 60_000,
    createdBy: 'owner',
    createdAt: now,
    updatedAt: now,
  };

  const ok = validateAndComputeCoupon({
    coupon: pctCoupon,
    amountCents: 2000,
    planId: 'plan_pro',
    currency: 'USD',
    nowMs: now,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.discountCents, 500);
  assert.equal(ok.finalAmountCents, 1500);

  assert.equal(
    validateAndComputeCoupon({ coupon: pctCoupon, amountCents: 2000, planId: 'plan_other', nowMs: now }).valid,
    false
  );
  assert.equal(
    validateAndComputeCoupon({ coupon: { ...pctCoupon, active: false }, amountCents: 2000, nowMs: now }).valid,
    false
  );
  assert.equal(
    validateAndComputeCoupon({ coupon: { ...pctCoupon, expiresAt: now - 1 }, amountCents: 2000, nowMs: now }).valid,
    false
  );
  assert.equal(
    validateAndComputeCoupon({ coupon: { ...pctCoupon, redemptionsCount: 5 }, amountCents: 2000, nowMs: now }).valid,
    false
  );

  const fixedBig: BillingCouponRecord = {
    ...pctCoupon,
    discountType: 'fixed',
    discountValue: 9999,
    applicablePlanIds: [],
  };
  const clamped = validateAndComputeCoupon({ coupon: fixedBig, amountCents: 2000, currency: 'USD', nowMs: now });
  assert.equal(clamped.valid, true);
  assert.equal(clamped.finalAmountCents, 0);

  assert.equal(
    validateAndComputeCoupon({ coupon: fixedBig, amountCents: 2000, currency: 'NGN', nowMs: now }).valid,
    false
  );
});

test('computePlanEffectivePrice handles promo windows, tax, free plans, and custom pricing', () => {
  const now = 1_700_000_000_000;
  const plan = makePlan({
    promoPriceMonthlyCents: 1900,
    promoEndsAt: now + 10_000,
  });
  const promo = computePlanEffectivePrice({ plan, interval: 'monthly', taxRatePercent: 10, nowMs: now });
  assert.equal(promo.promoApplied, true);
  assert.equal(promo.baseAmountCents, 1900);
  assert.equal(promo.taxCents, 190);
  assert.equal(promo.totalCents, 2090);

  const expiredPromo = computePlanEffectivePrice({ plan, interval: 'monthly', nowMs: now + 20_000 });
  assert.equal(expiredPromo.promoApplied, false);
  assert.equal(expiredPromo.totalCents, 2900);

  const custom = computePlanEffectivePrice({ plan: makePlan({ isCustomPricing: true }), interval: 'monthly' });
  assert.equal(custom.totalCents, null);
});

test('computeSubscriptionTransition upgrades immediately and schedules downgrades at period end', () => {
  const now = 1_700_000_000_000;
  const starter = makePlan({ id: 'starter', priceMonthlyCents: 1500, sortOrder: 1 });
  const pro = makePlan({ id: 'pro', priceMonthlyCents: 3900, sortOrder: 2 });
  const currentSub: BillingSubscriptionRecord = {
    id: 'sub1',
    customerId: 'cust1',
    userId: 'u1',
    planId: 'starter',
    planName: 'Starter',
    provider: 'stripe',
    providerSubscriptionId: 's_1',
    status: 'active',
    billingInterval: 'monthly',
    currency: 'USD',
    unitAmountCents: 1500,
    discountAmountCents: 0,
    currentPeriodStart: now - 1000,
    currentPeriodEnd: now + 86_400_000,
    trialEnd: null,
    gracePeriodEnd: null,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    scheduledPlanId: null,
    scheduledInterval: null,
    appliedCouponId: null,
    createdAt: now,
    updatedAt: now,
  };

  const up = computeSubscriptionTransition({
    currentPlan: starter,
    targetPlan: pro,
    targetInterval: 'monthly',
    currentSub,
    nowMs: now,
  });
  assert.equal(up.kind, 'upgrade');
  assert.equal(up.timing, 'immediate');
  assert.equal(up.requiresPayment, true);

  const down = computeSubscriptionTransition({
    currentPlan: pro,
    targetPlan: starter,
    targetInterval: 'monthly',
    currentSub: { ...currentSub, planId: 'pro' },
    nowMs: now,
  });
  assert.equal(down.kind, 'downgrade');
  assert.equal(down.timing, 'period_end');
  assert.equal(down.effectiveAt, currentSub.currentPeriodEnd);
  assert.equal(down.requiresPayment, false);
});

test('Stripe HMAC-SHA256 and Paystack HMAC-SHA512 webhook verification reject tampering & stale replays', () => {
  const rawBody = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed' });
  const nowSec = 1_700_000_000;
  const stripeSecret = 'whsec_test_secret_123';
  const sigHex = crypto
    .createHmac('sha256', stripeSecret)
    .update(`${nowSec}.${rawBody}`, 'utf8')
    .digest('hex');

  assert.equal(
    verifyStripeWebhookSignature({
      rawBody,
      signatureHeader: `t=${nowSec},v1=${sigHex}`,
      secret: stripeSecret,
      nowSec,
    }),
    true
  );
  assert.equal(
    verifyStripeWebhookSignature({
      rawBody: rawBody + ' ',
      signatureHeader: `t=${nowSec},v1=${sigHex}`,
      secret: stripeSecret,
      nowSec,
    }),
    false
  );
  assert.equal(
    verifyStripeWebhookSignature({
      rawBody,
      signatureHeader: `t=${nowSec},v1=${sigHex}`,
      secret: stripeSecret,
      nowSec: nowSec + 999,
      toleranceSec: 300,
    }),
    false
  );

  const paystackSecret = 'sk_test_paystack_abc';
  const psSig = crypto.createHmac('sha512', paystackSecret).update(rawBody, 'utf8').digest('hex');
  assert.equal(
    verifyPaystackWebhookSignature({ rawBody, signatureHeader: psSig, secret: paystackSecret }),
    true
  );
  assert.equal(
    verifyPaystackWebhookSignature({ rawBody: '{}', signatureHeader: psSig, secret: paystackSecret }),
    false
  );
});

test('checkCreditAndModelEntitlement enforces allowed models, daily limits, and credits server-side', () => {
  const now = Date.UTC(2026, 11, 28, 12, 0, 0);
  const today = new Date(now).toISOString().slice(0, 10);
  const plan = makePlan({ allowedModels: ['gemini-helium'] });
  const healthyBal: UsageBalanceRecord = {
    userId: 'u1',
    planId: plan.id,
    monthlyAllowance: 100,
    bonusCredits: 0,
    creditsUsedPeriod: 10,
    dailyRequestsUsed: 2,
    dailyWindowDate: today,
    imageGenerationsUsed: 0,
    periodStart: now,
    nextResetAt: now + 86400000,
    updatedAt: now,
  };

  assert.equal(
    checkCreditAndModelEntitlement({
      plan,
      balance: healthyBal,
      requestedModel: 'gemini-helium',
      feature: 'ai_build',
      nowMs: now,
    }).allowed,
    true
  );

  const blockedModel = checkCreditAndModelEntitlement({
    plan,
    balance: healthyBal,
    requestedModel: 'claude-3-5-sonnet-latest',
    feature: 'ai_build',
    nowMs: now,
  });
  assert.equal(blockedModel.allowed, false);
  assert.equal(blockedModel.code, 'model_not_allowed');

  const exhausted = checkCreditAndModelEntitlement({
    plan,
    balance: { ...healthyBal, creditsUsedPeriod: 99 },
    requestedModel: 'gemini-helium',
    feature: 'ai_build',
    nowMs: now,
  });
  assert.equal(exhausted.allowed, false);
  assert.equal(exhausted.code, 'credits_exhausted');

  const dailyHit = checkCreditAndModelEntitlement({
    plan,
    balance: { ...healthyBal, dailyRequestsUsed: 20 },
    requestedModel: 'gemini-helium',
    feature: 'ai_chat',
    nowMs: now,
  });
  assert.equal(dailyHit.allowed, false);
  assert.equal(dailyHit.code, 'daily_limit');

  assert.equal(shouldSendCreditWarning({ ...healthyBal, creditsUsedPeriod: 85 }), 'low_80');
  assert.equal(shouldSendCreditWarning({ ...healthyBal, creditsUsedPeriod: 100 }), 'exhausted');
});

test('computeRevenueAnalytics returns honest zeros on empty data and accurate MRR/ARR/refunds', () => {
  const now = Date.UTC(2026, 11, 28, 12, 0, 0);
  const empty = computeRevenueAnalytics({ transactions: [], subscriptions: [], plans: [], range: '30d', nowMs: now });
  assert.equal(empty.totalRevenueCents, 0);
  assert.equal(empty.mrrCents, 0);
  assert.equal(empty.arrCents, 0);
  assert.equal(empty.activeSubscriptions, 0);

  const pro = makePlan({ id: 'p_pro', name: 'Pro' });
  const subs: BillingSubscriptionRecord[] = [
    {
      id: 's1',
      customerId: 'c1',
      userId: 'u1',
      planId: 'p_pro',
      planName: 'Pro',
      provider: 'stripe',
      providerSubscriptionId: null,
      status: 'active',
      billingInterval: 'monthly',
      currency: 'USD',
      unitAmountCents: 3000,
      discountAmountCents: 500,
      currentPeriodStart: now - 1000,
      currentPeriodEnd: now + 86400000,
      trialEnd: null,
      gracePeriodEnd: null,
      cancelAtPeriodEnd: false,
      canceledAt: null,
      scheduledPlanId: null,
      scheduledInterval: null,
      appliedCouponId: null,
      createdAt: now - 2000,
      updatedAt: now - 2000,
    },
    {
      id: 's2',
      customerId: 'c2',
      userId: 'u2',
      planId: 'p_pro',
      planName: 'Pro',
      provider: 'paystack',
      providerSubscriptionId: null,
      status: 'active',
      billingInterval: 'annual',
      currency: 'USD',
      unitAmountCents: 24000,
      discountAmountCents: 0,
      currentPeriodStart: now - 1000,
      currentPeriodEnd: now + 86400000,
      trialEnd: null,
      gracePeriodEnd: null,
      cancelAtPeriodEnd: false,
      canceledAt: null,
      scheduledPlanId: null,
      scheduledInterval: null,
      appliedCouponId: null,
      createdAt: now - 2000,
      updatedAt: now - 2000,
    },
  ];
  const tx: BillingTransactionRecord[] = [
    {
      id: 't1',
      customerId: 'c1',
      userId: 'u1',
      subscriptionId: 's1',
      planId: 'p_pro',
      creditPackageId: null,
      provider: 'stripe',
      providerReference: 'ref1',
      idempotencyKey: 'idem1',
      kind: 'subscription',
      status: 'partially_refunded',
      amountCents: 2500,
      discountCents: 500,
      taxCents: 0,
      refundedCents: 500,
      currency: 'USD',
      verifiedServerSide: true,
      failureReason: null,
      createdAt: now - 1000,
      updatedAt: now - 1000,
    },
    {
      id: 't2',
      customerId: 'c2',
      userId: 'u2',
      subscriptionId: 's2',
      planId: 'p_pro',
      creditPackageId: null,
      provider: 'paystack',
      providerReference: 'ref2',
      idempotencyKey: 'idem2',
      kind: 'subscription',
      status: 'failed',
      amountCents: 24000,
      discountCents: 0,
      taxCents: 0,
      refundedCents: 0,
      currency: 'USD',
      verifiedServerSide: true,
      failureReason: 'Declined',
      createdAt: now - 1000,
      updatedAt: now - 1000,
    },
  ];

  const stats = computeRevenueAnalytics({ transactions: tx, subscriptions: subs, plans: [pro], range: '30d', nowMs: now });
  assert.equal(stats.totalRevenueCents, 2000);
  assert.equal(stats.refundTotalsCents, 500);
  assert.equal(stats.mrrCents, 2500 + 2000);
  assert.equal(stats.arrCents, 4500 * 12);
  assert.equal(stats.failedPayments, 1);
  assert.equal(stats.activeSubscriptions, 2);

  const csv = buildTransactionsCsv(tx);
  assert.ok(csv.includes('"Provider"'));
  assert.ok(csv.includes('"stripe"'));
  assert.ok(formatInvoiceNumber('aigo', 42).endsWith('-00042'));
});

test('owner authorization rejects unverified and regular users while respecting country routing', () => {
  assert.equal(isAuthorizedOwner({ email: 'customer@example.com', emailVerified: true }), false);
  assert.equal(isAuthorizedOwner({ email: 'dannyyoungofficial1@gmail.com', emailVerified: false }), false);
  assert.equal(isAuthorizedOwner({ email: 'dannyyoungofficial1@gmail.com', emailVerified: true }), true);

  const providers = defaultProviderSettings().map((p) => ({ ...p, enabled: true }));
  const stripe = providers.find((p) => p.provider === 'stripe')!;
  const paystack = providers.find((p) => p.provider === 'paystack')!;
  assert.equal(isProviderAvailableForCountry(paystack, 'NG'), true);
  assert.equal(isProviderAvailableForCountry(stripe, 'NG'), false);
  assert.equal(isProviderAvailableForCountry(stripe, 'US'), true);
});
