import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  defaultBillingSettings,
  defaultProviderSettings,
  emptyBillingState,
  type BillingStoreState,
} from './billingEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type WorkspaceRole = 'owner' | 'admin' | 'editor' | 'viewer';

export const ROLE_RANK: Record<WorkspaceRole, number> = {
  viewer: 1,
  editor: 2,
  admin: 3,
  owner: 4,
};

export function hasMinRole(role: WorkspaceRole | null, required: WorkspaceRole): boolean {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[required];
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceMember {
  workspaceId: string;
  uid: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  joinedAt: number;
}

export interface WorkspaceInvitation {
  id: string;
  workspaceId: string;
  email: string;
  role: Exclude<WorkspaceRole, 'owner'>;
  invitedBy: string;
  invitedByEmail: string;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt: number;
}

export interface ProjectAccessRule {
  workspaceId: string;
  projectId: string;
  projectName: string;
  minRole: WorkspaceRole;
  updatedAt: number;
}

export interface CollaborationEvent {
  id: string;
  workspaceId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  createdAt: number;
}

export type ConnectorStatus = 'connected' | 'error' | 'expired' | 'disconnected';
export type ConnectorScopeType = 'workspace' | 'project' | 'end_user';

export interface StoredConnector {
  id: string;
  workspaceId: string;
  provider: string;
  label: string;
  accountLabel?: string;
  status: ConnectorStatus;
  scopeType?: ConnectorScopeType;
  projectIds?: string[];
  scopes: string[];
  encryptedPayload: string;
  hint: string;
  accountInfo: Record<string, string>;
  useInAiBuilder: boolean;
  lastVerifiedAt: number | null;
  lastError: string | null;
  expiresAt: number | null;
  createdBy: string;
  updatedAt: number;
}

export type CustomConnectorKind = 'rest' | 'mcp';
export type CustomConnectorAuthMethod = 'none' | 'bearer' | 'api_key' | 'basic';

export interface CustomConnector {
  id: string;
  workspaceId: string;
  name: string;
  kind: CustomConnectorKind;
  endpoint: string;
  authMethod: CustomConnectorAuthMethod;
  headerName?: string;
  encryptedSecret: string;
  hint: string;
  tools: string[];
  scopes: string[];
  enabled: boolean;
  projectIds: string[];
  status: ConnectorStatus;
  lastVerifiedAt: number | null;
  lastError: string | null;
  createdBy: string;
  updatedAt: number;
}

export interface UsageEvent {
  id: string;
  ownerUid: string;
  workspaceId: string;
  projectId: string;
  projectName: string;
  kind: 'ai_request' | 'build' | 'deployment' | 'database_op';
  mode?: 'plan' | 'build';
  model?: string;
  inputTokens: number;
  outputTokens: number;
  status: 'success' | 'error';
  errorMessage?: string;
  durationMs: number;
  createdAt: number;
}

export interface RecordedDeployment {
  id: string;
  workspaceId: string;
  projectId: string;
  projectName: string;
  provider: 'vercel' | 'github';
  providerDeploymentId: string;
  url: string | null;
  status: string;
  errorMessage?: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface KnownUserRecord {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  firstSeenAt: number;
  lastSeenAt: number;
}

export type UserRiskFlag = 'normal' | 'trusted' | 'watch' | 'restricted';

export interface UserAccountControl {
  uid: string;
  email: string;
  status: 'active' | 'suspended' | 'deleted';
  reason: string;
  dailyAiLimit?: number | null;
  riskFlag?: UserRiskFlag;
  ownerNotes?: string;
  updatedBy: string;
  updatedAt: number;
}

export interface OwnerAuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  resourceType:
    | 'user'
    | 'workspace'
    | 'project'
    | 'setting'
    | 'security'
    | 'owner_access'
    | 'billing'
    | 'integration'
    | 'platform_template'
    | 'role'
    | 'api_key'
    | 'webhook'
    | 'support';
  resourceId: string;
  details: string;
  outcome: 'success' | 'denied' | 'error';
  createdAt: number;
}

export interface SecurityEvent {
  id: string;
  type:
    | 'owner_access_granted'
    | 'owner_access_denied'
    | 'unverified_owner_attempt'
    | 'account_suspended'
    | 'account_restored'
    | 'account_deleted'
    | 'settings_updated'
    | 'maintenance_toggled'
    | 'announcement_updated'
    | 'data_exported'
    | 'quota_updated';
  severity: 'info' | 'warning' | 'critical';
  actorUid: string;
  actorEmail: string;
  message: string;
  route: string;
  createdAt: number;
}

export interface PlatformFeatureFlags {
  aiBuild: boolean;
  mcpTools: boolean;
  githubSync: boolean;
  vercelDeploy: boolean;
  customConnectors: boolean;
  templateGallery: boolean;
}

export interface PlatformAnnouncement {
  enabled: boolean;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  target: 'all' | 'owners_only';
  updatedBy: string | null;
  updatedAt: number;
}

export interface PlatformSettings {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  allowNewSignups: boolean;
  announcement: PlatformAnnouncement;
  features: PlatformFeatureFlags;
  updatedBy: string | null;
  updatedAt: number;
}

export function defaultPlatformSettings(): PlatformSettings {
  return {
    maintenanceMode: false,
    maintenanceMessage: 'AigoBuild is currently undergoing scheduled maintenance. Please check back shortly.',
    allowNewSignups: true,
    announcement: {
      enabled: false,
      severity: 'info',
      message: '',
      target: 'all',
      updatedBy: null,
      updatedAt: 0,
    },
    features: {
      aiBuild: true,
      mcpTools: true,
      githubSync: true,
      vercelDeploy: true,
      customConnectors: true,
      templateGallery: true,
    },
    updatedBy: null,
    updatedAt: 0,
  };
}

export interface PlatformTemplateRecord {
  id: string;
  slug: string;
  name: string;
  category:
    | 'Business Websites'
    | 'SaaS'
    | 'Dashboards'
    | 'Commerce'
    | 'Marketing'
    | 'Blogs'
    | 'Admin Panels'
    | 'Telegram Mini Apps'
    | 'Social Platforms'
    | 'Developer Tools'
    | 'Portfolios';
  stack: string;
  description: string;
  promptHint: string;
  imageUrl?: string;
  schematic: 'grid' | 'split' | 'columns' | 'editorial' | 'console' | 'catalog';
  files: Array<{ path: string; content: string }>;
  published: boolean;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export type PlatformStaffRoleId = 'owner' | 'admin' | 'support' | 'finance' | 'analyst';

export const STAFF_PERMISSION_KEYS = [
  'overview.read',
  'users.read',
  'users.manage',
  'billing.read',
  'billing.manage',
  'credits.adjust',
  'integrations.manage',
  'ai.manage',
  'api_keys.manage',
  'security.read',
  'audit.read',
  'support.manage',
  'settings.manage',
] as const;

export type StaffPermissionKey = (typeof STAFF_PERMISSION_KEYS)[number];

export interface PlatformRoleAssignment {
  id: string;
  email: string;
  displayName: string;
  role: Exclude<PlatformStaffRoleId, 'owner'>;
  note: string;
  assignedBy: string;
  assignedAt: number;
}

export interface PlatformApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  keyHash: string;
  scopes: string[];
  createdBy: string;
  createdAt: number;
  expiresAt: number | null;
  lastUsedAt: number | null;
  revokedAt: number | null;
  revokedBy: string | null;
}

export interface PlatformWebhookEndpoint {
  id: string;
  name: string;
  url: string;
  events: string[];
  signingSecretHint: string;
  encryptedSigningSecret: string;
  enabled: boolean;
  createdBy: string;
  createdAt: number;
  lastDeliveryAt: number | null;
  lastStatus: string | null;
}

export interface PlatformWebhookDelivery {
  id: string;
  endpointId: string;
  event: string;
  statusCode: number | null;
  outcome: 'delivered' | 'failed';
  detail: string;
  createdAt: number;
}

export interface SupportCaseRecord {
  id: string;
  userEmail: string;
  subject: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'investigating' | 'waiting' | 'resolved';
  assignee: string;
  internalNote: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface SystemIncidentRecord {
  id: string;
  title: string;
  severity: 'minor' | 'major' | 'critical';
  status: 'investigating' | 'identified' | 'monitoring' | 'resolved';
  affectedService: string;
  summary: string;
  createdBy: string;
  createdAt: number;
  resolvedAt: number | null;
}

export function defaultRolePermissions(): Record<PlatformStaffRoleId, StaffPermissionKey[]> {
  return {
    owner: [...STAFF_PERMISSION_KEYS],
    admin: [
      'overview.read',
      'users.read',
      'users.manage',
      'billing.read',
      'integrations.manage',
      'ai.manage',
      'security.read',
      'audit.read',
      'support.manage',
      'settings.manage',
    ],
    support: ['overview.read', 'users.read', 'support.manage', 'audit.read'],
    finance: ['overview.read', 'users.read', 'billing.read', 'billing.manage', 'credits.adjust', 'audit.read'],
    analyst: ['overview.read', 'users.read', 'billing.read', 'security.read', 'audit.read'],
  };
}

export interface ServerStoreData {
  workspaces: WorkspaceRecord[];
  members: WorkspaceMember[];
  invitations: WorkspaceInvitation[];
  projectAccess: ProjectAccessRule[];
  activity: CollaborationEvent[];
  connectors: StoredConnector[];
  customConnectors: CustomConnector[];
  usageEvents: UsageEvent[];
  deployments: RecordedDeployment[];
  knownUsers: KnownUserRecord[];
  userControls: UserAccountControl[];
  ownerAuditLogs: OwnerAuditLog[];
  securityEvents: SecurityEvent[];
  platformTemplates: PlatformTemplateRecord[];
  platformSettings: PlatformSettings;
  billing: BillingStoreState;
  disabledIntegrationProviders: string[];
  roleAssignments: PlatformRoleAssignment[];
  rolePermissions: Record<PlatformStaffRoleId, StaffPermissionKey[]>;
  platformApiKeys: PlatformApiKeyRecord[];
  webhookEndpoints: PlatformWebhookEndpoint[];
  webhookDeliveries: PlatformWebhookDelivery[];
  supportCases: SupportCaseRecord[];
  systemIncidents: SystemIncidentRecord[];
}

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'aigobuild-data')
  : path.resolve(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'aigobuild-store.json');

function emptyStore(): ServerStoreData {
  return {
    workspaces: [],
    members: [],
    invitations: [],
    projectAccess: [],
    activity: [],
    connectors: [],
    customConnectors: [],
    usageEvents: [],
    deployments: [],
    knownUsers: [],
    userControls: [],
    ownerAuditLogs: [],
    securityEvents: [],
    platformTemplates: [],
    platformSettings: defaultPlatformSettings(),
    billing: emptyBillingState(),
    disabledIntegrationProviders: [],
    roleAssignments: [],
    rolePermissions: defaultRolePermissions(),
    platformApiKeys: [],
    webhookEndpoints: [],
    webhookDeliveries: [],
    supportCases: [],
    systemIncidents: [],
  };
}

let memoryStore: ServerStoreData | null = null;

function ensureLoaded(): ServerStoreData {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<ServerStoreData>;
      const defaults = defaultPlatformSettings();
      memoryStore = {
        ...emptyStore(),
        ...raw,
        knownUsers: Array.isArray(raw.knownUsers) ? raw.knownUsers : [],
        userControls: Array.isArray(raw.userControls) ? raw.userControls : [],
        ownerAuditLogs: Array.isArray(raw.ownerAuditLogs) ? raw.ownerAuditLogs : [],
        securityEvents: Array.isArray(raw.securityEvents) ? raw.securityEvents : [],
        platformTemplates: Array.isArray(raw.platformTemplates) ? raw.platformTemplates : [],
        platformSettings: raw.platformSettings
          ? {
              ...defaults,
              ...raw.platformSettings,
              announcement: {
                ...defaults.announcement,
                ...(raw.platformSettings.announcement ?? {}),
              },
              features: {
                ...defaults.features,
                ...(raw.platformSettings.features ?? {}),
              },
            }
          : defaults,
        billing: raw.billing
          ? {
              ...emptyBillingState(),
              ...raw.billing,
              providerSettings:
                Array.isArray(raw.billing.providerSettings) && raw.billing.providerSettings.length > 0
                  ? raw.billing.providerSettings
                  : defaultProviderSettings(),
              settings: raw.billing.settings
                ? {
                    ...defaultBillingSettings(),
                    ...raw.billing.settings,
                    notifications: {
                      ...defaultBillingSettings().notifications,
                      ...(raw.billing.settings.notifications ?? {}),
                    },
                  }
                : defaultBillingSettings(),
            }
          : emptyBillingState(),
        disabledIntegrationProviders: Array.isArray(raw.disabledIntegrationProviders)
          ? raw.disabledIntegrationProviders
          : [],
        roleAssignments: Array.isArray(raw.roleAssignments) ? raw.roleAssignments : [],
        rolePermissions: raw.rolePermissions
          ? {
              ...defaultRolePermissions(),
              ...raw.rolePermissions,
              owner: [...STAFF_PERMISSION_KEYS],
            }
          : defaultRolePermissions(),
        platformApiKeys: Array.isArray(raw.platformApiKeys) ? raw.platformApiKeys : [],
        webhookEndpoints: Array.isArray(raw.webhookEndpoints) ? raw.webhookEndpoints : [],
        webhookDeliveries: Array.isArray(raw.webhookDeliveries) ? raw.webhookDeliveries : [],
        supportCases: Array.isArray(raw.supportCases) ? raw.supportCases : [],
        systemIncidents: Array.isArray(raw.systemIncidents) ? raw.systemIncidents : [],
      };
      return memoryStore;
    }
  } catch (err) {
    console.error('Failed to read server store, initializing clean store:', err);
  }
  memoryStore = emptyStore();
  return memoryStore;
}

