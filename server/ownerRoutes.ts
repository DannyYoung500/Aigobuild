import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { verifySupabaseAccessToken } from './auth.ts';
import { FREE_POOL_MODELS, PAID_INDIVIDUAL_MODELS, probeGroqConnectivity, routerHealthTracker } from './aiRouter.ts';
import { encryptJsonObject, isPersistentEncryptionConfigured } from './crypto.ts';
import {
  OWNER_ALLOWLIST,
  canPerformDestructiveUserAction,
  isAuthorizedOwner,
  isEmailInOwnerAllowlist,
  normalizeEmail,
  requireOwner,
} from './ownerAuth.ts';
import {
  buildRecommendations,
  computeAiReliabilityMetrics,
  computePlatformReadiness,
  computeQuotaSummary,
  computeUserHealthScores,
  detectAnomalies,
  toCsv,
  type OwnerInsightsInput,
} from './ownerInsights.ts';
import {
  buildDailySeries,
  countDeploymentOutcomes,
  filterByDateRange,
  summarizeAiUsage,
  type DateRangeKey,
} from './ownerMetrics.ts';
import { CONNECTOR_CATALOG } from './providers.ts';
import {
  STAFF_PERMISSION_KEYS,
  defaultRolePermissions,
  getUserControl,
  getUserDailyAiUsage,
  mutateStore,
  newId,
  readStore,
  recordOwnerAuditLog,
  recordSecurityEvent,
  toPublicConnector,
  toPublicCustomConnector,
  upsertKnownUser,
  type PlatformStaffRoleId,
  type StaffPermissionKey,
} from './store.ts';
import { validatePublicHttpsUrl } from './validators.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ownerRouter = Router();

const RangeSchema = z.enum(['7d', '30d', '90d', 'all']).catch('30d');

function parseRange(req: Request): DateRangeKey {
  return RangeSchema.parse(typeof req.query.range === 'string' ? req.query.range : '30d');
}

function getSupabaseAdminConfig(): { url: string; serviceRoleKey: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '') || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !serviceRoleKey || !/^https:\/\//i.test(url)) return null;
  return { url, serviceRoleKey };
}

function getStripeSecretKey(): string | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim() || '';
  return key.startsWith('sk_') ? key : null;
}

function getDirectoryUsers() {
  const store = readStore();
  const map = new Map<
    string,
    {
      uid: string;
      email: string;
      displayName: string;
      emailVerified: boolean;
      firstSeenAt: number;
      lastSeenAt: number;
      workspaceIds: Set<string>;
      source: 'server-store' | 'workspace-member';
    }
  >();

  for (const u of store.knownUsers) {
    map.set(u.uid, {
      uid: u.uid,
      email: u.email,
      displayName: u.displayName,
      emailVerified: u.emailVerified,
      firstSeenAt: u.firstSeenAt,
      lastSeenAt: u.lastSeenAt,
      workspaceIds: new Set(),
      source: 'server-store',
    });
  }

  for (const m of store.members) {
    const existing = map.get(m.uid);
    if (existing) {
      existing.workspaceIds.add(m.workspaceId);
      if (!existing.email && m.email) existing.email = m.email;
      if (!existing.displayName && m.displayName) existing.displayName = m.displayName;
      if (m.joinedAt < existing.firstSeenAt) existing.firstSeenAt = m.joinedAt;
    } else {
      map.set(m.uid, {
        uid: m.uid,
        email: m.email,
        displayName: m.displayName,
        emailVerified: false,
        firstSeenAt: m.joinedAt,
        lastSeenAt: m.joinedAt,
        workspaceIds: new Set([m.workspaceId]),
        source: 'workspace-member',
      });
    }
  }

  return [...map.values()].map((u) => {
    const ctrl = store.userControls.find((c) => c.uid === u.uid);
    const usage = store.usageEvents.filter((e) => e.ownerUid === u.uid);
    const aiRequests = usage.filter((e) => e.kind === 'ai_request' || e.kind === 'build').length;
    const totalTokens = usage.reduce(
      (sum, e) => sum + Number(e.inputTokens || 0) + Number(e.outputTokens || 0),
      0
    );
    const lastUsageAt = usage.length > 0 ? Math.max(...usage.map((e) => e.createdAt)) : 0;
    const lastActivityAt = Math.max(u.lastSeenAt, lastUsageAt);
    const dailyAiRequestsUsed = getUserDailyAiUsage(u.uid);
    return {
      uid: u.uid,
      email: u.email,
      displayName: u.displayName || u.email.split('@')[0] || 'User',
      emailVerified: u.emailVerified,
      isPlatformOwner: isEmailInOwnerAllowlist(u.email),
      status: ctrl?.status ?? 'active',
      statusReason: ctrl?.reason ?? '',
      riskFlag: ctrl?.riskFlag ?? 'normal',
      dailyAiLimit: typeof ctrl?.dailyAiLimit === 'number' ? ctrl.dailyAiLimit : null,
      dailyAiRequestsUsed,
      ownerNotes: ctrl?.ownerNotes ?? '',
      workspaceCount: u.workspaceIds.size,
      workspaceIds: [...u.workspaceIds],
      aiRequests,
      totalTokens,
      createdAt: u.firstSeenAt,
      lastActivityAt,
      source: u.source,
    };
  });
}

function getStoreFileSizeBytes(): number | null {
  try {
    const storeFile = path.resolve(__dirname, '..', 'data', 'aigobuild-store.json');
    if (fs.existsSync(storeFile)) {
      return fs.statSync(storeFile).size;
    }
  } catch {
    return null;
  }
  return null;
}

function buildInsightsInput(nowMs = Date.now()): OwnerInsightsInput {
  const store = readStore();
  const workspaces = store.workspaces.map((w) => ({
    id: w.id,
    name: w.name,
    usageCount: store.usageEvents.filter((e) => e.workspaceId === w.id).length,
    deploymentCount: store.deployments.filter((d) => d.workspaceId === w.id).length,
  }));
  return {
    nowMs,
    usageEvents: store.usageEvents,
    deployments: store.deployments,
    connectors: store.connectors,
    customConnectors: store.customConnectors ?? [],
    securityEvents: store.securityEvents,
    knownUsers: store.knownUsers,
    userControls: store.userControls,
    platformSettings: store.platformSettings,
    persistentEncryption: isPersistentEncryptionConfigured(),
    geminiConfigured: Boolean(
      process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
    ),
    openaiConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
    anthropicConfigured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    supabaseAdminConnected: Boolean(getSupabaseAdminConfig()),
    stripeConnected: Boolean(getStripeSecretKey()),
    firestoreRulesReady: fs.existsSync(path.resolve(__dirname, '..', 'firestore.rules')),
    supabaseMigrationReady: fs.existsSync(
      path.resolve(__dirname, '..', 'supabase', 'migrations', '20261226000000_owner_control_centre.sql')
    ),
    storeBytes: getStoreFileSizeBytes(),
    auditLogCount: store.ownerAuditLogs.length,
    workspaces,
  };
}

// =========================================================================
// 1. OWNER SESSION CHECK (never leaks admin data to non-owners)
// =========================================================================
ownerRouter.get('/session', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ authorized: false, error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ authorized: false, error: 'Authentication required.' });
    return;
  }
  try {
    const user = await verifySupabaseAccessToken(token);
    upsertKnownUser({
      uid: user.uid,
      email: user.email,
      displayName: user.name,
      emailVerified: user.emailVerified,
    });
    if (!isAuthorizedOwner(user)) {
      const reason = !isEmailInOwnerAllowlist(user.email)
        ? `Unauthorized user (${user.email || user.uid}) attempted to open /owner.`
        : `Unverified email claim for allowlisted owner (${user.email}) blocked from /owner.`;
      recordSecurityEvent({
        type: isEmailInOwnerAllowlist(user.email) ? 'unverified_owner_attempt' : 'owner_access_denied',
        severity: isEmailInOwnerAllowlist(user.email) ? 'critical' : 'warning',
        actorUid: user.uid,
        actorEmail: user.email,
        message: reason,
        route: '/api/owner/session',
      });
      recordOwnerAuditLog({
        actorUid: user.uid,
        actorEmail: user.email,
        action: 'owner_session_denied',
        resourceType: 'owner_access',
        resourceId: '/owner',
        details: reason,
        outcome: 'denied',
      });
      res.status(403).json({
        authorized: false,
        error: 'Access denied. Only authorized platform owners may access this control centre.',
      });
      return;
    }

    recordSecurityEvent({
      type: 'owner_access_granted',
      severity: 'info',
      actorUid: user.uid,
      actorEmail: user.email,
      message: 'Verified platform owner session opened /owner control centre.',
      route: '/api/owner/session',
    });

    res.json({
      authorized: true,
      owner: {
        uid: user.uid,
        email: user.email,
        name: user.name,
        emailVerified: user.emailVerified,
      },
      dataSources: {
        authProvider: 'supabase',
        primaryDatabase: 'firestore + server-store',
        supabaseAdminConnected: Boolean(getSupabaseAdminConfig()),
        stripeConnected: Boolean(getStripeSecretKey()),
      },
    });
  } catch {
    res.status(401).json({
      authorized: false,
      error: 'Invalid or expired authentication token.',
    });
  }
});

