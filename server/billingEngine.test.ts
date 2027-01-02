import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  allocateBucketDeduction,
  buildInitialPlanStructure,
  buildSpecDraftCreditPackages,
  buildSpecDraftPlans,
  buildTransactionsCsv,
  checkCreditAndModelEntitlement,
  computePlanEffectivePrice,
  computeRevenueAnalytics,
  computeSubscriptionTransition,
  defaultCreditPolicyRules,
  defaultProviderSettings,
  estimateOperationCredits,
  formatInvoiceNumber,
  getPlanEntitlementFlags,
  getFreePlanOrDefault,
  getWalletBuckets,
  injectPublishedBadgeHtml,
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
  type BillingPlanRecord,
  type BillingSubscriptionRecord,
  type BillingTransactionRecord,
  type CreditReservationRecord,
  type UsageBalanceRecord,
  type UsageLedgerRecord,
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
  assert.equal(plans[0].entitlements.monthlyAiCredits, 20);
  assert.equal(plans[0].entitlements.dailyAiLimit, null);
  assert.equal(plans[0].entitlements.creditsPerChat, 0.2);
  assert.equal(plans[0].entitlements.creditsPerBuild, 5);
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

test('defaultCreditPolicyRules preserves AGREED, PROPOSED, and PENDING spec defaults', () => {
  const policy = defaultCreditPolicyRules();
  assert.equal(policy.build.simple, 3);
  assert.equal(policy.build.standard, 5);
  assert.equal(policy.build.complex, 8);
  assert.equal(policy.build.majorRebuild, 12);
  assert.equal(policy.build.includedRetries, 1);
  assert.equal(policy.build.chargeOnFailedAttemptAfterRetry, true);

  assert.equal(policy.edit.small, 1);
  assert.equal(policy.edit.medium, 2);
  assert.equal(policy.edit.major, 4);
  assert.equal(policy.edit.chargeFailedEdit, false);

  assert.equal(policy.chat.simple, 1);
  assert.equal(policy.chat.technical, 1);
  assert.equal(policy.chat.codeExplanation, 1);
  assert.equal(policy.chat.complexCode, 2);
  assert.equal(policy.chat.largeAnalysis, 3);
  assert.equal(policy.chat.requireApprovalForAgent, true);

  assert.equal(policy.fixError.small, 1);
  assert.equal(policy.fixError.medium, 2);
  assert.equal(policy.fixError.complex, 4);
  assert.equal(policy.fixError.includedRetries, 1);

  assert.equal(policy.imageStudio.standard, 2);
  assert.equal(policy.imageStudio.highQuality, 4);
  assert.equal(policy.imageStudio.premium, 6);
  assert.equal(policy.imageStudio.upscaleAddon, 2);
  assert.equal(policy.imageStudio.releaseOnFailure, true);

  assert.equal(policy.videoStudio.basic5s, 8);
  assert.equal(policy.videoStudio.basic10s, 14);
  assert.equal(policy.videoStudio.standard5s, 12);
  assert.equal(policy.videoStudio.standard10s, 20);
  assert.equal(policy.videoStudio.premium5s, 18);
  assert.equal(policy.videoStudio.premium10s, 32);
  assert.equal(policy.videoStudio.releaseOnFailure, true);

  assert.equal(policy.wallet.spendingOrder, 'subscription_first');
  assert.equal(policy.wallet.paidRolloverMonths, 2);
  assert.equal(policy.wallet.freeRolloverAllowed, false);
  assert.equal(policy.modelTiers.noSilentPaidFallbackForFree, true);
  assert.equal(policy.publishedBadge.status, 'agreed');
  assert.equal(policy.hosting.status, 'pending');
});

