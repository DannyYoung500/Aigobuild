import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
}

const DATA_DIR = path.resolve(__dirname, '..', 'data');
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
  };
}

let memoryStore: ServerStoreData | null = null;

function ensureLoaded(): ServerStoreData {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<ServerStoreData>;
      memoryStore = {
        ...emptyStore(),
        ...raw,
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