// Protect EVERY route below with strict server-side owner authorization
ownerRouter.use(requireOwner);

// =========================================================================
// 2. OVERVIEW
// =========================================================================
ownerRouter.get('/overview', (req: Request, res: Response) => {
  const range = parseRange(req);
  const now = Date.now();
  const store = readStore();
  const users = getDirectoryUsers();
  const activeUsersWindow = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : 30;
  const activeSince = now - activeUsersWindow * 24 * 60 * 60 * 1000;

  const newUsers = filterByDateRange(users, range, now);
  const activeUsers = users.filter((u) => u.lastActivityAt >= activeSince && u.status === 'active');
  const aiSummary = summarizeAiUsage(store.usageEvents, range, now);
  const filteredDeployments = filterByDateRange(store.deployments, range, now);
  const deployCounts = countDeploymentOutcomes(filteredDeployments);
  const platformErrors =
    aiSummary.failedRequests +
    deployCounts.failed +
    filterByDateRange(store.securityEvents.filter((s) => s.severity !== 'info'), range, now).length;

  const storeBytes = getStoreFileSizeBytes();

  const aiConfigured = Boolean(
    process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
  );

  const insightsInput = buildInsightsInput(now);
  const rangedUsage = filterByDateRange(store.usageEvents, range, now);
  const userHealth = computeUserHealthScores(insightsInput);
  const insights = {
    readiness: computePlatformReadiness(insightsInput),
    anomalies: detectAnomalies(insightsInput),
    recommendations: buildRecommendations(insightsInput),
    aiReliability: computeAiReliabilityMetrics(rangedUsage, now),
    quotaSummary: computeQuotaSummary(insightsInput),
    userHealthSummary: userHealth.summary,
  };

  res.json({
    range,
    generatedAt: now,
    metrics: {
      totalUsers: users.length,
      newUsers: newUsers.length,
      activeUsers: activeUsers.length,
      suspendedUsers: users.filter((u) => u.status === 'suspended').length,
      totalWorkspaces: store.workspaces.length,
      aiRequests: aiSummary.totalRequests,
      aiSuccessRequests: aiSummary.successRequests,
      aiFailedRequests: aiSummary.failedRequests,
      totalDeployments: deployCounts.total,
      failedDeployments: deployCounts.failed,
      platformErrors,
      storeBytes,
      connectedIntegrations: store.connectors.filter((c) => c.status === 'connected').length,
      customConnectors: (store.customConnectors ?? []).length,
    },
    charts: {
      userGrowth: buildDailySeries(
        users.map((u) => u.createdAt),
        range,
        now
      ),
      aiUsage: aiSummary.daily,
      deployments: buildDailySeries(
        filteredDeployments.map((d) => d.createdAt),
        range,
        now
      ),
    },
    insights,
    announcement: store.platformSettings.announcement,
    recentActivity: store.activity.slice(0, 12),
    recentRegistrations: [...users].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8),
    recentDeployments: [...store.deployments].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8),
    health: {
      server: 'operational',
      aiGateway: aiConfigured ? 'configured' : 'not_configured',
      encryption: isPersistentEncryptionConfigured() ? 'persistent' : 'ephemeral',
      supabaseAdmin: getSupabaseAdminConfig() ? 'connected' : 'not_connected',
      stripeBilling: getStripeSecretKey() ? 'connected' : 'not_connected',
      maintenanceMode: store.platformSettings.maintenanceMode,
    },
    dataSources: {
      authProvider: 'supabase',
      primaryDatabase: 'firestore + server-store',
      supabaseAdminConnected: Boolean(getSupabaseAdminConfig()),
      stripeConnected: Boolean(getStripeSecretKey()),
    },
  });
});

// =========================================================================
// 3. USER MANAGEMENT
// =========================================================================
ownerRouter.get('/users', async (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'recent';

  let users = getDirectoryUsers();
  let supabaseUsersSynced = false;
  let supabaseError: string | null = null;

  // Optional live Supabase Auth Admin sync when credentials exist server-side
  const sb = getSupabaseAdminConfig();
  if (sb) {
    try {
      const resp = await fetch(`${sb.url}/auth/v1/admin/users?page=1&per_page=200`, {
        headers: {
          Authorization: `Bearer ${sb.serviceRoleKey}`,
          apikey: sb.serviceRoleKey,
        },
        redirect: 'error',
      });
      if (resp.ok) {
        const body = (await resp.json()) as {
          users?: Array<{
            id: string;
            email?: string;
            created_at?: string;
            last_sign_in_at?: string;
            email_confirmed_at?: string;
            user_metadata?: { full_name?: string; name?: string };
          }>;
        };
        const existingByEmail = new Map(users.map((u) => [normalizeEmail(u.email), u]));
        for (const su of body.users ?? []) {
          const email = su.email ?? '';
          const norm = normalizeEmail(email);
          if (!su.id || existingByEmail.has(norm)) continue;
          const ctrl = getUserControl(su.id);
          users.push({
            uid: su.id,
            email,
            displayName: su.user_metadata?.full_name || su.user_metadata?.name || email.split('@')[0] || 'User',
            emailVerified: Boolean(su.email_confirmed_at),
            isPlatformOwner: isEmailInOwnerAllowlist(email),
            status: ctrl?.status ?? 'active',
            statusReason: ctrl?.reason ?? '',
            riskFlag: ctrl?.riskFlag ?? 'normal',
            dailyAiLimit: typeof ctrl?.dailyAiLimit === 'number' ? ctrl.dailyAiLimit : null,
            dailyAiRequestsUsed: getUserDailyAiUsage(su.id),
            ownerNotes: ctrl?.ownerNotes ?? '',
            workspaceCount: 0,
            workspaceIds: [],
            aiRequests: 0,
            totalTokens: 0,
            createdAt: su.created_at ? Date.parse(su.created_at) || Date.now() : Date.now(),
            lastActivityAt: su.last_sign_in_at ? Date.parse(su.last_sign_in_at) || 0 : 0,
            source: 'server-store',
          });
        }
        supabaseUsersSynced = true;
      } else {
        supabaseError = `Supabase Admin API returned HTTP ${resp.status}.`;
      }
    } catch {
      supabaseError = 'Unable to reach Supabase Admin Auth endpoint.';
    }
  }

  if (q) {
    users = users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }
  if (statusFilter === 'active' || statusFilter === 'suspended' || statusFilter === 'deleted') {
    users = users.filter((u) => u.status === statusFilter);
  } else if (statusFilter === 'owners') {
    users = users.filter((u) => u.isPlatformOwner);
  }

  users.sort((a, b) => {
    switch (sort) {
      case 'email':
        return a.email.localeCompare(b.email);
      case 'name':
        return a.displayName.localeCompare(b.displayName);
      case 'usage':
        return b.aiRequests - a.aiRequests;
      case 'activity':
        return b.lastActivityAt - a.lastActivityAt;
      case 'oldest':
        return a.createdAt - b.createdAt;
      default:
        return b.createdAt - a.createdAt;
    }
  });

  const healthByUid = new Map(
    computeUserHealthScores(buildInsightsInput()).rows.map((r) => [r.uid, r])
  );
  const enrichedUsers = users.map((u) => {
    const h = healthByUid.get(u.uid);
    return {
      ...u,
      healthScore: h?.score ?? 100,
      healthBand: h?.band ?? ('healthy' as const),
      healthReasons: h?.reasons ?? [],
    };
  });

  res.json({
    users: enrichedUsers,
    total: enrichedUsers.length,
    supabaseAdminConnected: Boolean(sb),
    supabaseUsersSynced,
    supabaseError,
  });
});

ownerRouter.get('/users/:uid', (req: Request, res: Response) => {
  const { uid } = req.params;
  const store = readStore();
  const user = getDirectoryUsers().find((u) => u.uid === uid);
  if (!user) {
    res.status(404).json({ error: 'User record not found in server directory.' });
    return;
  }

  const memberships = store.members
    .filter((m) => m.uid === uid)
    .map((m) => ({
      ...m,
      workspaceName: store.workspaces.find((w) => w.id === m.workspaceId)?.name ?? m.workspaceId,
    }));
  const usageHistory = store.usageEvents.filter((e) => e.ownerUid === uid).slice(0, 50);
  const deployments = store.deployments.filter((d) => d.createdBy === uid).slice(0, 25);

  res.json({ user, memberships, usageHistory, deployments });
});

const SuspendSchema = z.object({
  reason: z.string().trim().min(3).max(240),
  confirm: z.literal(true),
});

const UserControlsSchema = z.object({
  dailyAiLimit: z.union([z.number().int().min(1).max(100000), z.null()]).optional(),
  riskFlag: z.enum(['normal', 'trusted', 'watch', 'restricted']).optional(),
  ownerNotes: z.string().trim().max(1000).optional(),
});

