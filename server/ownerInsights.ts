import type {
  CustomConnector,
  KnownUserRecord,
  PlatformSettings,
  RecordedDeployment,
  SecurityEvent,
  StoredConnector,
  UsageEvent,
  UserAccountControl,
} from './store.ts';
import { isFailedDeploymentStatus } from './ownerMetrics.ts';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export interface ReadinessCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'info';
  detail: string;
  section: 'health' | 'security' | 'integrations' | 'deployments' | 'settings' | 'billing';
  weight: number;
}

export interface ReadinessReport {
  score: number;
  grade: 'strong' | 'good' | 'attention';
  checks: ReadinessCheckItem[];
}

export interface AnomalyAlert {
  id: string;
  severity: 'critical' | 'warning';
  title: string;
  detail: string;
  metric: string;
  section: 'ai-usage' | 'deployments' | 'security' | 'integrations' | 'users';
}

export type OwnerRecommendationCategory =
  | 'security'
  | 'reliability'
  | 'cost'
  | 'configuration'
  | 'growth';

export type OwnerRecommendationImpact = 'high' | 'medium' | 'low';

export interface OwnerRecommendation {
  id: string;
  priority: 'critical' | 'warning' | 'info';
  category: OwnerRecommendationCategory;
  impact: OwnerRecommendationImpact;
  dismissible: boolean;
  title: string;
  description: string;
  actionLabel: string;
  section: 'health' | 'security' | 'integrations' | 'deployments' | 'ai-usage' | 'settings' | 'billing' | 'users' | 'workspaces' | 'audit-logs';
}

export interface AiErrorSignature {
  message: string;
  count: number;
  pct: number;
}

export interface AiReliabilityMetrics {
  totalRequests: number;
  successRatePct: number | null;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
  maxLatencyMs: number | null;
  avgTokensPerReq: number | null;
  inputOutputRatio: number | null;
  topErrors: AiErrorSignature[];
}

export interface QuotaSummary {
  limitedUsers: number;
  nearLimitUsers: number;
  atLimitUsers: number;
  totalDailyRequests: number;
}

export interface UserHealthRow {
  uid: string;
  email: string;
  displayName: string;
  score: number;
  band: 'healthy' | 'watch' | 'at_risk';
  reasons: string[];
  quotaPct: number | null;
  aiRequests24h: number;
  errorRatePct: number | null;
  lastActivityAt: number;
}

export interface UserHealthSummary {
  healthy: number;
  watch: number;
  atRisk: number;
  averageScore: number | null;
}

export interface OwnerInsightsInput {
  nowMs?: number;
  usageEvents: UsageEvent[];
  deployments: RecordedDeployment[];
  connectors: StoredConnector[];
  customConnectors: CustomConnector[];
  securityEvents: SecurityEvent[];
  knownUsers: KnownUserRecord[];
  userControls: UserAccountControl[];
  platformSettings: PlatformSettings;
  persistentEncryption: boolean;
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  anthropicConfigured: boolean;
  supabaseAdminConnected: boolean;
  stripeConnected: boolean;
  firestoreRulesReady: boolean;
  supabaseMigrationReady: boolean;
  storeBytes?: number | null;
  auditLogCount?: number;
  workspaces?: Array<{
    id: string;
    name: string;
    usageCount: number;
    deploymentCount: number;
  }>;
}