function persistStore(): void {
  const store = ensureLoaded();
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const tmp = `${STORE_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist server store:', err);
  }
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

export function readStore(): ServerStoreData {
  return ensureLoaded();
}

export function mutateStore<T>(fn: (store: ServerStoreData) => T): T {
  const store = ensureLoaded();
  const result = fn(store);
  persistStore();
  return result;
}

export function getMemberRole(workspaceId: string, uid: string): WorkspaceRole | null {
  const store = ensureLoaded();
  const m = store.members.find((row) => row.workspaceId === workspaceId && row.uid === uid);
  return m ? m.role : null;
}

export function ensurePersonalWorkspace(uid: string, email: string, displayName: string): WorkspaceRecord {
  const store = ensureLoaded();
  const existingMembership = store.members.find((m) => m.uid === uid);
  if (existingMembership) {
    const ws = store.workspaces.find((w) => w.id === existingMembership.workspaceId);
    if (ws) return ws;
  }

  return mutateStore((s) => {
    const now = Date.now();
    const id = newId('ws');
    const ws: WorkspaceRecord = {
      id,
      name: `${displayName.split(' ')[0] || 'Personal'} Workspace`,
      description: 'Default personal workspace for projects, integrations, and deployments.',
      ownerId: uid,
      createdAt: now,
      updatedAt: now,
    };
    s.workspaces.push(ws);
    s.members.push({
      workspaceId: id,
      uid,
      email,
      displayName,
      role: 'owner',
      joinedAt: now,
    });
    s.activity.unshift({
      id: newId('act'),
      workspaceId: id,
      actorUid: uid,
      actorEmail: email,
      action: 'created workspace',
      target: ws.name,
      createdAt: now,
    });
    return ws;
  });
}

export function recordActivity(
  workspaceId: string,
  actorUid: string,
  actorEmail: string,
  action: string,
  target: string
): void {
  mutateStore((s) => {
    s.activity.unshift({
      id: newId('act'),
      workspaceId,
      actorUid,
      actorEmail,
      action,
      target,
      createdAt: Date.now(),
    });
    if (s.activity.length > 500) {
      s.activity = s.activity.slice(0, 500);
    }
  });
}

export function recordUsageEvent(event: Omit<UsageEvent, 'id' | 'createdAt'>): UsageEvent {
  return mutateStore((s) => {
    const row: UsageEvent = {
      ...event,
      id: newId('use'),
      createdAt: Date.now(),
    };
    s.usageEvents.unshift(row);
    if (s.usageEvents.length > 2000) {
      s.usageEvents = s.usageEvents.slice(0, 2000);
    }
    return row;
  });
}

export function toPublicConnector(c: StoredConnector) {
  return {
    id: c.id,
    workspaceId: c.workspaceId,
    provider: c.provider,
    label: c.label,
    accountLabel: c.accountLabel,
    status: c.status,
    scopeType: c.scopeType ?? 'workspace',
    projectIds: Array.isArray(c.projectIds) ? c.projectIds : [],
    scopes: c.scopes,
    hint: c.hint,
    accountInfo: c.accountInfo,
    useInAiBuilder: c.useInAiBuilder,
    lastVerifiedAt: c.lastVerifiedAt,
    lastError: c.lastError,
    expiresAt: c.expiresAt,
    updatedAt: c.updatedAt,
  };
}

export function toPublicCustomConnector(c: CustomConnector) {
  return {
    id: c.id,
    workspaceId: c.workspaceId,
    name: c.name,
    kind: c.kind,
    endpoint: c.endpoint,
    authMethod: c.authMethod,
    headerName: c.headerName,
    hint: c.hint,
    tools: c.tools,
    scopes: c.scopes,
    enabled: c.enabled,
    projectIds: Array.isArray(c.projectIds) ? c.projectIds : [],
    status: c.status,
    lastVerifiedAt: c.lastVerifiedAt,
    lastError: c.lastError,
    updatedAt: c.updatedAt,
  };
}

export function upsertKnownUser(user: {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}): void {
  const now = Date.now();
  const store = ensureLoaded();
  const existing = store.knownUsers.find((u) => u.uid === user.uid);
  // Throttle disk writes to at most once every 5 minutes unless profile details changed
  if (
    existing &&
    existing.email === user.email &&
    existing.displayName === user.displayName &&
    existing.emailVerified === user.emailVerified &&
    now - existing.lastSeenAt < 5 * 60 * 1000
  ) {
    return;
  }
  mutateStore((s) => {
    const idx = s.knownUsers.findIndex((u) => u.uid === user.uid);
    if (idx >= 0) {
      s.knownUsers[idx] = {
        ...s.knownUsers[idx],
        email: user.email || s.knownUsers[idx].email,
        displayName: user.displayName || s.knownUsers[idx].displayName,
        emailVerified: user.emailVerified,
        lastSeenAt: now,
      };
    } else {
      s.knownUsers.unshift({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        emailVerified: user.emailVerified,
        firstSeenAt: now,
        lastSeenAt: now,
      });
    }
  });
}

export function getUserControl(uid: string): UserAccountControl | null {
  const store = ensureLoaded();
  return store.userControls.find((u) => u.uid === uid) ?? null;
}

export function isUserSuspended(uid: string): boolean {
  const ctrl = getUserControl(uid);
  return Boolean(ctrl && (ctrl.status === 'suspended' || ctrl.status === 'deleted'));
}

export function getUserDailyAiUsage(uid: string, nowMs = Date.now()): number {
  const store = ensureLoaded();
  const cutoff = nowMs - 24 * 60 * 60 * 1000;
  return store.usageEvents.filter(
    (e) => e.ownerUid === uid && (e.kind === 'ai_request' || e.kind === 'build') && e.createdAt >= cutoff
  ).length;
}

export function checkUserDailyAiQuota(
  uid: string,
  nowMs = Date.now()
): { allowed: boolean; used: number; limit: number | null } {
  const ctrl = getUserControl(uid);
  const limit =
    typeof ctrl?.dailyAiLimit === 'number' && ctrl.dailyAiLimit > 0 ? ctrl.dailyAiLimit : null;
  const used = getUserDailyAiUsage(uid, nowMs);
  if (limit === null) return { allowed: true, used, limit: null };
  return { allowed: used < limit, used, limit };
}

export function recordOwnerAuditLog(entry: Omit<OwnerAuditLog, 'id' | 'createdAt'>): OwnerAuditLog {
  return mutateStore((s) => {
    const row: OwnerAuditLog = {
      ...entry,
      id: newId('aud'),
      createdAt: Date.now(),
    };
    s.ownerAuditLogs.unshift(row);
    if (s.ownerAuditLogs.length > 2000) {
      s.ownerAuditLogs = s.ownerAuditLogs.slice(0, 2000);
    }
    return row;
  });
}

export function recordSecurityEvent(entry: Omit<SecurityEvent, 'id' | 'createdAt'>): SecurityEvent {
  return mutateStore((s) => {
    const row: SecurityEvent = {
      ...entry,
      id: newId('sec'),
      createdAt: Date.now(),
    };
    s.securityEvents.unshift(row);
    if (s.securityEvents.length > 1000) {
      s.securityEvents = s.securityEvents.slice(0, 1000);
    }
    return row;
  });
}