ownerRouter.patch('/users/:uid/controls', (req: Request, res: Response) => {
  const { uid } = req.params;
  const parsed = UserControlsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user controls payload.' });
    return;
  }

  const target = getDirectoryUsers().find((u) => u.uid === uid);
  if (!target) {
    res.status(404).json({ error: 'User not found in server directory.' });
    return;
  }

  const now = Date.now();
  const updated = mutateStore((s) => {
    const idx = s.userControls.findIndex((c) => c.uid === uid);
    const existing = idx >= 0 ? s.userControls[idx] : null;
    const next = {
      uid,
      email: target.email,
      status: existing?.status ?? ('active' as const),
      reason: existing?.reason ?? '',
      dailyAiLimit:
        parsed.data.dailyAiLimit !== undefined
          ? parsed.data.dailyAiLimit
          : existing?.dailyAiLimit ?? null,
      riskFlag: parsed.data.riskFlag ?? existing?.riskFlag ?? 'normal',
      ownerNotes:
        parsed.data.ownerNotes !== undefined ? parsed.data.ownerNotes : existing?.ownerNotes ?? '',
      updatedBy: req.authUser!.email,
      updatedAt: now,
    };
    if (idx >= 0) s.userControls[idx] = next;
    else s.userControls.push(next);
    return next;
  });

  recordOwnerAuditLog({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    action: 'user_controls_updated',
    resourceType: 'user',
    resourceId: uid,
    details: JSON.stringify({
      email: target.email,
      dailyAiLimit: updated.dailyAiLimit,
      riskFlag: updated.riskFlag,
      notesUpdated: parsed.data.ownerNotes !== undefined,
    }),
    outcome: 'success',
  });

  if (parsed.data.dailyAiLimit !== undefined) {
    recordSecurityEvent({
      type: 'quota_updated',
      severity: 'info',
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      message:
        updated.dailyAiLimit === null
          ? `Removed daily AI quota override for ${target.email || uid}.`
          : `Set daily AI quota for ${target.email || uid} to ${updated.dailyAiLimit} requests/day.`,
      route: `/api/owner/users/${uid}/controls`,
    });
  }

  res.json({ ok: true, control: updated });
});

ownerRouter.post('/users/:uid/suspend', (req: Request, res: Response) => {
  const { uid } = req.params;
  const parsed = SuspendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a suspension reason (3–240 characters) and confirm=true.' });
    return;
  }

  const target = getDirectoryUsers().find((u) => u.uid === uid);
  const targetEmail = target?.email ?? '';
  const check = canPerformDestructiveUserAction({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    targetUid: uid,
    targetEmail,
  });
  if (!check.allowed) {
    res.status(403).json({ error: check.reason });
    return;
  }

  const now = Date.now();
  mutateStore((s) => {
    const idx = s.userControls.findIndex((c) => c.uid === uid);
    const next = {
      uid,
      email: targetEmail,
      status: 'suspended' as const,
      reason: parsed.data.reason,
      updatedBy: req.authUser!.email,
      updatedAt: now,
    };
    if (idx >= 0) s.userControls[idx] = next;
    else s.userControls.push(next);
  });

  recordOwnerAuditLog({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    action: 'user_suspended',
    resourceType: 'user',
    resourceId: uid,
    details: `Suspended ${targetEmail || uid}. Reason: ${parsed.data.reason}`,
    outcome: 'success',
  });
  recordSecurityEvent({
    type: 'account_suspended',
    severity: 'warning',
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    message: `Account ${targetEmail || uid} suspended: ${parsed.data.reason}`,
    route: `/api/owner/users/${uid}/suspend`,
  });

  res.json({ ok: true, uid, status: 'suspended', updatedAt: now });
});

ownerRouter.post('/users/:uid/restore', (req: Request, res: Response) => {
  const { uid } = req.params;
  const target = getDirectoryUsers().find((u) => u.uid === uid);
  const targetEmail = target?.email ?? '';
  const now = Date.now();
  mutateStore((s) => {
    const idx = s.userControls.findIndex((c) => c.uid === uid);
    const next = {
      uid,
      email: targetEmail,
      status: 'active' as const,
      reason: 'Restored by platform owner',
      updatedBy: req.authUser!.email,
      updatedAt: now,
    };
    if (idx >= 0) s.userControls[idx] = next;
    else s.userControls.push(next);
  });

  recordOwnerAuditLog({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    action: 'user_restored',
    resourceType: 'user',
    resourceId: uid,
    details: `Restored account ${targetEmail || uid}.`,
    outcome: 'success',
  });
  recordSecurityEvent({
    type: 'account_restored',
    severity: 'info',
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    message: `Account ${targetEmail || uid} restored.`,
    route: `/api/owner/users/${uid}/restore`,
  });

  res.json({ ok: true, uid, status: 'active', updatedAt: now });
});

const DeleteUserSchema = z.object({
  confirmEmail: z.string().trim().email(),
  reason: z.string().trim().min(3).max(240),
  confirm: z.literal(true),
});

ownerRouter.delete('/users/:uid', (req: Request, res: Response) => {
  const { uid } = req.params;
  const parsed = DeleteUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Explicit email confirmation, reason, and confirm=true are required.' });
    return;
  }

  const target = getDirectoryUsers().find((u) => u.uid === uid);
  if (!target) {
    res.status(404).json({ error: 'User not found in server directory.' });
    return;
  }

  if (normalizeEmail(target.email) !== normalizeEmail(parsed.data.confirmEmail)) {
    res.status(400).json({ error: 'Confirmation email does not match the target user account.' });
    return;
  }

  const check = canPerformDestructiveUserAction({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    targetUid: uid,
    targetEmail: target.email,
  });
  if (!check.allowed) {
    res.status(403).json({ error: check.reason });
    return;
  }

  const now = Date.now();
  mutateStore((s) => {
    const idx = s.userControls.findIndex((c) => c.uid === uid);
    const next = {
      uid,
      email: target.email,
      status: 'deleted' as const,
      reason: parsed.data.reason,
      updatedBy: req.authUser!.email,
      updatedAt: now,
    };
    if (idx >= 0) s.userControls[idx] = next;
    else s.userControls.push(next);
    // Remove active workspace memberships for deleted user
    s.members = s.members.filter((m) => m.uid !== uid);
    s.invitations = s.invitations.map((inv) =>
      normalizeEmail(inv.email) === normalizeEmail(target.email) && inv.status === 'pending'
        ? { ...inv, status: 'revoked' }
        : inv
    );
  });

  recordOwnerAuditLog({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    action: 'user_deleted',
    resourceType: 'user',
    resourceId: uid,
    details: `Marked ${target.email} as deleted and revoked workspace access. Reason: ${parsed.data.reason}`,
    outcome: 'success',
  });
  recordSecurityEvent({
    type: 'account_deleted',
    severity: 'critical',
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    message: `Account ${target.email} deleted/revoked by ${req.authUser!.email}.`,
    route: `/api/owner/users/${uid}`,
  });

  res.json({
    ok: true,
    uid,
    status: 'deleted',
    note: 'Server access and workspace memberships were revoked. Remove the underlying Firebase Auth account from Firebase Console if permanent identity purge is required.',
  });
});