export function computePlatformReadiness(input: OwnerInsightsInput): ReadinessReport {
  const now = input.nowMs ?? Date.now();
  const anyAiConfigured =
    input.geminiConfigured || input.openaiConfigured || input.anthropicConfigured;

  const recentCriticalSecurity = input.securityEvents.filter(
    (e) => e.severity === 'critical' && now - e.createdAt < 7 * DAY_MS
  ).length;

  const erroredConnectors =
    input.connectors.filter((c) => c.status === 'error' || c.status === 'expired').length +
    input.customConnectors.filter((c) => c.enabled && (c.status === 'error' || c.status === 'expired')).length;

  const recentDeployments = input.deployments.filter((d) => now - d.createdAt < 7 * DAY_MS);
  const failedRecentDeploys = recentDeployments.filter((d) => isFailedDeploymentStatus(d.status)).length;

  const checks: ReadinessCheckItem[] = [
    {
      id: 'owner-guard',
      label: 'Verified owner allowlist enforced',
      status: 'pass',
      detail: 'Server middleware verifies email allowlist and verified claims on every owner route.',
      section: 'security',
      weight: 20,
    },
    {
      id: 'firestore-rules',
      label: 'Firestore owner read rules',
      status: input.firestoreRulesReady ? 'pass' : 'warn',
      detail: input.firestoreRulesReady
        ? 'Database security rules restrict platform-wide reads to verified owners.'
        : 'Firestore rules file not detected.',
      section: 'security',
      weight: 15,
    },
    {
      id: 'persistent-encryption',
      label: 'Persistent AES-256 credential key',
      status: input.persistentEncryption ? 'pass' : 'warn',
      detail: input.persistentEncryption
        ? 'AIGOBUILD_ENCRYPTION_KEY is configured for restart-safe secret decryption.'
        : 'Using ephemeral process key. Stored connector tokens will not survive server restarts.',
      section: 'health',
      weight: 20,
    },
    {
      id: 'ai-gateway',
      label: 'AI provider key configured',
      status: anyAiConfigured ? 'pass' : 'warn',
      detail: anyAiConfigured
        ? 'At least one server-side AI provider key is configured.'
        : 'No server AI key (Gemini, OpenAI, or Claude) is currently set.',
      section: 'health',
      weight: 15,
    },
    {
      id: 'security-clean',
      label: 'Recent critical security events',
      status: recentCriticalSecurity === 0 ? 'pass' : 'warn',
      detail:
        recentCriticalSecurity === 0
          ? 'Zero critical security events recorded in the past 7 days.'
          : `${recentCriticalSecurity} critical security event(s) logged in the past 7 days.`,
      section: 'security',
      weight: 10,
    },
    {
      id: 'connector-health',
      label: 'Connector health',
      status: erroredConnectors === 0 ? 'pass' : 'warn',
      detail:
        erroredConnectors === 0
          ? 'No active connectors report error or expired status.'
          : `${erroredConnectors} connector(s) need re-authentication or attention.`,
      section: 'integrations',
      weight: 10,
    },
    {
      id: 'deployment-health',
      label: 'Recent deployment stability',
      status: failedRecentDeploys === 0 ? 'pass' : 'warn',
      detail:
        failedRecentDeploys === 0
          ? 'No failed deployments in the past 7 days.'
          : `${failedRecentDeploys} failed deployment(s) recorded in the past 7 days.`,
      section: 'deployments',
      weight: 10,
    },
    {
      id: 'billing-optional',
      label: 'Live billing provider (optional)',
      status: input.stripeConnected ? 'pass' : 'info',
      detail: input.stripeConnected
        ? 'Stripe read-only billing API is connected.'
        : 'Connect STRIPE_SECRET_KEY when you are ready for live revenue and subscription metrics.',
      section: 'billing',
      weight: 0,
    },
  ];

  const totalWeight = checks.reduce((sum, c) => sum + c.weight, 0);
  const earnedWeight = checks.reduce((sum, c) => sum + (c.status === 'pass' ? c.weight : 0), 0);
  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 100;
  const grade: ReadinessReport['grade'] = score >= 85 ? 'strong' : score >= 65 ? 'good' : 'attention';

  return { score, grade, checks };
}