test('estimateOperationCredits calculates hybrid costs and approval flags across all operations', () => {
  const policy = defaultCreditPolicyRules();

  const bStd = estimateOperationCredits({ policy, operationType: 'build', complexity: 'standard' });
  assert.equal(bStd.estimatedCredits, 5);
  assert.equal(bStd.includedRetries, 1);
  assert.equal(bStd.chargeOnFailedAiAttempt, true);

  const bMajor = estimateOperationCredits({ policy, operationType: 'build', complexity: 'major_rebuild' });
  assert.equal(bMajor.estimatedCredits, 12);

  const agent = estimateOperationCredits({ policy, operationType: 'chat', complexity: 'agent_task' });
  assert.equal(agent.requiresApproval, true);

  const multiFix = estimateOperationCredits({ policy, operationType: 'fix_error', complexity: 'multiple' });
  assert.equal(multiFix.requiresApproval, true);
  assert.equal(multiFix.chargeOnFailedAiAttempt, true);

  const img = estimateOperationCredits({
    policy,
    operationType: 'image_gen',
    quality: 'high_quality',
    quantity: 2,
    upscale: true,
    backgroundRemoval: true,
  });
  // (4 + 2 + 1) * 2 = 14
  assert.equal(img.estimatedCredits, 14);

  const vid = estimateOperationCredits({
    policy,
    operationType: 'video_gen',
    quality: 'premium',
    durationSec: 10,
  });
  assert.equal(vid.estimatedCredits, 32);
});