// =========================================================================
// 4. WORKSPACES
// =========================================================================
ownerRouter.get('/workspaces', (_req: Request, res: Response) => {
  const store = readStore();
  const workspaces = store.workspaces
    .map((ws) => {
      const members = store.members.filter((m) => m.workspaceId === ws.id);
      const owner = members.find((m) => m.role === 'owner');
      const invitations = store.invitations.filter((i) => i.workspaceId === ws.id);
      const activity = store.activity.filter((a) => a.workspaceId === ws.id).slice(0, 20);
      const connectorCount = store.connectors.filter((c) => c.workspaceId === ws.id).length;
      const deploymentCount = store.deployments.filter((d) => d.workspaceId === ws.id).length;
      const usageCount = store.usageEvents.filter((u) => u.workspaceId === ws.id).length;
      return {
        ...ws,
        ownerEmail: owner?.email ?? 'Unknown',
        ownerName: owner?.displayName ?? 'Owner',
        members,
        invitations,
        recentActivity: activity,
        connectorCount,
        deploymentCount,
        usageCount,
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  res.json({ workspaces, total: workspaces.length });
});

// =========================================================================
// 5. AI USAGE
// =========================================================================
ownerRouter.get('/ai-usage', (req: Request, res: Response) => {
  const range = parseRange(req);
  const now = Date.now();
  const store = readStore();
  const summary = summarizeAiUsage(store.usageEvents, range, now);
  const rangedEvents = filterByDateRange(store.usageEvents, range, now);
  const reliability = computeAiReliabilityMetrics(rangedEvents, now);
  const userLookup = new Map(getDirectoryUsers().map((u) => [u.uid, u.email || u.displayName]));
  const wsLookup = new Map(store.workspaces.map((w) => [w.id, w.name]));

  res.json({
    range,
    ...summary,
    reliability,
    byUser: summary.byUser.map((u) => ({
      ...u,
      label: userLookup.get(u.ownerUid) ?? u.ownerUid,
    })),
    byWorkspace: summary.byWorkspace.map((w) => ({
      ...w,
      label: wsLookup.get(w.workspaceId) ?? w.workspaceId,
    })),
    costStatus: 'not_connected',
    costNote: 'Live model spend is not reported because no verified provider billing export is connected.',
  });
});

// =========================================================================
// 5B. ADVISOR / RECOMMENDATIONS & HEALTH SCORING
// =========================================================================
ownerRouter.get('/recommendations', (_req: Request, res: Response) => {
  const now = Date.now();
  const insightsInput = buildInsightsInput(now);
  const userHealth = computeUserHealthScores(insightsInput);

  res.json({
    generatedAt: now,
    readiness: computePlatformReadiness(insightsInput),
    anomalies: detectAnomalies(insightsInput),
    recommendations: buildRecommendations(insightsInput),
    aiReliability: computeAiReliabilityMetrics(insightsInput.usageEvents, now),
    quotaSummary: computeQuotaSummary(insightsInput),
    userHealth: userHealth.rows,
    userHealthSummary: userHealth.summary,
  });
});

// =========================================================================
// 6. DEPLOYMENTS
// =========================================================================
ownerRouter.get('/deployments', (_req: Request, res: Response) => {
  const store = readStore();
  const wsLookup = new Map(store.workspaces.map((w) => [w.id, w.name]));
  const deployments = [...store.deployments]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((d) => ({
      ...d,
      workspaceName: wsLookup.get(d.workspaceId) ?? d.workspaceId,
    }));
  const counts = countDeploymentOutcomes(deployments);
  res.json({ deployments, counts });
});

// =========================================================================
// 7. INTEGRATIONS (metadata only — ZERO tokens or secrets)
// =========================================================================
ownerRouter.get('/integrations', (_req: Request, res: Response) => {
  const store = readStore();
  const wsLookup = new Map(store.workspaces.map((w) => [w.id, w.name]));
  const connectors = store.connectors.map((c) => ({
    ...toPublicConnector(c),
    workspaceName: wsLookup.get(c.workspaceId) ?? c.workspaceId,
  }));
  const customConnectors = (store.customConnectors ?? []).map((c) => ({
    ...toPublicCustomConnector(c),
    workspaceName: wsLookup.get(c.workspaceId) ?? c.workspaceId,
  }));

  const disabledSet = new Set(store.disabledIntegrationProviders ?? []);
  const catalog = CONNECTOR_CATALOG.map((item) => {
    const matching = connectors.filter((c) => c.provider === item.id);
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description,
      authMethod: item.authMethod,
      docsUrl: item.docsUrl,
      scopes: item.scopes,
      supportsMultipleAccounts: Boolean(item.supportsMultipleAccounts),
      enabled: !disabledSet.has(item.id),
      connectedCount: matching.filter((c) => c.status === 'connected').length,
      errorCount: matching.filter((c) => c.status === 'error' || c.status === 'expired').length,
    };
  });

  res.json({
    connectors,
    customConnectors,
    catalog,
    catalogCount: CONNECTOR_CATALOG.length,
    summary: {
      total: connectors.length + customConnectors.length,
      connected:
        connectors.filter((c) => c.status === 'connected').length +
        customConnectors.filter((c) => c.status === 'connected' && c.enabled).length,
      errored:
        connectors.filter((c) => c.status === 'error' || c.status === 'expired').length +
        customConnectors.filter((c) => c.status === 'error' || c.status === 'expired').length,
      disabledProviders: disabledSet.size,
    },
  });
});

const ProviderToggleSchema = z.object({
  enabled: z.boolean(),
  reason: z.string().trim().max(240).optional(),
});

ownerRouter.patch('/integrations/providers/:providerId', (req: Request, res: Response) => {
  const providerId = String(req.params.providerId || '').trim().toLowerCase();
  const provider = CONNECTOR_CATALOG.find((c) => c.id === providerId);
  if (!provider) {
    res.status(404).json({ error: 'Unknown integration provider.' });
    return;
  }
  const parsed = ProviderToggleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid provider toggle payload.' });
    return;
  }
  const { enabled, reason } = parsed.data;
  mutateStore((s) => {
    const set = new Set(s.disabledIntegrationProviders ?? []);
    if (enabled) set.delete(providerId);
    else set.add(providerId);
    s.disabledIntegrationProviders = [...set];
  });
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: enabled ? 'integration_provider_enabled' : 'integration_provider_disabled',
    resourceType: 'integration',
    resourceId: providerId,
    details: `${provider.name} ${enabled ? 'enabled' : 'disabled'}${reason ? ` · Reason: ${reason}` : ''}`,
    outcome: 'success',
  });
  res.json({ ok: true, providerId, enabled });
});

// =========================================================================
// 8. BILLING (Honest state — zero fabricated revenue/subscriptions)
// =========================================================================
ownerRouter.get('/billing', async (_req: Request, res: Response) => {
  const stripeKey = getStripeSecretKey();
  if (!stripeKey) {
    res.json({
      connected: false,
      provider: null,
      message: 'No live payment provider is connected. Configure STRIPE_SECRET_KEY in server environment secrets to activate live subscriptions, revenue, invoices, and refund reporting.',
      metrics: null,
      subscriptions: [],
      charges: [],
      refunds: [],
    });
    return;
  }

  try {
    const headers = { Authorization: `Bearer ${stripeKey}` };
    const [subsRes, chargesRes, refundsRes, balRes] = await Promise.all([
      fetch('https://api.stripe.com/v1/subscriptions?limit=25&status=all', { headers, redirect: 'error' }),
      fetch('https://api.stripe.com/v1/charges?limit=25', { headers, redirect: 'error' }),
      fetch('https://api.stripe.com/v1/refunds?limit=25', { headers, redirect: 'error' }),
      fetch('https://api.stripe.com/v1/balance', { headers, redirect: 'error' }),
    ]);

    if (!subsRes.ok || !chargesRes.ok || !refundsRes.ok || !balRes.ok) {
      res.status(502).json({
        connected: false,
        provider: 'stripe',
        error: 'Unable to fetch live billing data from Stripe. Verify STRIPE_SECRET_KEY permissions.',
      });
      return;
    }

    const subs = (await subsRes.json()) as { data?: Array<{ id: string; status: string; customer: string; current_period_end: number; items?: { data?: Array<{ price?: { nickname?: string; unit_amount?: number; currency?: string } }> } }> };
    const charges = (await chargesRes.json()) as { data?: Array<{ id: string; amount: number; currency: string; status: string; paid: boolean; created: number; billing_details?: { email?: string | null } }> };
    const refunds = (await refundsRes.json()) as { data?: Array<{ id: string; amount: number; currency: string; status: string; created: number }> };
    const balance = (await balRes.json()) as { available?: Array<{ amount: number; currency: string }>; pending?: Array<{ amount: number; currency: string }> };

    const activeSubs = (subs.data ?? []).filter((s) => s.status === 'active' || s.status === 'trialing');
    const failedCharges = (charges.data ?? []).filter((c) => !c.paid || c.status === 'failed');

    res.json({
      connected: true,
      provider: 'stripe',
      metrics: {
        activeSubscriptions: activeSubs.length,
        totalSubscriptions: (subs.data ?? []).length,
        failedPayments: failedCharges.length,
        refundCount: (refunds.data ?? []).length,
        availableBalance: balance.available ?? [],
        pendingBalance: balance.pending ?? [],
      },
      subscriptions: (subs.data ?? []).map((s) => ({
        id: s.id,
        status: s.status,
        customer: s.customer,
        plan: s.items?.data?.[0]?.price?.nickname ?? 'Standard',
        amount: s.items?.data?.[0]?.price?.unit_amount ?? 0,
        currency: s.items?.data?.[0]?.price?.currency ?? 'usd',
        currentPeriodEnd: s.current_period_end * 1000,
      })),
      charges: (charges.data ?? []).map((c) => ({
        id: c.id,
        amount: c.amount,
        currency: c.currency,
        status: c.status,
        paid: c.paid,
        email: c.billing_details?.email ?? null,
        createdAt: c.created * 1000,
      })),
      refunds: (refunds.data ?? []).map((r) => ({
        id: r.id,
        amount: r.amount,
        currency: r.currency,
        status: r.status,
        createdAt: r.created * 1000,
      })),
    });
  } catch {
    res.status(502).json({
      connected: false,
      provider: 'stripe',
      error: 'Network error communicating with Stripe API.',
    });
  }
});

// =========================================================================
// 9. SECURITY & AUDIT LOGS
// =========================================================================
ownerRouter.get('/security', (_req: Request, res: Response) => {
  const store = readStore();
  res.json({
    ownerAllowlist: OWNER_ALLOWLIST,
    events: store.securityEvents.slice(0, 200),
    summary: {
      totalEvents: store.securityEvents.length,
      deniedAttempts: store.securityEvents.filter((e) => e.type === 'owner_access_denied').length,
      unverifiedAttempts: store.securityEvents.filter((e) => e.type === 'unverified_owner_attempt').length,
      suspensions: store.userControls.filter((c) => c.status === 'suspended').length,
      deletions: store.userControls.filter((c) => c.status === 'deleted').length,
    },
    controls: {
      serverAllowlistEnforced: true,
      emailVerificationRequired: true,
      firestoreRulesEnforced: true,
      persistentEncryption: isPersistentEncryptionConfigured(),
      supabaseMigrationReady: fs.existsSync(
        path.resolve(__dirname, '..', 'supabase', 'migrations', '20261226000000_owner_control_centre.sql')
      ),
    },
  });
});