export function detectAnomalies(input: OwnerInsightsInput): AnomalyAlert[] {
  const now = input.nowMs ?? Date.now();
  const alerts: AnomalyAlert[] = [];

  // 1. AI error-rate spike in last 24h
  const aiLast24 = input.usageEvents.filter(
    (e) => (e.kind === 'ai_request' || e.kind === 'build') && now - e.createdAt < DAY_MS
  );
  const aiFailures24 = aiLast24.filter((e) => e.status === 'error').length;
  if (aiLast24.length >= 3 && aiFailures24 / aiLast24.length > 0.2) {
    const pct = Math.round((aiFailures24 / aiLast24.length) * 100);
    alerts.push({
      id: 'ai-error-spike',
      severity: pct >= 50 ? 'critical' : 'warning',
      title: 'Elevated AI error rate (24h)',
      detail: `${aiFailures24} of ${aiLast24.length} AI requests failed in the last 24 hours.`,
      metric: `${pct}% error rate`,
      section: 'ai-usage',
    });
  }

  // 2. Single-user request concentration in last 24h
  if (aiLast24.length >= 5) {
    const countsByUid = new Map<string, number>();
    for (const ev of aiLast24) {
      countsByUid.set(ev.ownerUid, (countsByUid.get(ev.ownerUid) ?? 0) + 1);
    }
    const top = [...countsByUid.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] / aiLast24.length >= 0.75) {
      const pct = Math.round((top[1] / aiLast24.length) * 100);
      alerts.push({
        id: 'ai-usage-concentration',
        severity: 'warning',
        title: 'High single-account AI usage share',
        detail: `Account ${top[0]} generated ${top[1]} of ${aiLast24.length} AI requests in the last 24 hours. Consider setting a daily quota if unexpected.`,
        metric: `${pct}% of volume`,
        section: 'users',
      });
    }
  }

  // 3. Deployment failure streak
  const recentDeploys = [...input.deployments].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  const recentFailedCount = recentDeploys.filter((d) => isFailedDeploymentStatus(d.status)).length;
  if (recentFailedCount >= 2) {
    alerts.push({
      id: 'deploy-failure-streak',
      severity: recentFailedCount >= 3 ? 'critical' : 'warning',
      title: 'Repeated deployment failures',
      detail: `${recentFailedCount} of the last ${recentDeploys.length} deployments ended in a failed or cancelled state.`,
      metric: `${recentFailedCount}/${recentDeploys.length} failed`,
      section: 'deployments',
    });
  }

  // 4. Unauthorized / unverified owner access attempts in last 24h
  const denied24 = input.securityEvents.filter(
    (e) =>
      (e.type === 'owner_access_denied' || e.type === 'unverified_owner_attempt') &&
      now - e.createdAt < DAY_MS
  );
  if (denied24.length > 0) {
    const hasUnverified = denied24.some((e) => e.type === 'unverified_owner_attempt');
    alerts.push({
      id: 'owner-access-attempts',
      severity: hasUnverified || denied24.length >= 3 ? 'critical' : 'warning',
      title: hasUnverified ? 'Unverified owner login attempt blocked' : 'Denied owner access attempts (24h)',
      detail: `${denied24.length} unauthorized request(s) to /owner were blocked and recorded in the security log.`,
      metric: `${denied24.length} blocked`,
      section: 'security',
    });
  }

  // 5. Errored or expired connectors
  const erroredConnectors =
    input.connectors.filter((c) => c.status === 'error' || c.status === 'expired').length +
    input.customConnectors.filter((c) => c.enabled && (c.status === 'error' || c.status === 'expired')).length;
  if (erroredConnectors > 0) {
    alerts.push({
      id: 'errored-connectors',
      severity: 'warning',
      title: 'Connectors require re-authentication',
      detail: `${erroredConnectors} connected integration(s) are currently in an error or expired state.`,
      metric: `${erroredConnectors} affected`,
      section: 'integrations',
    });
  }

  const order = { critical: 0, warning: 1 };
  return alerts.sort((a, b) => order[a.severity] - order[b.severity]);
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