test('reserve, settle, idempotency, budget cap, and spending order bucket splits work atomically', () => {
  const policy = defaultCreditPolicyRules();
  const now = 1_700_000_000_000;
  const reservations: CreditReservationRecord[] = [];
  const ledger: UsageLedgerRecord[] = [];
  const balance: UsageBalanceRecord = {
    userId: 'u1',
    planId: 'pro',
    monthlyAllowance: 10,
    bonusCredits: 20,
    subscriptionCredits: 4,
    purchasedCredits: 20,
    reservedCredits: 0,
    creditsUsedPeriod: 6,
    dailyRequestsUsed: 0,
    dailyWindowDate: new Date(now).toISOString().slice(0, 10),
    imageGenerationsUsed: 0,
    periodStart: now,
    nextResetAt: now + 86_400_000,
    updatedAt: now,
  };

  // Budget guard rejects operation exceeding approvedCredits
  const denied = reserveCreditsAtomic({
    balance,
    plan: null,
    policy,
    reservations,
    userId: 'u1',
    workspaceId: null,
    projectId: null,
    idempotencyKey: 'idem_budget_1',
    operationType: 'build',
    complexity: 'complex',
    model: 'gemini-helium',
    amount: 8,
    approvedCredits: 5,
    nowMs: now,
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'approval_required');

  // Reserve 7 credits (4 sub + 3 purchased under default subscription_first)
  const r1 = reserveCreditsAtomic({
    balance,
    plan: null,
    policy,
    reservations,
    userId: 'u1',
    workspaceId: 'ws1',
    projectId: 'p1',
    idempotencyKey: 'idem_build_1',
    operationType: 'build',
    complexity: 'standard',
    model: 'gemini-helium',
    amount: 7,
    approvedCredits: 7,
    maxRetries: 1,
    nowMs: now,
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.deduplicated, undefined);
  assert.equal(balance.reservedCredits, 7);

  // Duplicate idempotencyKey returns existing reservation without double reserving
  const r1Dup = reserveCreditsAtomic({
    balance,
    plan: null,
    policy,
    reservations,
    userId: 'u1',
    workspaceId: 'ws1',
    projectId: 'p1',
    idempotencyKey: 'idem_build_1',
    operationType: 'build',
    complexity: 'standard',
    model: 'gemini-helium',
    amount: 7,
    approvedCredits: 7,
    nowMs: now,
  });
  assert.equal(r1Dup.ok, true);
  assert.equal(r1Dup.deduplicated, true);
  assert.equal(balance.reservedCredits, 7);

  // Settle caps charge at reserved/approved budget and splits subscription_first
  const settled = settleCreditReservation({
    balance,
    reservation: r1.reservation!,
    ledger,
    policy,
    actualCredits: 99,
    nowMs: now + 1000,
  });
  assert.equal(settled.chargedCredits, 7);
  assert.equal(settled.releasedCredits, 0);
  assert.equal(balance.reservedCredits, 0);
  assert.equal(balance.subscriptionCredits, 0);
  assert.equal(balance.purchasedCredits, 17);
  assert.deepEqual(r1.reservation!.bucketBreakdown, { subscription: 4, purchased: 3 });

  // Double-settlement is a no-op
  const settledAgain = settleCreditReservation({
    balance,
    reservation: r1.reservation!,
    ledger,
    policy,
    actualCredits: 7,
    nowMs: now + 2000,
  });
  assert.equal(settledAgain.alreadyFinalized, true);
  assert.equal(balance.purchasedCredits, 17);

  // Verify purchased_first allocation helper
  assert.deepEqual(
    allocateBucketDeduction({ amount: 6, subscriptionCredits: 10, purchasedCredits: 4, spendingOrder: 'purchased_first' }),
    { subscription: 2, purchased: 4, shortfall: 0 }
  );

  // Release returns reserved hold cleanly with 0 charge
  const r2 = reserveCreditsAtomic({
    balance,
    plan: null,
    policy,
    reservations,
    userId: 'u1',
    workspaceId: null,
    projectId: null,
    idempotencyKey: 'idem_rel_1',
    operationType: 'image_gen',
    complexity: 'standard',
    model: 'gemini-helium',
    amount: 4,
    nowMs: now,
  });
  assert.equal(getWalletBuckets(balance).availableCredits, 13);
  const rel = releaseCreditReservation({
    balance,
    reservation: r2.reservation!,
    ledger,
    reason: 'Provider timeout',
    nowMs: now + 500,
  });
  assert.equal(rel.releasedCredits, 4);
  assert.equal(balance.reservedCredits, 0);
  assert.equal(getWalletBuckets(balance).availableCredits, 17);
});

test('recordFailedAiAttempt releases pre-AI failure, grants 1 free retry, and charges after final AI failure', () => {
  const policy = defaultCreditPolicyRules();
  const reservations: CreditReservationRecord[] = [];
  const ledger: UsageLedgerRecord[] = [];
  const balance: UsageBalanceRecord = {
    userId: 'u1',
    planId: 'pro',
    monthlyAllowance: 40,
    bonusCredits: 0,
    subscriptionCredits: 40,
    purchasedCredits: 0,
    reservedCredits: 0,
    creditsUsedPeriod: 0,
    dailyRequestsUsed: 0,
    dailyWindowDate: '2026-12-29',
    imageGenerationsUsed: 0,
    periodStart: 1000,
    nextResetAt: 2000,
    updatedAt: 1000,
  };

  // Pre-AI platform failure releases reservation
  const preRes = reserveCreditsAtomic({
    balance,
    plan: null,
    policy,
    reservations,
    userId: 'u1',
    workspaceId: null,
    projectId: null,
    idempotencyKey: 'idem_pre_ai',
    operationType: 'build',
    complexity: 'standard',
    model: 'gemini-helium',
    amount: 5,
    maxRetries: 1,
  });
  const preFail = recordFailedAiAttempt({
    balance,
    reservation: preRes.reservation!,
    ledger,
    policy,
    aiAttempted: false,
    reason: 'API key missing',
  });
  assert.equal(preFail.action, 'released_platform_failure');
  assert.equal(preFail.chargedCredits, 0);
  assert.equal(balance.subscriptionCredits, 40);
  assert.equal(balance.reservedCredits, 0);

  // Actual AI failure: attempt 1 -> retry_allowed; attempt 2 -> charged_after_retries
  const aiRes = reserveCreditsAtomic({
    balance,
    plan: null,
    policy,
    reservations,
    userId: 'u1',
    workspaceId: null,
    projectId: null,
    idempotencyKey: 'idem_ai_fail',
    operationType: 'build',
    complexity: 'standard',
    model: 'gemini-helium',
    amount: 5,
    maxRetries: 1,
  });
  const attempt1 = recordFailedAiAttempt({
    balance,
    reservation: aiRes.reservation!,
    ledger,
    policy,
    aiAttempted: true,
    reason: 'Syntax error in generated bundle',
  });
  assert.equal(attempt1.action, 'retry_allowed');
  assert.equal(attempt1.retriesRemaining, 1);
  assert.equal(balance.subscriptionCredits, 40);

  const attempt2 = recordFailedAiAttempt({
    balance,
    reservation: aiRes.reservation!,
    ledger,
    policy,
    aiAttempted: true,
    reason: 'Retry also failed',
  });
  assert.equal(attempt2.action, 'charged_after_retries');
  assert.equal(attempt2.chargedCredits, 5);
  assert.equal(balance.subscriptionCredits, 35);
  assert.equal(aiRes.reservation!.status, 'failed_attempt_charged');
});

test('model tiering, entitlements, badge injection, and draft seeders match PDF specification', () => {
  const policy = defaultCreditPolicyRules();
  const drafts = buildSpecDraftPlans('owner@aigobuild.dev', 1000);
  assert.equal(drafts.every((p) => p.published === false), true);
  assert.equal(drafts.length, 5);

  const freePlan = drafts.find((p) => p.slug === 'free')!;
  const starterPlan = drafts.find((p) => p.slug === 'starter-80')!;
  const proPlan = drafts.find((p) => p.slug === 'pro-160')!;
  const businessPlan = drafts.find((p) => p.slug === 'business-400')!;

  // Free: Free models only, no silent paid fallback, badge required, no GitHub Sync
  assert.equal(isModelAllowedForPlan({ plan: freePlan, requestedModel: 'gemini-helium', policy }).allowed, true);
  assert.equal(isModelAllowedForPlan({ plan: freePlan, requestedModel: 'claude-3-5-sonnet-latest', policy }).allowed, false);
  assert.deepEqual(getPlanEntitlementFlags(freePlan), {
    badgeRequired: true,
    githubSyncAllowed: false,
    modelTier: 'free',
    rolloverMonths: 0,
  });

  // Starter: badge required, no GitHub Sync
  assert.equal(getPlanEntitlementFlags(starterPlan).badgeRequired, true);
  assert.equal(getPlanEntitlementFlags(starterPlan).githubSyncAllowed, false);

  // Pro & Business: removable badge, GitHub Sync included, Advanced models
  assert.equal(getPlanEntitlementFlags(proPlan).badgeRequired, false);
  assert.equal(getPlanEntitlementFlags(proPlan).githubSyncAllowed, true);
  assert.equal(getPlanEntitlementFlags(businessPlan).githubSyncAllowed, true);

  // Draft credit packages are all inactive proposals: 40/$10, 80/$18, 160/$32
  const packs = buildSpecDraftCreditPackages(1000);
  assert.equal(packs.every((c) => c.active === false), true);
  assert.deepEqual(
    packs.map((p) => [p.credits, p.priceCents]),
    [
      [40, 1000],
      [80, 1800],
      [160, 3200],
    ]
  );

  // Server-side badge injection is idempotent and escapes HTML
  const rawHtml = '<html><body><h1>Hello</h1></body></html>';
  const injected = injectPublishedBadgeHtml(rawHtml, {
    text: 'Edit with AigoBuild',
    position: 'bottom-right',
    linkUrl: 'https://aigobuild.app',
  });
  assert.ok(injected.includes('data-aigobuild-badge="true"'));
  assert.ok(injected.includes('Edit with AigoBuild'));
  assert.ok(injected.includes('right:14px;'));
  assert.equal(
    injectPublishedBadgeHtml(injected, {
      text: 'Edit with AigoBuild',
      position: 'bottom-right',
      linkUrl: 'https://aigobuild.app',
    }),
    injected
  );
  const escaped = injectPublishedBadgeHtml('<html><body></body></html>', {
    text: '<script>alert(1)</script>',
    position: 'bottom-left',
    linkUrl: 'javascript:alert(1)',
  });
  assert.ok(!escaped.includes('<script>'));
  assert.ok(escaped.includes('https://aigobuild.app'));
  assert.ok(escaped.includes('left:14px;'));
});



test('default Free entitlement is finite and charges 0.2 credits per chat and five per build', () => {
  const freePlan = getFreePlanOrDefault([], 'system', Date.UTC(2027, 0, 2));
  assert.equal(freePlan.isFree, true);
  assert.equal(freePlan.entitlements.monthlyAiCredits, 20);
  assert.equal(freePlan.entitlements.creditsPerChat, 0.2);
  assert.equal(freePlan.entitlements.creditsPerBuild, 5);

  const legacyFree = {
    ...freePlan,
    entitlements: {
      ...freePlan.entitlements,
      monthlyAiCredits: 25,
      dailyAiLimit: 10,
      creditsPerBuild: 2,
    },
  };
  const normalizedLegacyFree = getFreePlanOrDefault([legacyFree], 'system', Date.UTC(2027, 0, 2));
  assert.equal(normalizedLegacyFree.entitlements.monthlyAiCredits, 20);
  assert.equal(normalizedLegacyFree.entitlements.dailyAiLimit, null);
  assert.equal(normalizedLegacyFree.entitlements.creditsPerBuild, 5);

  const now = Date.UTC(2027, 0, 2, 12);
  const balance: UsageBalanceRecord = {
    userId: 'free-user',
    planId: freePlan.id,
    monthlyAllowance: 20,
    bonusCredits: 0,
    creditsUsedPeriod: 19,
    dailyRequestsUsed: 0,
    dailyWindowDate: new Date(now).toISOString().slice(0, 10),
    imageGenerationsUsed: 0,
    periodStart: Date.UTC(2027, 0, 1),
    nextResetAt: Date.UTC(2027, 1, 1),
    updatedAt: now,
  };
  const chat = checkCreditAndModelEntitlement({
    plan: { ...freePlan, allowedModels: [] },
    balance,
    requestedModel: 'auto',
    feature: 'ai_chat',
    nowMs: now,
  });
  assert.equal(chat.allowed, true);
  assert.equal(chat.creditsRequired, 0.2);
  assert.equal(chat.creditsRemaining, 1);

  const exhausted = checkCreditAndModelEntitlement({
    plan: { ...freePlan, allowedModels: [] },
    balance: { ...balance, creditsUsedPeriod: 20 },
    requestedModel: 'auto',
    feature: 'ai_chat',
    nowMs: now,
  });
  assert.equal(exhausted.allowed, false);
  assert.equal(exhausted.code, 'credits_exhausted');

  const reservation = reserveCreditsAtomic({
    balance: { ...balance, creditsUsedPeriod: 15, reservedCredits: 0 },
    plan: { ...freePlan, allowedModels: [] },
    policy: defaultCreditPolicyRules(),
    reservations: [],
    userId: 'free-user',
    workspaceId: null,
    projectId: null,
    idempotencyKey: 'free-build-jan-2027',
    operationType: 'build',
    complexity: 'standard',
    model: 'auto',
    amount: 5,
    nowMs: now,
  });
  assert.equal(reservation.ok, true);
  assert.equal(reservation.reservation?.reservedCredits, 5);

  const blockedReservation = reserveCreditsAtomic({
    balance: { ...balance, creditsUsedPeriod: 20, reservedCredits: 0 },
    plan: { ...freePlan, allowedModels: [] },
    policy: defaultCreditPolicyRules(),
    reservations: [],
    userId: 'free-user',
    workspaceId: null,
    projectId: null,
    idempotencyKey: 'free-build-exhausted-jan-2027',
    operationType: 'build',
    complexity: 'standard',
    model: 'auto',
    amount: 5,
    nowMs: now,
  });
  assert.equal(blockedReservation.ok, false);
  assert.equal(blockedReservation.code, 'credits_exhausted');
});

test('each AI chat response reserves and settles exactly 0.2 credits', () => {
  const policy = defaultCreditPolicyRules();
  const estimate = estimateOperationCredits({ policy, operationType: 'chat', complexity: 'simple' });
  assert.equal(estimate.estimatedCredits, 0.2);
  const balance: UsageBalanceRecord = {
    userId: 'fractional-chat-user',
    planId: 'free',
    monthlyAllowance: 20,
    bonusCredits: 0,
    creditsUsedPeriod: 0,
    subscriptionCredits: 20,
    purchasedCredits: 0,
    reservedCredits: 0,
    dailyRequestsUsed: 0,
    dailyWindowDate: '2027-01-02',
    imageGenerationsUsed: 0,
    periodStart: Date.UTC(2027, 0, 1),
    nextResetAt: Date.UTC(2027, 1, 1),
    updatedAt: Date.UTC(2027, 0, 2),
  };
  const reservations: CreditReservationRecord[] = [];
  const reserved = reserveCreditsAtomic({
    balance,
    plan: { ...getFreePlanOrDefault([]), allowedModels: [] },
    policy,
    reservations,
    userId: 'fractional-chat-user',
    workspaceId: null,
    projectId: null,
    idempotencyKey: 'fractional-chat-2027-01-02-1',
    operationType: 'chat',
    complexity: 'simple',
    model: 'auto',
    amount: estimate.estimatedCredits,
  });
  assert.equal(reserved.ok, true);
  assert.equal(reserved.reservation?.reservedCredits, 0.2);
  const ledger: UsageLedgerRecord[] = [];
  const settled = settleCreditReservation({
    balance,
    reservation: reserved.reservation!,
    ledger,
    policy,
    makeId: (prefix) => prefix + '_fractional',
  });
  assert.equal(settled.chargedCredits, 0.2);
  assert.equal(balance.creditsUsedPeriod, 0.2);
  assert.equal(balance.subscriptionCredits, 19.8);
  assert.equal(ledger[0].creditsDelta, -0.2);
});