ownerRouter.get('/audit-logs', (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const outcome = typeof req.query.outcome === 'string' ? req.query.outcome : 'all';
  const store = readStore();
  let logs = store.ownerAuditLogs;
  if (q) {
    logs = logs.filter(
      (l) =>
        l.actorEmail.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.resourceId.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
    );
  }
  if (outcome === 'success' || outcome === 'denied' || outcome === 'error') {
    logs = logs.filter((l) => l.outcome === outcome);
  }
  res.json({ logs: logs.slice(0, 300), total: logs.length });
});

// =========================================================================
// 10. SYSTEM HEALTH
// =========================================================================
ownerRouter.get('/health', (_req: Request, res: Response) => {
  const mem = process.memoryUsage();
  const store = readStore();
  let storeBytes: number | null = null;
  try {
    const storeFile = path.resolve(__dirname, '..', 'data', 'aigobuild-store.json');
    if (fs.existsSync(storeFile)) {
      storeBytes = fs.statSync(storeFile).size;
    }
  } catch {
    storeBytes = null;
  }

  const aiProviders = [
    { id: 'groq', name: 'Groq (Free Auto)', configured: Boolean(process.env.GROQ_API_KEY?.trim()) },
    { id: 'gemini', name: 'Google Gemini', configured: Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY') },
    { id: 'openai', name: 'OpenAI', configured: Boolean(process.env.OPENAI_API_KEY?.trim()) },
    { id: 'anthropic', name: 'Anthropic Claude', configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()) },
  ];

  res.json({
    status: store.platformSettings.maintenanceMode ? 'maintenance' : 'operational',
    checkedAt: Date.now(),
    runtime: {
      nodeVersion: process.version,
      platform: os.platform(),
      uptimeSeconds: Math.round(process.uptime()),
      rssBytes: mem.rss,
      heapUsedBytes: mem.heapUsed,
      heapTotalBytes: mem.heapTotal,
      storeBytes,
    },
    services: [
      { id: 'api', name: 'Express API Server', status: 'operational', detail: 'Responding on port ' + (process.env.PORT || 3000) },
      { id: 'auth', name: 'Firebase Authentication', status: 'operational', detail: 'RS256 token verification active' },
      { id: 'firestore', name: 'Cloud Firestore', status: 'operational', detail: 'Owner-scoped read rules configured' },
      {
        id: 'encryption',
        name: 'Credential Encryption (AES-256-GCM)',
        status: isPersistentEncryptionConfigured() ? 'operational' : 'warning',
        detail: isPersistentEncryptionConfigured()
          ? 'Persistent AIGOBUILD_ENCRYPTION_KEY configured'
          : 'Using ephemeral process key — configure AIGOBUILD_ENCRYPTION_KEY for restarts',
      },
      {
        id: 'supabase',
        name: 'Supabase Admin Auth / Postgres',
        status: getSupabaseAdminConfig() ? 'connected' : 'not_connected',
        detail: getSupabaseAdminConfig()
          ? 'Server environment configured'
          : 'Optional — migration SQL ready in supabase/migrations/',
      },
      {
        id: 'stripe',
        name: 'Stripe Billing',
        status: getStripeSecretKey() ? 'connected' : 'not_connected',
        detail: getStripeSecretKey() ? 'Live read-only billing API enabled' : 'Not configured in server secrets',
      },
    ],
    aiProviders,
    recentErrorCount: store.usageEvents.filter((e) => e.status === 'error' && Date.now() - e.createdAt < 86400000).length,
  });
});

// Live secret-free AI router diagnostics (never spends tokens or customer credits)
ownerRouter.get('/ai/diagnostics', (_req: Request, res: Response) => {
  const configured = {
    groq: Boolean(process.env.GROQ_API_KEY?.trim()),
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'),
    openai: Boolean(process.env.OPENAI_API_KEY?.trim()),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
  };
  res.json({
    checkedAt: Date.now(),
    configured,
    freePoolModels: FREE_POOL_MODELS.map((m) => ({
      id: m.id,
      provider: m.provider,
      label: m.label,
      tasks: m.tasks,
      health: routerHealthTracker.getSnapshot(m),
    })),
    paidModels: PAID_INDIVIDUAL_MODELS.map((m) => ({
      id: m.id,
      provider: m.provider,
      label: m.label,
      tier: m.tier,
      health: routerHealthTracker.getSnapshot(m),
    })),
  });
});

ownerRouter.post('/ai/diagnostics/probe', async (_req: Request, res: Response) => {
  const groqKey = process.env.GROQ_API_KEY?.trim() || '';
  const groqProbe = await probeGroqConnectivity({ apiKey: groqKey });
  res.json({
    checkedAt: Date.now(),
    zeroCreditCheck: true,
    groq: groqProbe,
    providers: {
      groq: { configured: Boolean(groqKey), reachable: groqProbe.reachable, authenticated: groqProbe.authenticated },
      gemini: {
        configured: Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'),
      },
      openai: { configured: Boolean(process.env.OPENAI_API_KEY?.trim()) },
      anthropic: { configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()) },
    },
    modelHealth: routerHealthTracker.getAllSnapshots(),
  });
});

// =========================================================================
// 11. OWNER SETTINGS
// =========================================================================
ownerRouter.get('/settings', (_req: Request, res: Response) => {
  const store = readStore();
  res.json({
    ownerAllowlist: OWNER_ALLOWLIST,
    settings: store.platformSettings,
    configSummary: {
      authProvider: 'supabase',
      primaryDatabase: 'firestore + server-store',
      supabaseAdminConfigured: Boolean(getSupabaseAdminConfig()),
      stripeConfigured: Boolean(getStripeSecretKey()),
      persistentEncryption: isPersistentEncryptionConfigured(),
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
      ),
      openaiConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      anthropicConfigured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    },
  });
});

const UpdateSettingsSchema = z.object({
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().min(5).max(300).optional(),
  allowNewSignups: z.boolean().optional(),
  announcement: z
    .object({
      enabled: z.boolean(),
      severity: z.enum(['info', 'warning', 'critical']),
      message: z.string().trim().max(320),
      target: z.enum(['all', 'owners_only']),
    })
    .optional(),
  features: z
    .object({
      aiBuild: z.boolean().optional(),
      mcpTools: z.boolean().optional(),
      githubSync: z.boolean().optional(),
      vercelDeploy: z.boolean().optional(),
      customConnectors: z.boolean().optional(),
      templateGallery: z.boolean().optional(),
    })
    .optional(),
});

ownerRouter.patch('/settings', (req: Request, res: Response) => {
  const parsed = UpdateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid platform settings payload.' });
    return;
  }

  if (parsed.data.announcement?.enabled && parsed.data.announcement.message.trim().length < 4) {
    res.status(400).json({ error: 'Provide an announcement message (at least 4 characters) when enabled.' });
    return;
  }

  const prev = readStore().platformSettings;
  const now = Date.now();
  const updated = mutateStore((s) => {
    const next = {
      ...s.platformSettings,
      ...(typeof parsed.data.maintenanceMode === 'boolean'
        ? { maintenanceMode: parsed.data.maintenanceMode }
        : {}),
      ...(typeof parsed.data.maintenanceMessage === 'string'
        ? { maintenanceMessage: parsed.data.maintenanceMessage }
        : {}),
      ...(typeof parsed.data.allowNewSignups === 'boolean'
        ? { allowNewSignups: parsed.data.allowNewSignups }
        : {}),
      ...(parsed.data.announcement
        ? {
            announcement: {
              ...parsed.data.announcement,
              updatedBy: req.authUser!.email,
              updatedAt: now,
            },
          }
        : {}),
      features: {
        ...s.platformSettings.features,
        ...(parsed.data.features ?? {}),
      },
      updatedBy: req.authUser!.email,
      updatedAt: now,
    };
    s.platformSettings = next;
    return next;
  });

  const changedMaintenance =
    typeof parsed.data.maintenanceMode === 'boolean' &&
    parsed.data.maintenanceMode !== prev.maintenanceMode;
  const changedAnnouncement = Boolean(parsed.data.announcement);

  recordOwnerAuditLog({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    action: changedMaintenance
      ? updated.maintenanceMode
        ? 'maintenance_mode_enabled'
        : 'maintenance_mode_disabled'
      : changedAnnouncement
      ? 'announcement_updated'
      : 'platform_settings_updated',
    resourceType: 'setting',
    resourceId: 'platform_settings',
    details: JSON.stringify(parsed.data),
    outcome: 'success',
  });
  recordSecurityEvent({
    type: changedMaintenance
      ? 'maintenance_toggled'
      : changedAnnouncement
      ? 'announcement_updated'
      : 'settings_updated',
    severity: changedMaintenance
      ? 'warning'
      : changedAnnouncement && parsed.data.announcement?.severity === 'critical'
      ? 'warning'
      : 'info',
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    message: changedMaintenance
      ? `Maintenance mode ${updated.maintenanceMode ? 'enabled' : 'disabled'} by ${req.authUser!.email}.`
      : changedAnnouncement
      ? `Status banner ${updated.announcement.enabled ? `published (${updated.announcement.target})` : 'cleared'} by ${req.authUser!.email}.`
      : `Platform settings updated by ${req.authUser!.email}.`,
    route: '/api/owner/settings',
  });

  res.json({ ok: true, settings: updated });
});

