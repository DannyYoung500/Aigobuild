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

export interface OwnerRecommendation {
  id: string;
  priority: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  actionLabel: string;
  section: 'health' | 'security' | 'integrations' | 'deployments' | 'ai-usage' | 'settings' | 'billing' | 'users';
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

export function buildRecommendations(input: OwnerInsightsInput): OwnerRecommendation[] {
  const now = input.nowMs ?? Date.now();
  const recs: OwnerRecommendation[] = [];

  if (!input.persistentEncryption) {
    recs.push({
      id: 'set-encryption-key',
      priority: 'critical',
      title: 'Configure persistent encryption key',
      description:
        'AIGOBUILD_ENCRYPTION_KEY is missing, so connected tool credentials rely on a temporary key that resets when the server restarts.',
      actionLabel: 'Inspect health',
      section: 'health',
    });
  }

  if (input.platformSettings.maintenanceMode) {
    recs.push({
      id: 'maintenance-active',
      priority: 'warning',
      title: 'Maintenance mode is currently enabled',
      description:
        'Your platform status API currently reports maintenance mode. Disable it once scheduled work finishes.',
      actionLabel: 'Manage settings',
      section: 'settings',
    });
  }

  if (!input.geminiConfigured && !input.openaiConfigured && !input.anthropicConfigured) {
    recs.push({
      id: 'configure-ai-provider',
      priority: 'warning',
      title: 'Add a server-side AI provider key',
      description:
        'No server AI key (Gemini, OpenAI, or Anthropic) is configured, so platform-managed AI builds are inactive.',
      actionLabel: 'Check providers',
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
      title: 'Review blocked unverified owner attempts',
      description: `${unverifiedAttempts} attempt(s) used an allowlisted email without a verified claim in the past 7 days.`,
      actionLabel: 'Open security',
      section: 'security',
    });
  }

  const suspendedCount = input.userControls.filter((c) => c.status === 'suspended').length;
  if (suspendedCount > 0) {
    recs.push({
      id: 'review-suspended-users',
      priority: 'info',
      title: `Review ${suspendedCount} suspended account${suspendedCount === 1 ? '' : 's'}`,
      description: 'Periodically audit suspended accounts to confirm whether they should stay locked, be restored, or be revoked.',
      actionLabel: 'Open users',
      section: 'users',
    });
  }

  const erroredConnectors =
    input.connectors.filter((c) => c.status === 'error' || c.status === 'expired').length +
    input.customConnectors.filter((c) => c.enabled && (c.status === 'error' || c.status === 'expired')).length;
  if (erroredConnectors > 0) {
    recs.push({
      id: 'fix-connectors',
      priority: 'warning',
      title: 'Repair failing workspace connectors',
      description: `${erroredConnectors} integration(s) are failing verification or have expired credentials.`,
      actionLabel: 'View integrations',
      section: 'integrations',
    });
  }

  if (!input.stripeConnected) {
    recs.push({
      id: 'connect-stripe',
      priority: 'info',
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
      title: 'Optional: link Supabase PostgreSQL & Admin Auth',
      description:
        'A versioned SQL migration with immutable owner allowlist and RLS policies is ready in supabase/migrations/ whenever you provision Supabase.',
      actionLabel: 'View security',
      section: 'security',
    });
  }

  const priorityRank = { critical: 0, warning: 1, info: 2 };
  return recs.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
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