function normalizeErrorSignature(msg: string | undefined): string {
  const cleaned = (msg ?? '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Unknown error';
  return cleaned.length > 120 ? `${cleaned.slice(0, 117)}…` : cleaned;
}

export function computeAiReliabilityMetrics(
  usageEvents: UsageEvent[],
  nowMs?: number
): AiReliabilityMetrics {
  const aiEvents = usageEvents.filter(
    (e) =>
      (e.kind === 'ai_request' || e.kind === 'build') &&
      (nowMs === undefined || e.createdAt <= nowMs)
  );
  const totalRequests = aiEvents.length;
  if (totalRequests === 0) {
    return {
      totalRequests: 0,
      successRatePct: null,
      p50LatencyMs: null,
      p95LatencyMs: null,
      maxLatencyMs: null,
      avgTokensPerReq: null,
      inputOutputRatio: null,
      topErrors: [],
    };
  }

  const succeeded = aiEvents.filter((e) => e.status !== 'error').length;
  const successRatePct = Math.round((succeeded / totalRequests) * 1000) / 10;

  const durations = aiEvents
    .map((e) => Number(e.durationMs))
    .filter((d) => Number.isFinite(d) && d > 0)
    .sort((a, b) => a - b);

  const totalInput = aiEvents.reduce((sum, e) => sum + Number(e.inputTokens || 0), 0);
  const totalOutput = aiEvents.reduce((sum, e) => sum + Number(e.outputTokens || 0), 0);
  const avgTokensPerReq = Math.round((totalInput + totalOutput) / totalRequests);
  const inputOutputRatio =
    totalOutput > 0 ? Math.round((totalInput / totalOutput) * 100) / 100 : null;

  const errorEvents = aiEvents.filter((e) => e.status === 'error');
  const errorCounts = new Map<string, number>();
  for (const ev of errorEvents) {
    const sig = normalizeErrorSignature(ev.errorMessage);
    errorCounts.set(sig, (errorCounts.get(sig) ?? 0) + 1);
  }
  const topErrors: AiErrorSignature[] = [...errorCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([message, count]) => ({
      message,
      count,
      pct: Math.round((count / errorEvents.length) * 100),
    }));

  return {
    totalRequests,
    successRatePct,
    p50LatencyMs: percentile(durations, 50),
    p95LatencyMs: percentile(durations, 95),
    maxLatencyMs: durations.length > 0 ? Math.round(durations[durations.length - 1]) : null,
    avgTokensPerReq,
    inputOutputRatio,
    topErrors,
  };
}

export function computeQuotaSummary(input: OwnerInsightsInput): QuotaSummary {
  const now = input.nowMs ?? Date.now();
  const usage24h = new Map<string, number>();
  let totalDailyRequests = 0;

  for (const ev of input.usageEvents) {
    if ((ev.kind === 'ai_request' || ev.kind === 'build') && now - ev.createdAt < DAY_MS) {
      usage24h.set(ev.ownerUid, (usage24h.get(ev.ownerUid) ?? 0) + 1);
      totalDailyRequests += 1;
    }
  }

  let limitedUsers = 0;
  let nearLimitUsers = 0;
  let atLimitUsers = 0;

  for (const ctrl of input.userControls) {
    if (ctrl.status === 'deleted') continue;
    if (typeof ctrl.dailyAiLimit !== 'number' || ctrl.dailyAiLimit <= 0) continue;
    limitedUsers += 1;
    const used = usage24h.get(ctrl.uid) ?? 0;
    if (used >= ctrl.dailyAiLimit) {
      atLimitUsers += 1;
    } else if (used >= ctrl.dailyAiLimit * 0.8) {
      nearLimitUsers += 1;
    }
  }

  return {
    limitedUsers,
    nearLimitUsers,
    atLimitUsers,
    totalDailyRequests,
  };
}

export function computeUserHealthScores(input: OwnerInsightsInput): {
  rows: UserHealthRow[];
  summary: UserHealthSummary;
} {
  const now = input.nowMs ?? Date.now();
  const byUid = new Map<
    string,
    { uid: string; email: string; displayName: string; emailVerified: boolean; lastActivityAt: number }
  >();

  for (const u of input.knownUsers) {
    byUid.set(u.uid, {
      uid: u.uid,
      email: u.email,
      displayName: u.displayName || u.email.split('@')[0] || u.uid,
      emailVerified: Boolean(u.emailVerified),
      lastActivityAt: u.lastSeenAt || u.firstSeenAt || 0,
    });
  }
  for (const ctrl of input.userControls) {
    if (!byUid.has(ctrl.uid)) {
      byUid.set(ctrl.uid, {
        uid: ctrl.uid,
        email: ctrl.email,
        displayName: ctrl.email.split('@')[0] || ctrl.uid,
        emailVerified: true,
        lastActivityAt: ctrl.updatedAt || 0,
      });
    }
  }

  const ai24h = new Map<string, number>();
  const ai7d = new Map<string, { total: number; errors: number; lastAt: number }>();
  for (const ev of input.usageEvents) {
    if (ev.kind !== 'ai_request' && ev.kind !== 'build') continue;
    if (now - ev.createdAt < DAY_MS) {
      ai24h.set(ev.ownerUid, (ai24h.get(ev.ownerUid) ?? 0) + 1);
    }
    if (now - ev.createdAt < 7 * DAY_MS) {
      const entry = ai7d.get(ev.ownerUid) ?? { total: 0, errors: 0, lastAt: 0 };
      entry.total += 1;
      if (ev.status === 'error') entry.errors += 1;
      if (ev.createdAt > entry.lastAt) entry.lastAt = ev.createdAt;
      ai7d.set(ev.ownerUid, entry);
    }
    const userEntry = byUid.get(ev.ownerUid);
    if (userEntry && ev.createdAt > userEntry.lastActivityAt) {
      userEntry.lastActivityAt = ev.createdAt;
    }
  }

  const rows: UserHealthRow[] = [];
  for (const u of byUid.values()) {
    const ctrl = input.userControls.find((c) => c.uid === u.uid);
    const status = ctrl?.status ?? 'active';
    const riskFlag = ctrl?.riskFlag ?? 'normal';
    const used24 = ai24h.get(u.uid) ?? 0;
    const stats7d = ai7d.get(u.uid);
    const errorRatePct =
      stats7d && stats7d.total > 0 ? Math.round((stats7d.errors / stats7d.total) * 100) : null;
    const limit = typeof ctrl?.dailyAiLimit === 'number' && ctrl.dailyAiLimit > 0 ? ctrl.dailyAiLimit : null;
    const quotaPct = limit !== null ? Math.round((used24 / limit) * 100) : null;

    let score = 100;
    const reasons: string[] = [];

    if (status === 'deleted') {
      score = 0;
      reasons.push('Account deleted');
    } else {
      if (status === 'suspended') {
        score -= 55;
        reasons.push('Account suspended');
      }
      if (riskFlag === 'restricted') {
        score -= 35;
        reasons.push('Restricted flag');
      } else if (riskFlag === 'watch') {
        score -= 20;
        reasons.push('Watch flag');
      }
      if (!u.emailVerified) {
        score -= 10;
        reasons.push('Unverified email');
      }
      if (quotaPct !== null) {
        if (quotaPct >= 100) {
          score -= 25;
          reasons.push('Daily quota reached');
        } else if (quotaPct >= 80) {
          score -= 12;
          reasons.push('Near daily quota');
        }
      }
      if (stats7d && stats7d.total >= 3 && errorRatePct !== null) {
        if (errorRatePct >= 50) {
          score -= 25;
          reasons.push('High AI error rate');
        } else if (errorRatePct >= 20) {
          score -= 12;
          reasons.push('Elevated AI error rate');
        }
      }
      if (status === 'active' && u.lastActivityAt > 0 && now - u.lastActivityAt > 30 * DAY_MS) {
        score -= 8;
        reasons.push('Inactive >30 days');
      }
    }

    score = Math.max(0, Math.min(100, score));
    const band: UserHealthRow['band'] = score >= 80 ? 'healthy' : score >= 50 ? 'watch' : 'at_risk';

    rows.push({
      uid: u.uid,
      email: u.email,
      displayName: u.displayName,
      score,
      band,
      reasons,
      quotaPct,
      aiRequests24h: used24,
      errorRatePct,
      lastActivityAt: u.lastActivityAt,
    });
  }

  rows.sort((a, b) => a.score - b.score || b.aiRequests24h - a.aiRequests24h);

  const healthy = rows.filter((r) => r.band === 'healthy').length;
  const watch = rows.filter((r) => r.band === 'watch').length;
  const atRisk = rows.filter((r) => r.band === 'at_risk').length;
  const averageScore =
    rows.length > 0 ? Math.round(rows.reduce((sum, r) => sum + r.score, 0) / rows.length) : null;

  return {
    rows,
    summary: { healthy, watch, atRisk, averageScore },
  };
}

export function buildRecommendations(input: OwnerInsightsInput): OwnerRecommendation[] {
  const now = input.nowMs ?? Date.now();
  const recs: OwnerRecommendation[] = [];

  if (!input.persistentEncryption) {
    recs.push({
      id: 'set-encryption-key',
      priority: 'critical',
      category: 'security',
      impact: 'high',
      dismissible: false,
      title: 'Configure persistent encryption key',
      description:
        'AIGOBUILD_ENCRYPTION_KEY is missing, so connected tool credentials rely on a temporary key that resets when the server restarts.',
      actionLabel: 'Inspect health',
      section: 'health',
    });
  }

  const unverifiedAttempts = input.securityEvents.filter(
    (e) => e.type === 'unverified_owner_attempt' && now - e.createdAt < 7 * DAY_MS
  ).length;
  if (unverifiedAttempts > 0) {
    recs.push({
      id: 'review-unverified-owner',
      priority: 'critical',
      category: 'security',
      impact: 'high',
      dismissible: false,
      title: 'Review blocked unverified owner attempts',
      description: `${unverifiedAttempts} attempt(s) used an allowlisted email without a verified claim in the past 7 days.`,
      actionLabel: 'Open security',
      section: 'security',
    });
  }

  if (input.platformSettings.maintenanceMode) {
    recs.push({
      id: 'maintenance-active',
      priority: 'warning',
      category: 'configuration',
      impact: 'high',
      dismissible: true,
      title: 'Maintenance mode is currently enabled',
      description:
        'Your platform status API currently reports maintenance mode. Disable it once scheduled work finishes.',
      actionLabel: 'Manage settings',
      section: 'settings',
    });
  }

  if (input.platformSettings.features.aiBuild === false) {
    recs.push({
      id: 'ai-build-disabled',
      priority: 'warning',
      category: 'configuration',
      impact: 'high',
      dismissible: true,
      title: 'AI Build feature flag is disabled',
      description:
        'Platform-wide AI generation is currently toggled off in Settings. Re-enable it when you are ready for users to build.',
      actionLabel: 'Open settings',
      section: 'settings',
    });
  }

  const configuredAiCount = [
    input.geminiConfigured,
    input.openaiConfigured,
    input.anthropicConfigured,
  ].filter(Boolean).length;

  if (configuredAiCount === 0) {
    recs.push({
      id: 'configure-ai-provider',
      priority: 'warning',
      category: 'configuration',
      impact: 'high',
      dismissible: true,
      title: 'Add a server-side AI provider key',
      description:
        'No server AI key (Gemini, OpenAI, or Anthropic) is configured, so platform-managed AI builds are inactive.',
      actionLabel: 'Check providers',
      section: 'health',
    });
  } else if (configuredAiCount === 1) {
    recs.push({
      id: 'ai-provider-redundancy',
      priority: 'info',
      category: 'reliability',
      impact: 'medium',
      dismissible: true,
      title: 'Add a fallback AI provider for resilience',
      description:
        'Only one server-side AI provider key is active. Adding a secondary provider protects builds from single-vendor outages or rate limits.',
      actionLabel: 'Check providers',
      section: 'health',
    });
  }

  // AI error rate warning (>10% across >=3 events in 24h)
  const aiLast24 = input.usageEvents.filter(
    (e) => (e.kind === 'ai_request' || e.kind === 'build') && now - e.createdAt < DAY_MS
  );
  const aiErrors24 = aiLast24.filter((e) => e.status === 'error').length;
  if (aiLast24.length >= 3 && aiErrors24 / aiLast24.length > 0.1) {
    const pct = Math.round((aiErrors24 / aiLast24.length) * 100);
    recs.push({
      id: 'high-ai-error-rate',
      priority: 'warning',
      category: 'reliability',
      impact: 'high',
      dismissible: true,
      title: `Investigate ${pct}% AI failure rate (24h)`,
      description: `${aiErrors24} of ${aiLast24.length} AI requests failed in the past 24 hours. Review clustered error signatures to isolate root causes.`,
      actionLabel: 'Inspect AI usage',
      section: 'ai-usage',
    });
  }

  // Quota pressure monitoring
  const quota = computeQuotaSummary(input);
  if (quota.atLimitUsers > 0) {
    recs.push({
      id: 'quota-exhausted',
      priority: 'warning',
      category: 'cost',
      impact: 'high',
      dismissible: true,
      title: `${quota.atLimitUsers} account${quota.atLimitUsers === 1 ? '' : 's'} reached daily AI limit`,
      description:
        'One or more rate-limited accounts consumed 100% of their 24-hour AI allowance. Review whether to raise limits or monitor abuse.',
      actionLabel: 'Review users',
      section: 'users',
    });
  } else if (quota.nearLimitUsers > 0) {
    recs.push({
      id: 'quota-near-limit',
      priority: 'info',
      category: 'cost',
      impact: 'medium',
      dismissible: true,
      title: `${quota.nearLimitUsers} account${quota.nearLimitUsers === 1 ? '' : 's'} nearing daily AI quota`,
      description:
        'Accounts at ≥80% of their daily AI limit may hit throttling soon. Adjust limits proactively if they are active customers.',
      actionLabel: 'Review users',
      section: 'users',
    });
  }

  // Recent deployment failures
  const failedDeploys7d = input.deployments.filter(
    (d) => now - d.createdAt < 7 * DAY_MS && isFailedDeploymentStatus(d.status)
  ).length;
  if (failedDeploys7d > 0) {
    recs.push({
      id: 'deploy-failures-7d',
      priority: 'warning',
      category: 'reliability',
      impact: 'high',
      dismissible: true,
      title: `Resolve ${failedDeploys7d} failed deployment${failedDeploys7d === 1 ? '' : 's'} (7d)`,
      description:
        'Recent Vercel or GitHub deployment runs failed or were cancelled. Check build logs and provider tokens before retrying.',
      actionLabel: 'View deployments',
      section: 'deployments',
    });
  }

  const erroredConnectors =
    input.connectors.filter((c) => c.status === 'error' || c.status === 'expired').length +
    input.customConnectors.filter((c) => c.enabled && (c.status === 'error' || c.status === 'expired')).length;
  if (erroredConnectors > 0) {
    recs.push({
      id: 'fix-connectors',
      priority: 'warning',
      category: 'reliability',
      impact: 'medium',
      dismissible: true,
      title: 'Repair failing workspace connectors',
      description: `${erroredConnectors} integration(s) are failing verification or have expired credentials.`,
      actionLabel: 'View integrations',
      section: 'integrations',
    });
  }

  // Store growth advisory (>5 MB)
  if (typeof input.storeBytes === 'number' && input.storeBytes > 5 * 1024 * 1024) {
    const mb = (input.storeBytes / (1024 * 1024)).toFixed(1);
    recs.push({
      id: 'store-size-growth',
      priority: 'warning',
      category: 'reliability',
      impact: 'medium',
      dismissible: true,
      title: `Plan database migration (${mb} MB JSON store)`,
      description:
        'The local operational JSON store has grown past 5 MB. Migrating to Supabase PostgreSQL or managed storage keeps writes fast and durable.',
      actionLabel: 'Inspect health',
      section: 'health',
    });
  }

  const suspendedCount = input.userControls.filter((c) => c.status === 'suspended').length;
  if (suspendedCount > 0) {
    recs.push({
      id: 'review-suspended-users',
      priority: 'info',
      category: 'security',
      impact: 'low',
      dismissible: true,
      title: `Review ${suspendedCount} suspended account${suspendedCount === 1 ? '' : 's'}`,
      description: 'Periodically audit suspended accounts to confirm whether they should stay locked, be restored, or be revoked.',
      actionLabel: 'Open users',
      section: 'users',
    });
  }

  const deletedUids = new Set(
    input.userControls.filter((c) => c.status === 'deleted').map((c) => c.uid)
  );
  const unverifiedUsers = input.knownUsers.filter(
    (u) => !u.emailVerified && !deletedUids.has(u.uid)
  ).length;
  if (unverifiedUsers > 0) {
    recs.push({
      id: 'unverified-active-accounts',
      priority: 'info',
      category: 'security',
      impact: 'low',
      dismissible: true,
      title: `${unverifiedUsers} unverified email account${unverifiedUsers === 1 ? '' : 's'}`,
      description:
        'Unverified accounts remain limited from owner routes and should be periodically reviewed for stale signups or abuse.',
      actionLabel: 'Open users',
      section: 'users',
    });
  }

  if (input.workspaces && input.workspaces.length > 0) {
    const inactiveWs = input.workspaces.filter(
      (w) => w.usageCount === 0 && w.deploymentCount === 0
    ).length;
    if (inactiveWs > 0) {
      recs.push({
        id: 'inactive-workspaces',
        priority: 'info',
        category: 'growth',
        impact: 'low',
        dismissible: true,
        title: `${inactiveWs} inactive workspace${inactiveWs === 1 ? '' : 's'} with zero activity`,
        description:
          'These workspaces have no recorded AI builds or deployments yet. Inspect onboarding friction or archive abandoned sandboxes.',
        actionLabel: 'View workspaces',
        section: 'workspaces',
      });
    }
  }

  if (typeof input.auditLogCount === 'number' && input.auditLogCount >= 100) {
    recs.push({
      id: 'audit-log-archive',
      priority: 'info',
      category: 'security',
      impact: 'low',
      dismissible: true,
      title: 'Archive owner audit log snapshot',
      description: `${input.auditLogCount.toLocaleString()} audit log records are stored locally. Export a CSV/JSON backup regularly for retention compliance.`,
      actionLabel: 'Open audit logs',
      section: 'audit-logs',
    });
  }

  if (!input.stripeConnected) {
    recs.push({
      id: 'connect-stripe',
      priority: 'info',
      category: 'cost',
      impact: 'medium',
      dismissible: true,
      title: 'Connect Stripe for live billing metrics',
      description:
        'Add STRIPE_SECRET_KEY in server secrets to replace the empty billing state with live subscriptions, charges, and refunds.',
      actionLabel: 'Open billing',
      section: 'billing',
    });
  }

  if (!input.supabaseAdminConnected && input.supabaseMigrationReady) {
    recs.push({
      id: 'connect-supabase-admin',
      priority: 'info',
      category: 'configuration',
      impact: 'medium',
      dismissible: true,
      title: 'Optional: link Supabase PostgreSQL & Admin Auth',
      description:
        'A versioned SQL migration with immutable owner allowlist and RLS policies is ready in supabase/migrations/ whenever you provision Supabase.',
      actionLabel: 'View security',
      section: 'security',
    });
  }

  const priorityRank = { critical: 0, warning: 1, info: 2 };
  const impactRank = { high: 0, medium: 1, low: 2 };
  return recs.sort(
    (a, b) =>
      priorityRank[a.priority] - priorityRank[b.priority] ||
      impactRank[a.impact] - impactRank[b.impact]
  );
}

/**
 * RFC 4180 CSV cell escaping with spreadsheet formula-injection neutralization.
 * Prefixes leading =, +, -, @, \t, or \r with a single quote so spreadsheet tools
 * treat untrusted values strictly as literal text.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  let text = typeof value === 'string' ? value : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}