// =========================================================================
// 12. GLOBAL SEARCH
// =========================================================================
ownerRouter.get('/search', (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  if (!q) {
    res.json({ users: [], workspaces: [], deployments: [], integrations: [], auditLogs: [] });
    return;
  }
  const store = readStore();
  const users = getDirectoryUsers()
    .filter((u) => u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q))
    .slice(0, 6);
  const workspaces = store.workspaces
    .filter((w) => w.name.toLowerCase().includes(q) || w.id.toLowerCase().includes(q))
    .slice(0, 6);
  const deployments = store.deployments
    .filter((d) => d.projectName.toLowerCase().includes(q) || d.status.toLowerCase().includes(q))
    .slice(0, 6);
  const integrations = store.connectors
    .filter((c) => c.label.toLowerCase().includes(q) || c.provider.toLowerCase().includes(q))
    .map(toPublicConnector)
    .slice(0, 6);
  const auditLogs = store.ownerAuditLogs
    .filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
    )
    .slice(0, 6);

  res.json({ users, workspaces, deployments, integrations, auditLogs });
});

// =========================================================================
// 13. SAFE EXPORTS & DIAGNOSTICS (owner-only, formula-safe CSV, audit-logged)
// =========================================================================
function parseExportFormat(req: Request): 'csv' | 'json' {
  return req.query.format === 'json' ? 'json' : 'csv';
}

function sendExport(
  res: Response,
  format: 'csv' | 'json',
  filenameBase: string,
  headers: string[],
  rows: unknown[][],
  jsonPayload: unknown
): void {
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}-${stamp}.json"`);
    res.send(JSON.stringify(jsonPayload, null, 2));
    return;
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}-${stamp}.csv"`);
  res.send(toCsv(headers, rows));
}

function logExport(req: Request, dataset: string, format: 'csv' | 'json', count: number): void {
  recordOwnerAuditLog({
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    action: 'data_exported',
    resourceType: 'security',
    resourceId: dataset,
    details: `Exported ${count} record(s) from ${dataset} as ${format.toUpperCase()}.`,
    outcome: 'success',
  });
  recordSecurityEvent({
    type: 'data_exported',
    severity: 'info',
    actorUid: req.authUser!.uid,
    actorEmail: req.authUser!.email,
    message: `Exported ${dataset} (${count} rows, ${format.toUpperCase()}).`,
    route: `/api/owner/export/${dataset}`,
  });
}

ownerRouter.get('/export/users', (req: Request, res: Response) => {
  const format = parseExportFormat(req);
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
  let users = getDirectoryUsers();
  if (statusFilter === 'active' || statusFilter === 'suspended' || statusFilter === 'deleted') {
    users = users.filter((u) => u.status === statusFilter);
  } else if (statusFilter === 'owners') {
    users = users.filter((u) => u.isPlatformOwner);
  }

  const headers = [
    'UID',
    'Email',
    'Display Name',
    'Email Verified',
    'Platform Owner',
    'Status',
    'Risk Flag',
    'Workspaces',
    'AI Requests (Total)',
    'AI Requests (24h)',
    'Daily AI Limit',
    'Total Tokens',
    'Joined (ISO)',
    'Last Active (ISO)',
  ];
  const rows = users.map((u) => [
    u.uid,
    u.email,
    u.displayName,
    u.emailVerified ? 'yes' : 'no',
    u.isPlatformOwner ? 'yes' : 'no',
    u.status,
    u.riskFlag,
    u.workspaceCount,
    u.aiRequests,
    u.dailyAiRequestsUsed,
    u.dailyAiLimit ?? '',
    u.totalTokens,
    u.createdAt ? new Date(u.createdAt).toISOString() : '',
    u.lastActivityAt ? new Date(u.lastActivityAt).toISOString() : '',
  ]);
  logExport(req, 'users', format, users.length);
  sendExport(res, format, 'aigobuild-users', headers, rows, { exportedAt: new Date().toISOString(), users });
});

ownerRouter.get('/export/audit-logs', (req: Request, res: Response) => {
  const format = parseExportFormat(req);
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const outcome = typeof req.query.outcome === 'string' ? req.query.outcome : 'all';
  let logs = readStore().ownerAuditLogs;
  if (q) {
    logs = logs.filter(
      (l) =>
        l.actorEmail.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.resourceId.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
    );
  }
  if (outcome === 'success' || outcome === 'denied' || outcome === 'error') {
    logs = logs.filter((l) => l.outcome === outcome);
  }

  const headers = ['ID', 'Timestamp (ISO)', 'Action', 'Actor Email', 'Actor UID', 'Resource Type', 'Resource ID', 'Outcome', 'Details'];
  const rows = logs.map((l) => [
    l.id,
    new Date(l.createdAt).toISOString(),
    l.action,
    l.actorEmail,
    l.actorUid,
    l.resourceType,
    l.resourceId,
    l.outcome,
    l.details,
  ]);
  logExport(req, 'audit-logs', format, logs.length);
  sendExport(res, format, 'aigobuild-audit-logs', headers, rows, { exportedAt: new Date().toISOString(), logs });
});

ownerRouter.get('/export/ai-usage', (req: Request, res: Response) => {
  const format = parseExportFormat(req);
  const range = parseRange(req);
  const events = filterByDateRange(
    readStore().usageEvents.filter((e) => e.kind === 'ai_request' || e.kind === 'build'),
    range
  );
  const headers = [
    'ID',
    'Timestamp (ISO)',
    'Owner UID',
    'Workspace ID',
    'Project',
    'Kind',
    'Mode',
    'Model',
    'Status',
    'Input Tokens',
    'Output Tokens',
    'Duration (ms)',
    'Error Message',
  ];
  const rows = events.map((e) => [
    e.id,
    new Date(e.createdAt).toISOString(),
    e.ownerUid,
    e.workspaceId,
    e.projectName,
    e.kind,
    e.mode ?? '',
    e.model ?? '',
    e.status,
    e.inputTokens,
    e.outputTokens,
    e.durationMs,
    e.errorMessage ?? '',
  ]);
  logExport(req, 'ai-usage', format, events.length);
  sendExport(res, format, `aigobuild-ai-usage-${range}`, headers, rows, {
    exportedAt: new Date().toISOString(),
    range,
    events,
  });
});

ownerRouter.get('/export/security', (req: Request, res: Response) => {
  const format = parseExportFormat(req);
  const events = readStore().securityEvents;
  const headers = ['ID', 'Timestamp (ISO)', 'Severity', 'Type', 'Actor Email', 'Actor UID', 'Route', 'Message'];
  const rows = events.map((e) => [
    e.id,
    new Date(e.createdAt).toISOString(),
    e.severity,
    e.type,
    e.actorEmail,
    e.actorUid,
    e.route,
    e.message,
  ]);
  logExport(req, 'security', format, events.length);
  sendExport(res, format, 'aigobuild-security-events', headers, rows, {
    exportedAt: new Date().toISOString(),
    events,
  });
});

ownerRouter.get('/export/diagnostics', (req: Request, res: Response) => {
  const store = readStore();
  const mem = process.memoryUsage();
  const insightsInput = buildInsightsInput();
  const report = {
    generatedAt: new Date().toISOString(),
    platform: 'AigoBuild',
    runtime: {
      nodeVersion: process.version,
      os: os.platform(),
      uptimeSeconds: Math.round(process.uptime()),
      rssBytes: mem.rss,
      heapUsedBytes: mem.heapUsed,
      heapTotalBytes: mem.heapTotal,
    },
    counts: {
      knownUsers: store.knownUsers.length,
      workspaces: store.workspaces.length,
      connectors: store.connectors.length,
      customConnectors: (store.customConnectors ?? []).length,
      usageEvents: store.usageEvents.length,
      deployments: store.deployments.length,
      auditLogs: store.ownerAuditLogs.length,
      securityEvents: store.securityEvents.length,
    },
    configurationFlags: {
      persistentEncryption: insightsInput.persistentEncryption,
      geminiConfigured: insightsInput.geminiConfigured,
      openaiConfigured: insightsInput.openaiConfigured,
      anthropicConfigured: insightsInput.anthropicConfigured,
      supabaseAdminConnected: insightsInput.supabaseAdminConnected,
      stripeConnected: insightsInput.stripeConnected,
      firestoreRulesReady: insightsInput.firestoreRulesReady,
      supabaseMigrationReady: insightsInput.supabaseMigrationReady,
    },
    settings: {
      maintenanceMode: store.platformSettings.maintenanceMode,
      allowNewSignups: store.platformSettings.allowNewSignups,
      features: store.platformSettings.features,
      announcementEnabled: store.platformSettings.announcement.enabled,
      announcementTarget: store.platformSettings.announcement.target,
      announcementSeverity: store.platformSettings.announcement.severity,
    },
    readiness: computePlatformReadiness(insightsInput),
    anomalies: detectAnomalies(insightsInput),
    recommendations: buildRecommendations(insightsInput),
  };

  logExport(req, 'diagnostics', 'json', 1);
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="aigobuild-diagnostics-${stamp}.json"`);
  res.send(JSON.stringify(report, null, 2));
});

ownerRouter.get('/export/readiness', (req: Request, res: Response) => {
  const now = Date.now();
  const insightsInput = buildInsightsInput(now);
  const userHealth = computeUserHealthScores(insightsInput);
  const report = {
    generatedAt: new Date(now).toISOString(),
    platform: 'AigoBuild',
    readiness: computePlatformReadiness(insightsInput),
    anomalies: detectAnomalies(insightsInput),
    recommendations: buildRecommendations(insightsInput),
    aiReliability: computeAiReliabilityMetrics(insightsInput.usageEvents, now),
    quotaSummary: computeQuotaSummary(insightsInput),
    userHealthSummary: userHealth.summary,
    userHealth: userHealth.rows,
  };

  logExport(req, 'readiness', 'json', report.recommendations.length);
  const stamp = new Date(now).toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="aigobuild-readiness-report-${stamp}.json"`);
  res.send(JSON.stringify(report, null, 2));
});

// =========================================================================
// 12. STAFF ROLES & PERMISSIONS
// =========================================================================
const StaffRoleSchema = z.enum(['admin', 'support', 'finance', 'analyst']);
const AssignRoleSchema = z.object({
  email: z.string().trim().email().max(180),
  displayName: z.string().trim().max(120).optional(),
  role: StaffRoleSchema,
  note: z.string().trim().max(240).optional(),
});
const UpdateRolePermissionsSchema = z.object({
  permissions: z.array(z.enum(STAFF_PERMISSION_KEYS)).max(32),
});

ownerRouter.get('/roles', (_req: Request, res: Response) => {
  const store = readStore();
  res.json({
    ownerAllowlist: [...OWNER_ALLOWLIST],
    permissionKeys: [...STAFF_PERMISSION_KEYS],
    permissions: store.rolePermissions ?? defaultRolePermissions(),
    assignments: [...(store.roleAssignments ?? [])].sort((a, b) => b.assignedAt - a.assignedAt),
  });
});

ownerRouter.post('/roles/assignments', (req: Request, res: Response) => {
  const parsed = AssignRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and staff role are required.' });
    return;
  }
  const email = normalizeEmail(parsed.data.email);
  if (isEmailInOwnerAllowlist(email)) {
    res.status(400).json({ error: 'Primary platform owners already hold full immutable owner access.' });
    return;
  }
  const now = Date.now();
  const record = mutateStore((s) => {
    const existing = (s.roleAssignments ?? []).find((r) => r.email === email);
    if (existing) {
      existing.role = parsed.data.role;
      existing.displayName = parsed.data.displayName || existing.displayName;
      existing.note = parsed.data.note ?? existing.note;
      existing.assignedBy = req.authUser?.email ?? 'owner';
      existing.assignedAt = now;
      return existing;
    }
    const created = {
      id: newId('role'),
      email,
      displayName: parsed.data.displayName || email.split('@')[0] || 'Staff Member',
      role: parsed.data.role,
      note: parsed.data.note ?? '',
      assignedBy: req.authUser?.email ?? 'owner',
      assignedAt: now,
    };
    s.roleAssignments.push(created);
    return created;
  });
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: 'staff_role_assigned',
    resourceType: 'role',
    resourceId: record.id,
    details: `${email} assigned role "${record.role}"${record.note ? ` · ${record.note}` : ''}`,
    outcome: 'success',
  });
  res.status(201).json({ ok: true, assignment: record });
});

ownerRouter.delete('/roles/assignments/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  let removedEmail: string | null = null;
  mutateStore((s) => {
    const idx = (s.roleAssignments ?? []).findIndex((r) => r.id === id);
    if (idx !== -1) {
      removedEmail = s.roleAssignments[idx].email;
      s.roleAssignments.splice(idx, 1);
    }
  });
  if (!removedEmail) {
    res.status(404).json({ error: 'Role assignment not found.' });
    return;
  }
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: 'staff_role_revoked',
    resourceType: 'role',
    resourceId: id,
    details: `Revoked delegated staff role for ${removedEmail}`,
    outcome: 'success',
  });
  res.json({ ok: true });
});

ownerRouter.patch('/roles/permissions/:role', (req: Request, res: Response) => {
  const roleParam = String(req.params.role || '').trim() as PlatformStaffRoleId;
  if (roleParam === 'owner') {
    res.status(400).json({ error: 'Owner permissions are immutable and always include all capabilities.' });
    return;
  }
  if (!['admin', 'support', 'finance', 'analyst'].includes(roleParam)) {
    res.status(404).json({ error: 'Unknown staff role.' });
    return;
  }
  const parsed = UpdateRolePermissionsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid permissions payload.' });
    return;
  }
  const uniquePerms = [...new Set(parsed.data.permissions)] as StaffPermissionKey[];
  mutateStore((s) => {
    if (!s.rolePermissions) s.rolePermissions = defaultRolePermissions();
    s.rolePermissions[roleParam] = uniquePerms;
    s.rolePermissions.owner = [...STAFF_PERMISSION_KEYS];
  });
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: 'role_permissions_updated',
    resourceType: 'role',
    resourceId: roleParam,
    details: `Updated ${roleParam} permissions (${uniquePerms.length} enabled)`,
    outcome: 'success',
  });
  res.json({ ok: true, role: roleParam, permissions: uniquePerms });
});

// =========================================================================
// 13. PLATFORM API KEYS (SHA-256 hashed at rest, plaintext returned ONCE)
// =========================================================================
const ALLOWED_API_SCOPES = [
  'projects:read',
  'projects:write',
  'deployments:read',
  'usage:read',
  'billing:read',
  'webhooks:manage',
] as const;

const CreateApiKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
  scopes: z.array(z.enum(ALLOWED_API_SCOPES)).min(1).max(10),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
});

ownerRouter.get('/api-keys', (_req: Request, res: Response) => {
  const store = readStore();
  const keys = [...(store.platformApiKeys ?? [])]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      scopes: k.scopes,
      createdBy: k.createdBy,
      createdAt: k.createdAt,
      expiresAt: k.expiresAt,
      lastUsedAt: k.lastUsedAt,
      revokedAt: k.revokedAt,
      revokedBy: k.revokedBy,
    }));
  res.json({ keys, allowedScopes: [...ALLOWED_API_SCOPES] });
});

ownerRouter.post('/api-keys', (req: Request, res: Response) => {
  const parsed = CreateApiKeySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a key name and at least one scope.' });
    return;
  }
  const rawSecret = `aigo_live_${crypto.randomBytes(24).toString('base64url')}`;
  const keyHash = crypto.createHash('sha256').update(rawSecret).digest('hex');
  const prefix = `${rawSecret.slice(0, 14)}…${rawSecret.slice(-4)}`;
  const now = Date.now();
  const expiresAt =
    typeof parsed.data.expiresInDays === 'number'
      ? now + parsed.data.expiresInDays * 24 * 60 * 60 * 1000
      : null;

  const created = mutateStore((s) => {
    const rec = {
      id: newId('key'),
      name: parsed.data.name,
      prefix,
      keyHash,
      scopes: [...new Set(parsed.data.scopes)],
      createdBy: req.authUser?.email ?? 'owner',
      createdAt: now,
      expiresAt,
      lastUsedAt: null,
      revokedAt: null,
      revokedBy: null,
    };
    s.platformApiKeys.push(rec);
    return rec;
  });
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: 'api_key_created',
    resourceType: 'api_key',
    resourceId: created.id,
    details: `Created API key "${created.name}" (${created.prefix}) scopes: ${created.scopes.join(', ')}`,
    outcome: 'success',
  });
  res.status(201).json({
    ok: true,
    plainTextKey: rawSecret,
    key: {
      id: created.id,
      name: created.name,
      prefix: created.prefix,
      scopes: created.scopes,
      createdBy: created.createdBy,
      createdAt: created.createdAt,
      expiresAt: created.expiresAt,
      lastUsedAt: null,
      revokedAt: null,
      revokedBy: null,
    },
  });
});

ownerRouter.post('/api-keys/:id/revoke', (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  let foundName: string | null = null;
  mutateStore((s) => {
    const k = (s.platformApiKeys ?? []).find((x) => x.id === id);
    if (k && !k.revokedAt) {
      k.revokedAt = Date.now();
      k.revokedBy = req.authUser?.email ?? 'owner';
      foundName = k.name;
    }
  });
  if (!foundName) {
    res.status(404).json({ error: 'Active API key not found.' });
    return;
  }
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: 'api_key_revoked',
    resourceType: 'api_key',
    resourceId: id,
    details: `Revoked API key "${foundName}"${reason ? ` · ${reason}` : ''}`,
    outcome: 'success',
  });
  res.json({ ok: true });
});

// =========================================================================
// 14. OUTGOING WEBHOOKS (SSRF-validated HTTPS endpoints + encrypted secret)
// =========================================================================
const WEBHOOK_EVENT_TYPES = [
  'build.completed',
  'build.failed',
  'deployment.succeeded',
  'deployment.failed',
  'subscription.updated',
  'payment.succeeded',
  'payment.failed',
  'user.created',
  'security.alert',
] as const;

const CreateWebhookSchema = z.object({
  name: z.string().trim().min(2).max(80),
  url: z.string().trim().url().max(400),
  events: z.array(z.enum(WEBHOOK_EVENT_TYPES)).min(1).max(16),
});

ownerRouter.get('/webhooks', (_req: Request, res: Response) => {
  const store = readStore();
  const endpoints = [...(store.webhookEndpoints ?? [])]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((e) => ({
      id: e.id,
      name: e.name,
      url: e.url,
      events: e.events,
      signingSecretHint: e.signingSecretHint,
      enabled: e.enabled,
      createdBy: e.createdBy,
      createdAt: e.createdAt,
      lastDeliveryAt: e.lastDeliveryAt,
      lastStatus: e.lastStatus,
    }));
  const deliveries = [...(store.webhookDeliveries ?? [])]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 50);
  res.json({ endpoints, deliveries, availableEvents: [...WEBHOOK_EVENT_TYPES] });
});

ownerRouter.post('/webhooks', (req: Request, res: Response) => {
  const parsed = CreateWebhookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a name, valid HTTPS URL, and at least one event.' });
    return;
  }
  const safeUrl = validatePublicHttpsUrl(parsed.data.url);
  if (!safeUrl) {
    res.status(400).json({ error: 'Webhook URL must be a public https:// endpoint (localhost and private IPs are blocked).' });
    return;
  }
  const rawSigningSecret = `whsec_${crypto.randomBytes(24).toString('base64url')}`;
  const signingSecretHint = `${rawSigningSecret.slice(0, 10)}…${rawSigningSecret.slice(-4)}`;
  const encryptedSigningSecret = encryptJsonObject({ secret: rawSigningSecret });
  const now = Date.now();

  const created = mutateStore((s) => {
    const rec = {
      id: newId('wh'),
      name: parsed.data.name,
      url: safeUrl,
      events: [...new Set(parsed.data.events)],
      signingSecretHint,
      encryptedSigningSecret,
      enabled: true,
      createdBy: req.authUser?.email ?? 'owner',
      createdAt: now,
      lastDeliveryAt: null,
      lastStatus: null,
    };
    s.webhookEndpoints.push(rec);
    return rec;
  });
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: 'webhook_created',
    resourceType: 'webhook',
    resourceId: created.id,
    details: `Registered webhook "${created.name}" (${created.url})`,
    outcome: 'success',
  });
  res.status(201).json({
    ok: true,
    signingSecret: rawSigningSecret,
    endpoint: {
      id: created.id,
      name: created.name,
      url: created.url,
      events: created.events,
      signingSecretHint: created.signingSecretHint,
      enabled: created.enabled,
      createdBy: created.createdBy,
      createdAt: created.createdAt,
      lastDeliveryAt: null,
      lastStatus: null,
    },
  });
});

ownerRouter.patch('/webhooks/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const enabled = typeof req.body?.enabled === 'boolean' ? req.body.enabled : null;
  if (enabled === null) {
    res.status(400).json({ error: 'enabled boolean is required.' });
    return;
  }
  let updatedName: string | null = null;
  mutateStore((s) => {
    const ep = (s.webhookEndpoints ?? []).find((w) => w.id === id);
    if (ep) {
      ep.enabled = enabled;
      updatedName = ep.name;
    }
  });
  if (!updatedName) {
    res.status(404).json({ error: 'Webhook endpoint not found.' });
    return;
  }
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: enabled ? 'webhook_enabled' : 'webhook_disabled',
    resourceType: 'webhook',
    resourceId: id,
    details: `Webhook "${updatedName}" ${enabled ? 'enabled' : 'disabled'}`,
    outcome: 'success',
  });
  res.json({ ok: true });
});

ownerRouter.delete('/webhooks/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  let deletedName: string | null = null;
  mutateStore((s) => {
    const idx = (s.webhookEndpoints ?? []).findIndex((w) => w.id === id);
    if (idx !== -1) {
      deletedName = s.webhookEndpoints[idx].name;
      s.webhookEndpoints.splice(idx, 1);
    }
  });
  if (!deletedName) {
    res.status(404).json({ error: 'Webhook endpoint not found.' });
    return;
  }
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: 'webhook_deleted',
    resourceType: 'webhook',
    resourceId: id,
    details: `Deleted webhook "${deletedName}"`,
    outcome: 'success',
  });
  res.json({ ok: true });
});

// =========================================================================
// 15. SUPPORT CASES & SYSTEM INCIDENTS
// =========================================================================
const CreateCaseSchema = z.object({
  userEmail: z.string().trim().email().max(180),
  subject: z.string().trim().min(3).max(160),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  internalNote: z.string().trim().max(1000).optional(),
  assignee: z.string().trim().max(120).optional(),
});
const UpdateCaseSchema = z.object({
  status: z.enum(['open', 'investigating', 'waiting', 'resolved']).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  assignee: z.string().trim().max(120).optional(),
  internalNote: z.string().trim().max(1000).optional(),
});
const CreateIncidentSchema = z.object({
  title: z.string().trim().min(3).max(160),
  severity: z.enum(['minor', 'major', 'critical']).default('minor'),
  affectedService: z.string().trim().min(2).max(80),
  summary: z.string().trim().max(1000).optional(),
});
const UpdateIncidentSchema = z.object({
  status: z.enum(['investigating', 'identified', 'monitoring', 'resolved']),
  summary: z.string().trim().max(1000).optional(),
});

ownerRouter.get('/support', (_req: Request, res: Response) => {
  const store = readStore();
  res.json({
    cases: [...(store.supportCases ?? [])].sort((a, b) => b.updatedAt - a.updatedAt),
    incidents: [...(store.systemIncidents ?? [])].sort((a, b) => b.createdAt - a.createdAt),
  });
});

ownerRouter.post('/support/cases', (req: Request, res: Response) => {
  const parsed = CreateCaseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid customer email and subject are required.' });
    return;
  }
  const now = Date.now();
  const created = mutateStore((s) => {
    const rec = {
      id: newId('case'),
      userEmail: normalizeEmail(parsed.data.userEmail),
      subject: parsed.data.subject,
      priority: parsed.data.priority,
      status: 'open' as const,
      assignee: parsed.data.assignee ?? '',
      internalNote: parsed.data.internalNote ?? '',
      createdBy: req.authUser?.email ?? 'owner',
      createdAt: now,
      updatedAt: now,
    };
    s.supportCases.push(rec);
    return rec;
  });
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: 'support_case_created',
    resourceType: 'support',
    resourceId: created.id,
    details: `Opened case for ${created.userEmail}: "${created.subject}" (${created.priority})`,
    outcome: 'success',
  });
  res.status(201).json({ ok: true, caseRecord: created });
});

ownerRouter.patch('/support/cases/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const parsed = UpdateCaseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid case update payload.' });
    return;
  }
  const updated = mutateStore((s) => {
    const rec = (s.supportCases ?? []).find((c) => c.id === id);
    if (!rec) return null;
    if (parsed.data.status) rec.status = parsed.data.status;
    if (parsed.data.priority) rec.priority = parsed.data.priority;
    if (parsed.data.assignee !== undefined) rec.assignee = parsed.data.assignee;
    if (parsed.data.internalNote !== undefined) rec.internalNote = parsed.data.internalNote;
    rec.updatedAt = Date.now();
    return rec;
  });
  if (!updated) {
    res.status(404).json({ error: 'Support case not found.' });
    return;
  }
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: 'support_case_updated',
    resourceType: 'support',
    resourceId: id,
    details: `Case "${updated.subject}" updated to status "${updated.status}"`,
    outcome: 'success',
  });
  res.json({ ok: true, caseRecord: updated });
});

ownerRouter.post('/support/incidents', (req: Request, res: Response) => {
  const parsed = CreateIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Incident title and affected service are required.' });
    return;
  }
  const now = Date.now();
  const created = mutateStore((s) => {
    const rec = {
      id: newId('inc'),
      title: parsed.data.title,
      severity: parsed.data.severity,
      status: 'investigating' as const,
      affectedService: parsed.data.affectedService,
      summary: parsed.data.summary ?? '',
      createdBy: req.authUser?.email ?? 'owner',
      createdAt: now,
      resolvedAt: null,
    };
    s.systemIncidents.push(rec);
    return rec;
  });
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: 'incident_declared',
    resourceType: 'support',
    resourceId: created.id,
    details: `Declared ${created.severity} incident "${created.title}" (${created.affectedService})`,
    outcome: 'success',
  });
  res.status(201).json({ ok: true, incident: created });
});

ownerRouter.patch('/support/incidents/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const parsed = UpdateIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid incident update payload.' });
    return;
  }
  const updated = mutateStore((s) => {
    const rec = (s.systemIncidents ?? []).find((i) => i.id === id);
    if (!rec) return null;
    rec.status = parsed.data.status;
    if (parsed.data.summary !== undefined) rec.summary = parsed.data.summary;
    rec.resolvedAt = parsed.data.status === 'resolved' ? Date.now() : null;
    return rec;
  });
  if (!updated) {
    res.status(404).json({ error: 'Incident not found.' });
    return;
  }
  recordOwnerAuditLog({
    actorUid: req.authUser?.uid ?? 'owner',
    actorEmail: req.authUser?.email ?? 'owner',
    action: updated.status === 'resolved' ? 'incident_resolved' : 'incident_updated',
    resourceType: 'support',
    resourceId: id,
    details: `Incident "${updated.title}" set to "${updated.status}"`,
    outcome: 'success',
  });
  res.json({ ok: true, incident: updated });
});


