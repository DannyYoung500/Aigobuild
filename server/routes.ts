import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from './auth.ts';
import { injectPublishedBadgeHtml } from './billingEngine.ts';
import { getUserEntitlementFlags } from './billingRoutes.ts';
import {
  decryptJsonObject,
  encryptJsonObject,
  isPersistentEncryptionConfigured,
} from './crypto.ts';
import { CONNECTOR_CATALOG, verifyProviderConnection } from './providers.ts';
import {
  ensurePersonalWorkspace,
  getMemberRole,
  hasMinRole,
  mutateStore,
  newId,
  readStore,
  recordActivity,
  recordUsageEvent,
  toPublicConnector,
  toPublicCustomConnector,
  type WorkspaceRole,
} from './store.ts';
import {
  ALLOWED_PG_TYPES,
  buildRlsPolicySql,
  buildSafeCreateTableSql,
  validateDomainName,
  validateEnvVarKey,
  validateGitHubRepo,
  validatePublicHttpsUrl,
  validateSqlIdentifier,
  validateSupabaseProjectUrl,
} from './validators.ts';

export const apiRouter = Router();

// --- Public status & catalog (zero secrets) ---
apiRouter.get('/platform/status', (_req: Request, res: Response) => {
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
  );
  const aiConfigured = groqConfigured || geminiConfigured;
  const settings = readStore().platformSettings;
  const publicAnnouncement =
    settings.announcement?.enabled && settings.announcement.target === 'all' && settings.announcement.message.trim()
      ? {
          severity: settings.announcement.severity,
          message: settings.announcement.message.trim(),
          updatedAt: settings.announcement.updatedAt,
        }
      : null;
  res.json({
    ok: true,
    aiConfigured,
    freeAutoConfigured: groqConfigured,
    model: groqConfigured ? 'auto' : 'gemini-helium',
    persistentEncryption: isPersistentEncryptionConfigured(),
    authProvider: 'supabase',
    maintenanceMode: settings.maintenanceMode,
    maintenanceMessage: settings.maintenanceMode ? settings.maintenanceMessage : '',
    allowNewSignups: settings.allowNewSignups,
    announcement: publicAnnouncement,
    features: settings.features,
  });
});

apiRouter.get('/connectors/catalog', (_req: Request, res: Response) => {
  const disabled = new Set(readStore().disabledIntegrationProviders ?? []);
  res.json({ catalog: CONNECTOR_CATALOG.filter((c) => !disabled.has(c.id)) });
});

// Helper: assert workspace membership + minimum role
function assertWorkspaceRole(
  req: Request,
  res: Response,
  workspaceId: string,
  minRole: WorkspaceRole
): WorkspaceRole | null {
  const user = req.authUser;
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  const role = getMemberRole(workspaceId, user.uid);
  if (!role) {
    res.status(403).json({ error: 'You do not have access to this workspace.' });
    return null;
  }
  if (!hasMinRole(role, minRole)) {
    res.status(403).json({
      error: `This action requires ${minRole} permission or higher. Your current role is ${role}.`,
    });
    return null;
  }
  return role;
}

function getWorkspaceConnectorSecrets(workspaceId: string, provider: string): Record<string, string> | null {
  const store = readStore();
  const row = store.connectors.find(
    (c) => c.workspaceId === workspaceId && c.provider === provider && c.status === 'connected'
  );
  if (!row) return null;
  return decryptJsonObject(row.encryptedPayload);
}

// =========================================================================
// WORKSPACES & COLLABORATION (RBAC enforced server-side)
// =========================================================================
const CreateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional().default(''),
});

apiRouter.get('/workspaces', requireAuth, (req: Request, res: Response) => {
  const user = req.authUser!;
  ensurePersonalWorkspace(user.uid, user.email, user.name);
  const store = readStore();
  const myMemberships = store.members.filter((m) => m.uid === user.uid);
  const workspaces = myMemberships
    .map((m) => {
      const ws = store.workspaces.find((w) => w.id === m.workspaceId);
      if (!ws) return null;
      const memberCount = store.members.filter((x) => x.workspaceId === ws.id).length;
      return { ...ws, role: m.role, memberCount };
    })
    .filter(Boolean);

  const pendingInvitesForMe = store.invitations.filter(
    (inv) =>
      inv.status === 'pending' &&
      user.email &&
      inv.email.toLowerCase() === user.email.toLowerCase()
  );

  res.json({ workspaces, pendingInvitesForMe });
});

apiRouter.post('/workspaces', requireAuth, (req: Request, res: Response) => {
  const parsed = CreateWorkspaceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a workspace name between 2 and 80 characters.' });
    return;
  }
  const user = req.authUser!;
  const created = mutateStore((s) => {
    const now = Date.now();
    const id = newId('ws');
    const ws = {
      id,
      name: parsed.data.name,
      description: parsed.data.description,
      ownerId: user.uid,
      createdAt: now,
      updatedAt: now,
    };
    s.workspaces.push(ws);
    s.members.push({
      workspaceId: id,
      uid: user.uid,
      email: user.email,
      displayName: user.name,
      role: 'owner' as WorkspaceRole,
      joinedAt: now,
    });
    s.activity.unshift({
      id: newId('act'),
      workspaceId: id,
      actorUid: user.uid,
      actorEmail: user.email,
      action: 'created workspace',
      target: ws.name,
      createdAt: now,
    });
    return ws;
  });
  res.status(201).json({ workspace: { ...created, role: 'owner', memberCount: 1 } });
});

apiRouter.get('/workspaces/:workspaceId', requireAuth, (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  const role = assertWorkspaceRole(req, res, workspaceId, 'viewer');
  if (!role) return;
  const store = readStore();
  const ws = store.workspaces.find((w) => w.id === workspaceId);
  if (!ws) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }
  const members = store.members.filter((m) => m.workspaceId === workspaceId);
  const invitations = store.invitations.filter(
    (inv) => inv.workspaceId === workspaceId && inv.status === 'pending'
  );
  const projectAccess = store.projectAccess.filter((p) => p.workspaceId === workspaceId);
  const activity = store.activity.filter((a) => a.workspaceId === workspaceId).slice(0, 60);
  res.json({ workspace: { ...ws, role }, members, invitations, projectAccess, activity });
});

apiRouter.patch('/workspaces/:workspaceId', requireAuth, (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const parsed = CreateWorkspaceSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid workspace update fields.' });
    return;
  }
  const updated = mutateStore((s) => {
    const ws = s.workspaces.find((w) => w.id === workspaceId);
    if (!ws) return null;
    if (parsed.data.name) ws.name = parsed.data.name;
    if (typeof parsed.data.description === 'string') ws.description = parsed.data.description;
    ws.updatedAt = Date.now();
    return ws;
  });
  if (!updated) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }
  recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'updated workspace', updated.name);
  res.json({ workspace: updated });
});

const InviteSchema = z.object({
  email: z.string().trim().email().max(160),
  role: z.enum(['admin', 'editor', 'viewer']),
});

apiRouter.post('/workspaces/:workspaceId/invites', requireAuth, (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const parsed = InviteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address and role (admin, editor, or viewer).' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const store = readStore();
  if (store.members.some((m) => m.workspaceId === workspaceId && m.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'That email already belongs to this workspace.' });
    return;
  }
  if (
    store.invitations.some(
      (inv) =>
        inv.workspaceId === workspaceId &&
        inv.status === 'pending' &&
        inv.email.toLowerCase() === email
    )
  ) {
    res.status(409).json({ error: 'A pending invitation already exists for that email.' });
    return;
  }

  const invite = mutateStore((s) => {
    const row = {
      id: newId('inv'),
      workspaceId,
      email,
      role: parsed.data.role,
      invitedBy: req.authUser!.uid,
      invitedByEmail: req.authUser!.email,
      status: 'pending' as const,
      createdAt: Date.now(),
    };
    s.invitations.unshift(row);
    return row;
  });
  recordActivity(
    workspaceId,
    req.authUser!.uid,
    req.authUser!.email,
    `invited ${email}`,
    `as ${parsed.data.role}`
  );
  res.status(201).json({ invitation: invite });
});

apiRouter.post('/workspaces/invites/:inviteId/accept', requireAuth, (req: Request, res: Response) => {
  const { inviteId } = req.params;
  const user = req.authUser!;
  const result = mutateStore((s) => {
    const inv = s.invitations.find((i) => i.id === inviteId);
    if (!inv || inv.status !== 'pending') {
      return { status: 404, error: 'Invitation not found or already used.' };
    }
    if (!user.email || inv.email.toLowerCase() !== user.email.toLowerCase()) {
      return { status: 403, error: 'This invitation belongs to a different email address.' };
    }
    inv.status = 'accepted';
    if (!s.members.some((m) => m.workspaceId === inv.workspaceId && m.uid === user.uid)) {
      s.members.push({
        workspaceId: inv.workspaceId,
        uid: user.uid,
        email: user.email,
        displayName: user.name,
        role: inv.role,
        joinedAt: Date.now(),
      });
    }
    return { status: 200, workspaceId: inv.workspaceId, role: inv.role };
  });
  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  recordActivity(result.workspaceId!, user.uid, user.email, 'accepted invitation', `as ${result.role}`);
  res.json({ ok: true, workspaceId: result.workspaceId });
});

apiRouter.delete('/workspaces/:workspaceId/invites/:inviteId', requireAuth, (req: Request, res: Response) => {
  const { workspaceId, inviteId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const revoked = mutateStore((s) => {
    const inv = s.invitations.find((i) => i.id === inviteId && i.workspaceId === workspaceId);
    if (!inv) return null;
    inv.status = 'revoked';
    return inv;
  });
  if (!revoked) {
    res.status(404).json({ error: 'Invitation not found.' });
    return;
  }
  recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'revoked invitation', revoked.email);
  res.json({ ok: true });
});

const RoleUpdateSchema = z.object({
  role: z.enum(['admin', 'editor', 'viewer']),
});

apiRouter.patch('/workspaces/:workspaceId/members/:memberUid', requireAuth, (req: Request, res: Response) => {
  const { workspaceId, memberUid } = req.params;
  const callerRole = assertWorkspaceRole(req, res, workspaceId, 'admin');
  if (!callerRole) return;
  const parsed = RoleUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select a valid role: admin, editor, or viewer.' });
    return;
  }
  const outcome = mutateStore((s) => {
    const target = s.members.find((m) => m.workspaceId === workspaceId && m.uid === memberUid);
    if (!target) return { status: 404, error: 'Member not found.' };
    if (target.role === 'owner' && callerRole !== 'owner') {
      return { status: 403, error: 'Only the workspace owner can modify an owner role.' };
    }
    if (target.role === 'owner') {
      return { status: 400, error: 'Workspace owner role cannot be demoted directly.' };
    }
    target.role = parsed.data.role;
    return { status: 200, member: target };
  });
  if ('error' in outcome) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  recordActivity(
    workspaceId,
    req.authUser!.uid,
    req.authUser!.email,
    `changed role for ${outcome.member!.email || memberUid}`,
    `to ${parsed.data.role}`
  );
  res.json({ member: outcome.member });
});

apiRouter.delete('/workspaces/:workspaceId/members/:memberUid', requireAuth, (req: Request, res: Response) => {
  const { workspaceId, memberUid } = req.params;
  const user = req.authUser!;
  const callerRole = getMemberRole(workspaceId, user.uid);
  if (!callerRole) {
    res.status(403).json({ error: 'You do not have access to this workspace.' });
    return;
  }
  const isSelf = memberUid === user.uid;
  if (!isSelf && !hasMinRole(callerRole, 'admin')) {
    res.status(403).json({ error: 'Only admins or owners can remove other members.' });
    return;
  }
  const outcome = mutateStore((s) => {
    const idx = s.members.findIndex((m) => m.workspaceId === workspaceId && m.uid === memberUid);
    if (idx === -1) return { status: 404, error: 'Member not found.' };
    const target = s.members[idx];
    if (target.role === 'owner') {
      return { status: 400, error: 'The workspace owner cannot be removed.' };
    }
    s.members.splice(idx, 1);
    return { status: 200, email: target.email };
  });
  if ('error' in outcome) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  recordActivity(workspaceId, user.uid, user.email, 'removed member', outcome.email || memberUid);
  res.json({ ok: true });
});

const ProjectAccessSchema = z.object({
  projectId: z.string().trim().min(1).max(128),
  projectName: z.string().trim().min(1).max(120),
  minRole: z.enum(['owner', 'admin', 'editor', 'viewer']),
});

apiRouter.put('/workspaces/:workspaceId/project-access', requireAuth, (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const parsed = ProjectAccessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid project access payload.' });
    return;
  }
  const rule = mutateStore((s) => {
    const existing = s.projectAccess.find(
      (r) => r.workspaceId === workspaceId && r.projectId === parsed.data.projectId
    );
    if (existing) {
      existing.minRole = parsed.data.minRole;
      existing.projectName = parsed.data.projectName;
      existing.updatedAt = Date.now();
      return existing;
    }
    const created = {
      workspaceId,
      projectId: parsed.data.projectId,
      projectName: parsed.data.projectName,
      minRole: parsed.data.minRole,
      updatedAt: Date.now(),
    };
    s.projectAccess.push(created);
    return created;
  });
  recordActivity(
    workspaceId,
    req.authUser!.uid,
    req.authUser!.email,
    `set access for ${parsed.data.projectName}`,
    `min role: ${parsed.data.minRole}`
  );
  res.json({ rule });
});

// =========================================================================
// CENTRALIZED CONNECTORS (Multi-account, scoped, encrypted at rest)
// =========================================================================
apiRouter.get('/workspaces/:workspaceId/connectors', requireAuth, (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const store = readStore();
  const connectors = store.connectors
    .filter((c) => c.workspaceId === workspaceId)
    .map(toPublicConnector);
  const customConnectors = (store.customConnectors ?? [])
    .filter((c) => c.workspaceId === workspaceId)
    .map(toPublicCustomConnector);
  const activity = store.activity
    .filter(
      (a) =>
        a.workspaceId === workspaceId &&
        /integration|connector|tool|github|vercel|supabase|figma/i.test(`${a.action} ${a.target}`)
    )
    .slice(0, 30);
  res.json({
    connectors,
    customConnectors,
    activity,
    persistentEncryption: isPersistentEncryptionConfigured(),
  });
});

const ConnectSchema = z.object({
  credentials: z.record(z.string(), z.string().max(4000)),
  useInAiBuilder: z.boolean().optional().default(true),
  scopeType: z.enum(['workspace', 'project', 'end_user']).optional().default('workspace'),
  projectIds: z.array(z.string().trim().min(1).max(128)).max(50).optional().default([]),
  accountLabel: z.string().trim().max(80).optional(),
  connectorId: z.string().trim().max(128).optional(),
  addNew: z.boolean().optional().default(false),
});

apiRouter.post(
  '/workspaces/:workspaceId/connectors/:provider/connect',
  requireAuth,
  async (req: Request, res: Response) => {
    const { workspaceId, provider } = req.params;
    if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
    const spec = CONNECTOR_CATALOG.find((c) => c.id === provider);
    if (!spec) {
      res.status(404).json({ error: 'Unknown integration provider.' });
      return;
    }
    if (spec.requiresOAuthSetup) {
      res.status(400).json({
        error: `${spec.name} requires OAuth setup to be enabled before connecting.`,
      });
      return;
    }
    const parsed = ConnectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid credentials payload.' });
      return;
    }

    const result = await verifyProviderConnection(provider, parsed.data.credentials);
    if (!result.ok) {
      res.status(400).json({
        error: result.error || 'Provider verification failed. Integration was NOT marked as connected.',
      });
      return;
    }

    const encryptedPayload = encryptJsonObject(result.normalizedCredentials);
    const saved = mutateStore((s) => {
      const now = Date.now();
      let idx = -1;
      if (parsed.data.connectorId) {
        idx = s.connectors.findIndex(
          (c) => c.workspaceId === workspaceId && c.id === parsed.data.connectorId
        );
      } else if (!parsed.data.addNew) {
        idx = s.connectors.findIndex(
          (c) => c.workspaceId === workspaceId && c.provider === provider
        );
      }
      const existing = idx >= 0 ? s.connectors[idx] : null;
      const derivedLabel =
        parsed.data.accountLabel ||
        result.accountInfo.email ||
        result.accountInfo.login ||
        result.accountInfo.username ||
        result.accountInfo.projectName ||
        result.accountInfo.projectRef ||
        result.accountInfo.projectId ||
        existing?.accountLabel;
      const record = {
        id: existing ? existing.id : newId('con'),
        workspaceId,
        provider,
        label: spec.name,
        accountLabel: derivedLabel,
        status: 'connected' as const,
        scopeType: parsed.data.scopeType,
        projectIds: parsed.data.projectIds,
        scopes: result.scopes,
        encryptedPayload,
        hint: result.hint,
        accountInfo: result.accountInfo,
        useInAiBuilder: parsed.data.scopeType === 'end_user' ? false : parsed.data.useInAiBuilder,
        lastVerifiedAt: now,
        lastError: null,
        expiresAt: null,
        createdBy: req.authUser!.uid,
        updatedAt: now,
      };
      if (idx >= 0) s.connectors[idx] = record;
      else s.connectors.push(record);
      return record;
    });

    recordActivity(
      workspaceId,
      req.authUser!.uid,
      req.authUser!.email,
      saved.scopeType === 'end_user' ? 'connected end-user integration' : 'connected integration',
      `${spec.name}${saved.accountLabel ? ` (${saved.accountLabel})` : ''}`
    );
    res.json({ connector: toPublicConnector(saved) });
  }
);

function findWorkspaceConnector(store: ReturnType<typeof readStore>, workspaceId: string, idOrProvider: string) {
  return (
    store.connectors.find((c) => c.workspaceId === workspaceId && c.id === idOrProvider) ||
    store.connectors.find((c) => c.workspaceId === workspaceId && c.provider === idOrProvider)
  );
}

apiRouter.post(
  '/workspaces/:workspaceId/connectors/:idOrProvider/test',
  requireAuth,
  async (req: Request, res: Response) => {
    const { workspaceId, idOrProvider } = req.params;
    if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
    const store = readStore();
    const row = findWorkspaceConnector(store, workspaceId, idOrProvider);
    if (!row) {
      res.status(404).json({ error: 'This integration is not connected in the current workspace.' });
      return;
    }
    let creds: Record<string, string>;
    try {
      creds = decryptJsonObject(row.encryptedPayload);
    } catch {
      mutateStore((s) => {
        const target = s.connectors.find((c) => c.id === row.id);
        if (target) {
          target.status = 'error';
          target.lastError = 'Stored credentials could not be decrypted. Set AIGOBUILD_ENCRYPTION_KEY and reconnect.';
          target.updatedAt = Date.now();
        }
      });
      res.status(500).json({
        error: 'Stored credentials could not be decrypted (encryption key changed after restart). Please reconnect.',
      });
      return;
    }

    const result = await verifyProviderConnection(row.provider, creds);
    const updated = mutateStore((s) => {
      const target = s.connectors.find((c) => c.id === row.id)!;
      target.updatedAt = Date.now();
      if (result.ok) {
        target.status = 'connected';
        target.lastVerifiedAt = Date.now();
        target.lastError = null;
        target.accountInfo = result.accountInfo;
        target.scopes = result.scopes;
      } else {
        target.status = 'error';
        target.lastError = result.error || 'Connection verification failed.';
      }
      return target;
    });

    if (!result.ok) {
      res.status(502).json({ error: result.error || 'Verification failed.', connector: toPublicConnector(updated) });
      return;
    }
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'verified integration', updated.label);
    res.json({ ok: true, connector: toPublicConnector(updated) });
  }
);

const PermissionsUpdateSchema = z.object({
  useInAiBuilder: z.boolean().optional(),
  scopeType: z.enum(['workspace', 'project', 'end_user']).optional(),
  projectIds: z.array(z.string().trim().min(1).max(128)).max(50).optional(),
  accountLabel: z.string().trim().max(80).optional(),
});

apiRouter.patch(
  '/workspaces/:workspaceId/connectors/:idOrProvider/permissions',
  requireAuth,
  (req: Request, res: Response) => {
    const { workspaceId, idOrProvider } = req.params;
    if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
    const parsed = PermissionsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid connector settings payload.' });
      return;
    }
    const updated = mutateStore((s) => {
      const row = findWorkspaceConnector(s, workspaceId, idOrProvider);
      if (!row) return null;
      if (parsed.data.scopeType !== undefined) row.scopeType = parsed.data.scopeType;
      if (parsed.data.projectIds !== undefined) row.projectIds = parsed.data.projectIds;
      if (parsed.data.accountLabel !== undefined) row.accountLabel = parsed.data.accountLabel;
      if (parsed.data.useInAiBuilder !== undefined) {
        row.useInAiBuilder = row.scopeType === 'end_user' ? false : parsed.data.useInAiBuilder;
      } else if (row.scopeType === 'end_user') {
        row.useInAiBuilder = false;
      }
      row.updatedAt = Date.now();
      return row;
    });
    if (!updated) {
      res.status(404).json({ error: 'Integration not connected.' });
      return;
    }
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'updated integration permissions', updated.label);
    res.json({ connector: toPublicConnector(updated) });
  }
);

apiRouter.delete(
  '/workspaces/:workspaceId/connectors/:idOrProvider',
  requireAuth,
  (req: Request, res: Response) => {
    const { workspaceId, idOrProvider } = req.params;
    if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
    const removed = mutateStore((s) => {
      let idx = s.connectors.findIndex((c) => c.workspaceId === workspaceId && c.id === idOrProvider);
      if (idx === -1) {
        idx = s.connectors.findIndex((c) => c.workspaceId === workspaceId && c.provider === idOrProvider);
      }
      if (idx === -1) return null;
      return s.connectors.splice(idx, 1)[0];
    });
    if (!removed) {
      res.status(404).json({ error: 'Integration not connected.' });
      return;
    }
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'disconnected integration', removed.label);
    res.json({ ok: true });
  }
);

// =========================================================================
// CUSTOM REST API & MCP CONNECTORS (SSRF-safe, encrypted secrets)
// =========================================================================
const CustomConnectorSchema = z.object({
  name: z.string().trim().min(2).max(80),
  kind: z.enum(['rest', 'mcp']),
  endpoint: z.string().trim().url().max(400),
  authMethod: z.enum(['none', 'bearer', 'api_key', 'basic']).default('none'),
  headerName: z.string().trim().max(64).optional(),
  secret: z.string().max(2000).optional(),
  tools: z.array(z.string().trim().min(1).max(80)).max(30).optional().default([]),
  scopes: z.array(z.string().trim().min(1).max(80)).max(20).optional().default([]),
  enabled: z.boolean().optional().default(true),
  projectIds: z.array(z.string().trim().min(1).max(128)).max(50).optional().default([]),
});

function buildCustomHeaders(
  authMethod: 'none' | 'bearer' | 'api_key' | 'basic',
  secret: string,
  headerName?: string
): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (!secret || authMethod === 'none') return headers;
  if (authMethod === 'bearer') {
    headers.Authorization = `Bearer ${secret}`;
  } else if (authMethod === 'basic') {
    headers.Authorization = `Basic ${Buffer.from(secret).toString('base64')}`;
  } else if (authMethod === 'api_key') {
    const safeName = headerName && /^[a-zA-Z0-9-]+$/.test(headerName) ? headerName : 'X-API-Key';
    headers[safeName] = secret;
  }
  return headers;
}

async function probeCustomEndpoint(
  kind: 'rest' | 'mcp',
  endpoint: string,
  headers: Record<string, string>
): Promise<{ ok: boolean; error?: string; discoveredTools: string[] }> {
  const safeUrl = validatePublicHttpsUrl(endpoint);
  if (!safeUrl) {
    return {
      ok: false,
      error: 'Endpoint must be a valid public HTTPS URL. Localhost and private IP addresses are blocked.',
      discoveredTools: [],
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    if (kind === 'mcp') {
      const res = await fetch(safeUrl, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
        redirect: 'error',
        signal: controller.signal,
      });
      if (!res.ok) {
        return { ok: false, error: `MCP server responded with HTTP ${res.status}.`, discoveredTools: [] };
      }
      let discoveredTools: string[] = [];
      try {
        const data = (await res.json()) as { result?: { tools?: Array<{ name?: string }> } };
        discoveredTools = (data.result?.tools ?? []).map((t) => t.name || '').filter(Boolean).slice(0, 30);
      } catch {
        // SSE or non-JSON MCP servers still verified HTTP reachability
      }
      return { ok: true, discoveredTools };
    }
    const res = await fetch(safeUrl, {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `REST endpoint returned HTTP ${res.status}.`, discoveredTools: [] };
    }
    return { ok: true, discoveredTools: [] };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Endpoint probe failed.',
      discoveredTools: [],
    };
  } finally {
    clearTimeout(timer);
  }
}

apiRouter.post('/workspaces/:workspaceId/custom-connectors', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const parsed = CustomConnectorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid connector name and public HTTPS endpoint URL.' });
    return;
  }
  const safeUrl = validatePublicHttpsUrl(parsed.data.endpoint);
  if (!safeUrl) {
    res.status(400).json({
      error: 'Custom connector URL must be a public HTTPS address. Localhost and private IP ranges are blocked.',
    });
    return;
  }
  const secret = parsed.data.secret?.trim() || '';
  if (parsed.data.authMethod !== 'none' && !secret) {
    res.status(400).json({ error: 'Provide a credential for the selected authentication method.' });
    return;
  }
  const hint = secret.length > 4 ? `••••${secret.slice(-4)}` : secret ? '••••' : 'none';
  const encryptedSecret = encryptJsonObject({ secret });

  const headers = buildCustomHeaders(parsed.data.authMethod, secret, parsed.data.headerName);
  const probe = await probeCustomEndpoint(parsed.data.kind, safeUrl, headers);

  const saved = mutateStore((s) => {
    if (!Array.isArray(s.customConnectors)) s.customConnectors = [];
    const now = Date.now();
    const record = {
      id: newId('cc'),
      workspaceId,
      name: parsed.data.name,
      kind: parsed.data.kind,
      endpoint: safeUrl,
      authMethod: parsed.data.authMethod,
      headerName: parsed.data.headerName,
      encryptedSecret,
      hint,
      tools: probe.discoveredTools.length > 0 ? probe.discoveredTools : parsed.data.tools,
      scopes: parsed.data.scopes.length > 0 ? parsed.data.scopes : ['read'],
      enabled: probe.ok ? parsed.data.enabled : false,
      projectIds: parsed.data.projectIds,
      status: probe.ok ? ('connected' as const) : ('error' as const),
      lastVerifiedAt: probe.ok ? now : null,
      lastError: probe.ok ? null : probe.error || 'Connection verification failed.',
      createdBy: req.authUser!.uid,
      updatedAt: now,
    };
    s.customConnectors.push(record);
    return record;
  });

  recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'added custom connector', saved.name);
  res.status(probe.ok ? 201 : 200).json({
    connector: toPublicCustomConnector(saved),
    probeOk: probe.ok,
    error: probe.ok ? undefined : probe.error,
  });
});

apiRouter.patch('/workspaces/:workspaceId/custom-connectors/:connectorId', requireAuth, (req: Request, res: Response) => {
  const { workspaceId, connectorId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const updated = mutateStore((s) => {
    const row = (s.customConnectors ?? []).find(
      (c) => c.workspaceId === workspaceId && c.id === connectorId
    );
    if (!row) return null;
    if (typeof req.body?.enabled === 'boolean') row.enabled = req.body.enabled;
    if (Array.isArray(req.body?.projectIds)) {
      row.projectIds = req.body.projectIds.filter((id: unknown) => typeof id === 'string').slice(0, 50);
    }
    row.updatedAt = Date.now();
    return row;
  });
  if (!updated) {
    res.status(404).json({ error: 'Custom connector not found.' });
    return;
  }
  recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'updated custom connector', updated.name);
  res.json({ connector: toPublicCustomConnector(updated) });
});

apiRouter.post('/workspaces/:workspaceId/custom-connectors/:connectorId/test', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId, connectorId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const store = readStore();
  const row = (store.customConnectors ?? []).find(
    (c) => c.workspaceId === workspaceId && c.id === connectorId
  );
  if (!row) {
    res.status(404).json({ error: 'Custom connector not found.' });
    return;
  }
  let secret = '';
  try {
    secret = decryptJsonObject(row.encryptedSecret).secret || '';
  } catch {
    res.status(500).json({ error: 'Stored connector secret could not be decrypted. Recreate the connector.' });
    return;
  }
  const probe = await probeCustomEndpoint(row.kind, row.endpoint, buildCustomHeaders(row.authMethod, secret, row.headerName));
  const updated = mutateStore((s) => {
    const target = (s.customConnectors ?? []).find((c) => c.id === row.id)!;
    target.updatedAt = Date.now();
    if (probe.ok) {
      target.status = 'connected';
      target.lastVerifiedAt = Date.now();
      target.lastError = null;
      if (probe.discoveredTools.length > 0) target.tools = probe.discoveredTools;
    } else {
      target.status = 'error';
      target.lastError = probe.error || 'Connection test failed.';
    }
    return target;
  });
  res.status(probe.ok ? 200 : 502).json({
    ok: probe.ok,
    error: probe.ok ? undefined : probe.error,
    connector: toPublicCustomConnector(updated),
  });
});

apiRouter.delete('/workspaces/:workspaceId/custom-connectors/:connectorId', requireAuth, (req: Request, res: Response) => {
  const { workspaceId, connectorId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const removed = mutateStore((s) => {
    if (!Array.isArray(s.customConnectors)) return null;
    const idx = s.customConnectors.findIndex(
      (c) => c.workspaceId === workspaceId && c.id === connectorId
    );
    if (idx === -1) return null;
    return s.customConnectors.splice(idx, 1)[0];
  });
  if (!removed) {
    res.status(404).json({ error: 'Custom connector not found.' });
    return;
  }
  recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'removed custom connector', removed.name);
  res.json({ ok: true });
});

const McpCallSchema = z.object({
  toolName: z.string().trim().min(1).max(120),
  arguments: z.record(z.string(), z.unknown()).optional().default({}),
});

apiRouter.post('/workspaces/:workspaceId/custom-connectors/:connectorId/call', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId, connectorId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;

  const parsed = McpCallSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid MCP tool name and arguments object.' });
    return;
  }

  const store = readStore();
  const row = (store.customConnectors ?? []).find(
    (c) => c.workspaceId === workspaceId && c.id === connectorId && c.enabled && c.status === 'connected'
  );
  if (!row) {
    res.status(404).json({ error: 'Enabled custom connector not found.' });
    return;
  }
  if (row.kind !== 'mcp') {
    res.status(400).json({ error: 'Live tool invocation is supported for MCP connectors.' });
    return;
  }
  const safeUrl = validatePublicHttpsUrl(row.endpoint);
  if (!safeUrl) {
    res.status(400).json({ error: 'Custom MCP endpoint must be a valid public HTTPS URL.' });
    return;
  }

  let secret = '';
  try {
    secret = decryptJsonObject(row.encryptedSecret).secret || '';
  } catch {
    res.status(500).json({ error: 'Stored connector secret could not be decrypted. Recreate the connector.' });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const r = await fetch(safeUrl, {
      method: 'POST',
      headers: {
        ...buildCustomHeaders(row.authMethod, secret, row.headerName),
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: {
          name: parsed.data.toolName,
          arguments: parsed.data.arguments,
        },
      }),
      redirect: 'error',
      signal: controller.signal,
    });
    if (!r.ok) {
      res.status(502).json({ error: `MCP server returned HTTP ${r.status}.` });
      return;
    }
    const rawText = await r.text();
    let summary = rawText.slice(0, 8000);
    try {
      const json = JSON.parse(rawText) as {
        error?: { message?: string };
        result?: { content?: Array<{ type?: string; text?: string }> };
      };
      if (json.error?.message) {
        res.status(502).json({ error: `MCP tool error: ${json.error.message}` });
        return;
      }
      if (Array.isArray(json.result?.content)) {
        summary = json.result.content
          .map((c) => c.text || JSON.stringify(c))
          .join('\n')
          .slice(0, 8000);
      } else if (json.result !== undefined) {
        summary = JSON.stringify(json.result, null, 2).slice(0, 8000);
      }
    } catch {
      // Plain text or SSE output kept trimmed as summary
    }
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, `ran MCP tool ${parsed.data.toolName}`, row.name);
    res.json({
      provider: 'mcp',
      label: `${row.name} · ${parsed.data.toolName}`,
      summary: summary || 'Tool completed with empty output.',
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'MCP tool invocation failed.' });
  } finally {
    clearTimeout(timer);
  }
});

// =========================================================================
// READ-ONLY AI TOOL EXECUTION (For Workspace AI connection selector)
// =========================================================================
apiRouter.post('/workspaces/:workspaceId/tools/:connectorId/run', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId, connectorId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const store = readStore();
  const conn = store.connectors.find(
    (c) => c.workspaceId === workspaceId && c.id === connectorId && c.status === 'connected'
  );
  if (!conn) {
    res.status(404).json({ error: 'Connected tool not found in this workspace.' });
    return;
  }
  if (conn.scopeType === 'end_user') {
    res.status(403).json({ error: 'End-user app connections are not accessible to the workspace AI builder.' });
    return;
  }
  let creds: Record<string, string>;
  try {
    creds = decryptJsonObject(conn.encryptedPayload);
  } catch {
    res.status(500).json({ error: 'Credentials could not be decrypted. Reconnect this tool.' });
    return;
  }

  try {
    switch (conn.provider) {
      case 'github': {
        const headers = {
          Authorization: `Bearer ${creds.token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'AigoBuild-Studio',
        };
        const r = await fetch('https://api.github.com/issues?filter=all&state=open&per_page=10', {
          headers,
          redirect: 'error',
        });
        if (!r.ok) {
          res.status(502).json({ error: `GitHub issues lookup failed (HTTP ${r.status}).` });
          return;
        }
        const issues = (await r.json()) as Array<{ number: number; title: string; repository?: { full_name?: string }; html_url?: string }>;
        const summary =
          issues.length === 0
            ? 'No open GitHub issues assigned to this account.'
            : issues
                .map((i) => `- #${i.number} ${i.title}${i.repository?.full_name ? ` (${i.repository.full_name})` : ''}`)
                .join('\n');
        recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'ran AI read tool', 'GitHub issues');
        res.json({ provider: 'github', label: 'GitHub Issues', summary });
        return;
      }

      case 'gitlab': {
        const r = await fetch('https://gitlab.com/api/v4/projects?membership=true&per_page=10', {
          headers: { 'PRIVATE-TOKEN': creds.token },
          redirect: 'error',
        });
        if (!r.ok) {
          res.status(502).json({ error: `GitLab project lookup failed (HTTP ${r.status}).` });
          return;
        }
        const projs = (await r.json()) as Array<{ path_with_namespace?: string; default_branch?: string }>;
        const summary =
          projs.length === 0
            ? 'No accessible GitLab projects found.'
            : projs.map((p) => `- ${p.path_with_namespace} (branch: ${p.default_branch || 'main'})`).join('\n');
        recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'ran AI read tool', 'GitLab projects');
        res.json({ provider: 'gitlab', label: 'GitLab Projects', summary });
        return;
      }

      case 'supabase': {
        const validated = validateSupabaseProjectUrl(creds.projectUrl || '');
        if (!validated) {
          res.status(400).json({ error: 'Stored Supabase URL is invalid.' });
          return;
        }
        const r = await fetch(`${validated.url}/rest/v1/`, {
          headers: {
            apikey: creds.apiKey,
            Authorization: `Bearer ${creds.apiKey}`,
            Accept: 'application/openapi+json',
          },
          redirect: 'error',
        });
        if (!r.ok) {
          res.status(502).json({ error: `Supabase schema inspection failed (HTTP ${r.status}).` });
          return;
        }
        const spec = (await r.json()) as { definitions?: Record<string, { properties?: Record<string, { format?: string; type?: string }> }> };
        const entries = Object.entries(spec.definitions ?? {}).slice(0, 20);
        const summary =
          entries.length === 0
            ? `Supabase project ${validated.projectRef} has no exposed REST tables yet.`
            : entries
                .map(([name, def]) => {
                  const cols = Object.entries(def.properties ?? {})
                    .slice(0, 10)
                    .map(([k, v]) => `${k}:${v.format || v.type || 'any'}`)
                    .join(', ');
                  return `- ${name} (${cols})`;
                })
                .join('\n');
        recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'ran AI read tool', 'Supabase schema');
        res.json({ provider: 'supabase', label: `Supabase Schema (${validated.projectRef})`, summary });
        return;
      }

      case 'vercel': {
        const r = await fetch(`https://api.vercel.com/v6/deployments${creds.teamId ? `?teamId=${encodeURIComponent(creds.teamId)}` : ''}`, {
          headers: { Authorization: `Bearer ${creds.token}` },
          redirect: 'error',
        });
        if (!r.ok) {
          res.status(502).json({ error: `Vercel deployments lookup failed (HTTP ${r.status}).` });
          return;
        }
        const data = (await r.json()) as { deployments?: Array<{ name: string; readyState?: string; url?: string }> };
        const deps = (data.deployments ?? []).slice(0, 8);
        const summary =
          deps.length === 0
            ? 'No Vercel deployments found.'
            : deps.map((d) => `- ${d.name}: ${d.readyState || 'UNKNOWN'}${d.url ? ` (https://${d.url})` : ''}`).join('\n');
        recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'ran AI read tool', 'Vercel deployments');
        res.json({ provider: 'vercel', label: 'Vercel Deployments', summary });
        return;
      }

      case 'linear': {
        const r = await fetch('https://api.linear.app/graphql', {
          method: 'POST',
          headers: { Authorization: creds.apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: '{ issues(first: 10) { nodes { identifier title state { name } } } }' }),
          redirect: 'error',
        });
        if (!r.ok) {
          res.status(502).json({ error: `Linear issues lookup failed (HTTP ${r.status}).` });
          return;
        }
        const data = (await r.json()) as {
          data?: { issues?: { nodes?: Array<{ identifier?: string; title?: string; state?: { name?: string } }> } };
        };
        const nodes = data.data?.issues?.nodes ?? [];
        const summary =
          nodes.length === 0
            ? 'No Linear issues found.'
            : nodes.map((n) => `- ${n.identifier}: ${n.title} [${n.state?.name || 'Open'}]`).join('\n');
        recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'ran AI read tool', 'Linear tasks');
        res.json({ provider: 'linear', label: 'Linear Issues', summary });
        return;
      }

      case 'notion': {
        const r = await fetch('https://api.notion.com/v1/search', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${creds.token}`,
            'Notion-Version': '2022-06-28',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ page_size: 10 }),
          redirect: 'error',
        });
        if (!r.ok) {
          res.status(502).json({ error: `Notion search failed (HTTP ${r.status}).` });
          return;
        }
        const data = (await r.json()) as {
          results?: Array<{ object?: string; properties?: Record<string, { title?: Array<{ plain_text?: string }> }> }>;
        };
        const items = data.results ?? [];
        const summary =
          items.length === 0
            ? 'No Notion pages shared with this integration yet.'
            : items
                .map((item) => {
                  const titleProp = Object.values(item.properties ?? {}).find((p) => Array.isArray(p.title));
                  const title = titleProp?.title?.map((t) => t.plain_text || '').join('') || 'Untitled';
                  return `- [${item.object || 'page'}] ${title}`;
                })
                .join('\n');
        recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'ran AI read tool', 'Notion pages');
        res.json({ provider: 'notion', label: 'Notion Pages', summary });
        return;
      }

      default:
        res.status(400).json({ error: `Read-only tool inspection is not yet supported for ${conn.label}.` });
    }
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Tool execution failed.' });
  }
});

// =========================================================================
// CONFIRM-BEFORE-WRITE CONNECTOR ACTIONS (GitHub, Vercel, Notion)
// =========================================================================
const WriteActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('github_create_issue'),
    confirm: z.literal(true),
    repo: z.string().trim().min(3).max(200),
    title: z.string().trim().min(2).max(160),
    body: z.string().max(8000).optional().default(''),
  }),
  z.object({
    action: z.literal('vercel_redeploy'),
    confirm: z.literal(true),
    deploymentId: z.string().trim().min(3).max(160),
    name: z.string().trim().min(1).max(120).optional().default('project'),
  }),
  z.object({
    action: z.literal('notion_create_page'),
    confirm: z.literal(true),
    parentPageId: z.string().trim().min(8).max(80),
    title: z.string().trim().min(1).max(160),
    content: z.string().max(8000).optional().default(''),
  }),
]);

apiRouter.post('/workspaces/:workspaceId/tools/:connectorId/write', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId, connectorId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'editor')) return;

  const parsed = WriteActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Write actions require explicit confirmation (confirm: true) and valid target fields.',
    });
    return;
  }

  const store = readStore();
  const conn = store.connectors.find(
    (c) => c.workspaceId === workspaceId && c.id === connectorId && c.status === 'connected'
  );
  if (!conn) {
    res.status(404).json({ error: 'Connected tool not found in this workspace.' });
    return;
  }
  if (conn.scopeType === 'end_user') {
    res.status(403).json({ error: 'End-user app connections cannot be mutated by the workspace AI builder.' });
    return;
  }

  let creds: Record<string, string>;
  try {
    creds = decryptJsonObject(conn.encryptedPayload);
  } catch {
    res.status(500).json({ error: 'Credentials could not be decrypted. Reconnect this tool.' });
    return;
  }

  try {
    const payload = parsed.data;
    if (payload.action === 'github_create_issue' && conn.provider === 'github') {
      const safeRepo = validateGitHubRepo(payload.repo);
      if (!safeRepo) {
        res.status(400).json({ error: 'Repository must be in owner/repo format.' });
        return;
      }
      const r = await fetch(`https://api.github.com/repos/${safeRepo}/issues`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'AigoBuild-Studio',
        },
        body: JSON.stringify({ title: payload.title, body: payload.body }),
        redirect: 'error',
      });
      if (!r.ok) {
        const txt = await r.text();
        res.status(502).json({ error: `GitHub issue creation failed (HTTP ${r.status}): ${txt.slice(0, 220)}` });
        return;
      }
      const created = (await r.json()) as { number?: number; html_url?: string; title?: string };
      recordActivity(
        workspaceId,
        req.authUser!.uid,
        req.authUser!.email,
        `created GitHub issue #${created.number ?? ''}`,
        safeRepo
      );
      res.status(201).json({
        ok: true,
        provider: 'github',
        label: `GitHub Issue #${created.number ?? ''}`,
        url: created.html_url ?? null,
        summary: `Created issue #${created.number ?? ''}: ${created.title || payload.title} in ${safeRepo}.`,
      });
      return;
    }

    if (payload.action === 'vercel_redeploy' && conn.provider === 'vercel') {
      const qs = creds.teamId ? `?teamId=${encodeURIComponent(creds.teamId)}` : '';
      const r = await fetch(`https://api.vercel.com/v13/deployments${qs}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: payload.name,
          deploymentId: payload.deploymentId,
          target: 'production',
        }),
        redirect: 'error',
      });
      if (!r.ok) {
        const txt = await r.text();
        res.status(502).json({ error: `Vercel redeploy failed (HTTP ${r.status}): ${txt.slice(0, 220)}` });
        return;
      }
      const dep = (await r.json()) as { id?: string; url?: string; readyState?: string };
      recordActivity(
        workspaceId,
        req.authUser!.uid,
        req.authUser!.email,
        'triggered Vercel redeploy',
        payload.name
      );
      res.status(201).json({
        ok: true,
        provider: 'vercel',
        label: `Vercel Redeploy (${payload.name})`,
        url: dep.url ? `https://${dep.url}` : null,
        summary: `Triggered redeploy for ${payload.name} (${dep.readyState || 'QUEUED'}).`,
      });
      return;
    }

    if (payload.action === 'notion_create_page' && conn.provider === 'notion') {
      const cleanParent = payload.parentPageId.replace(/[^a-zA-Z0-9-]/g, '');
      const r = await fetch('https://api.notion.com/v1/pages', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.token}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          parent: { page_id: cleanParent },
          properties: {
            title: { title: [{ text: { content: payload.title } }] },
          },
          children: payload.content
            ? [
                {
                  object: 'block',
                  type: 'paragraph',
                  paragraph: {
                    rich_text: [{ type: 'text', text: { content: payload.content.slice(0, 1900) } }],
                  },
                },
              ]
            : [],
        }),
        redirect: 'error',
      });
      if (!r.ok) {
        const txt = await r.text();
        res.status(502).json({ error: `Notion page creation failed (HTTP ${r.status}): ${txt.slice(0, 220)}` });
        return;
      }
      const page = (await r.json()) as { id?: string; url?: string };
      recordActivity(
        workspaceId,
        req.authUser!.uid,
        req.authUser!.email,
        'created Notion page',
        payload.title
      );
      res.status(201).json({
        ok: true,
        provider: 'notion',
        label: `Notion Page: ${payload.title}`,
        url: page.url ?? null,
        summary: `Created Notion page "${payload.title}".`,
      });
      return;
    }

    res.status(400).json({ error: 'Selected action does not match the connected provider.' });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Write action failed.' });
  }
});

// =========================================================================
// DATABASE MANAGER (Supabase-first, extensible)
// =========================================================================
function getSupabaseCredsOrReply(workspaceId: string, res: Response): { url: string; apiKey: string; projectRef: string; managementToken?: string } | null {
  let creds: Record<string, string> | null = null;
  try {
    creds = getWorkspaceConnectorSecrets(workspaceId, 'supabase');
  } catch {
    res.status(500).json({ error: 'Supabase credentials could not be decrypted. Please reconnect Supabase.' });
    return null;
  }
  if (!creds || !creds.projectUrl || !creds.apiKey) {
    res.status(400).json({ error: 'Supabase is not connected for this workspace. Connect Supabase first.' });
    return null;
  }
  const validated = validateSupabaseProjectUrl(creds.projectUrl);
  if (!validated) {
    res.status(400).json({ error: 'Stored Supabase URL is invalid. Please reconnect.' });
    return null;
  }
  return {
    url: validated.url,
    projectRef: validated.projectRef,
    apiKey: creds.apiKey,
    managementToken: creds.managementToken || undefined,
  };
}

apiRouter.get('/workspaces/:workspaceId/database/schema', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const creds = getSupabaseCredsOrReply(workspaceId, res);
  if (!creds) return;

  const started = Date.now();
  try {
    const schemaRes = await fetch(`${creds.url}/rest/v1/`, {
      headers: {
        apikey: creds.apiKey,
        Authorization: `Bearer ${creds.apiKey}`,
        Accept: 'application/openapi+json',
      },
      redirect: 'error',
    });
    if (!schemaRes.ok) {
      res.status(502).json({ error: `Supabase OpenAPI schema fetch failed (HTTP ${schemaRes.status}).` });
      return;
    }
    const spec = (await schemaRes.json()) as {
      definitions?: Record<
        string,
        {
          required?: string[];
          properties?: Record<string, { type?: string; format?: string; description?: string; default?: unknown }>;
        }
      >;
    };

    const defs = spec.definitions ?? {};
    const tables = Object.entries(defs)
      .filter(([name]) => validateSqlIdentifier(name) !== null)
      .map(([name, def]) => {
        const required = new Set(def.required ?? []);
        const relationships: Array<{ column: string; references: string }> = [];
        const columns = Object.entries(def.properties ?? {}).map(([colName, prop]) => {
          const desc = prop.description || '';
          const fkMatch = desc.match(/Foreign Key to `([^`]+)`/i);
          if (fkMatch) {
            relationships.push({ column: colName, references: fkMatch[1] });
          }
          const isPrimaryKey = /Primary Key/i.test(desc);
          return {
            name: colName,
            type: prop.format || prop.type || 'unknown',
            required: required.has(colName),
            primaryKey: isPrimaryKey,
            hasDefault: prop.default !== undefined,
          };
        });
        return { name, columns, relationships };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    recordUsageEvent({
      ownerUid: req.authUser!.uid,
      workspaceId,
      projectId: 'database',
      projectName: `Supabase (${creds.projectRef})`,
      kind: 'database_op',
      inputTokens: 0,
      outputTokens: 0,
      status: 'success',
      durationMs: Date.now() - started,
    });

    res.json({
      provider: 'supabase',
      projectRef: creds.projectRef,
      ddlEnabled: Boolean(creds.managementToken),
      tables,
      allowedTypes: ALLOWED_PG_TYPES,
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to inspect schema.' });
  }
});

apiRouter.get('/workspaces/:workspaceId/database/tables/:table/rows', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId, table } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const safeTable = validateSqlIdentifier(table);
  if (!safeTable) {
    res.status(400).json({ error: 'Invalid table name.' });
    return;
  }
  const creds = getSupabaseCredsOrReply(workspaceId, res);
  if (!creds) return;

  const limit = Math.max(1, Math.min(Number(req.query.limit) || 25, 100));
  const offset = Math.max(0, Number(req.query.offset) || 0);

  try {
    const url = `${creds.url}/rest/v1/${encodeURIComponent(safeTable)}?select=*&limit=${limit}&offset=${offset}`;
    const r = await fetch(url, {
      headers: {
        apikey: creds.apiKey,
        Authorization: `Bearer ${creds.apiKey}`,
        Prefer: 'count=exact',
      },
      redirect: 'error',
    });
    if (!r.ok) {
      const txt = await r.text();
      res.status(502).json({ error: `Failed to fetch rows (HTTP ${r.status}): ${txt.slice(0, 240)}` });
      return;
    }
    const rows = (await r.json()) as Array<Record<string, unknown>>;
    const range = r.headers.get('content-range') || '';
    const totalMatch = range.match(/\/(\d+)$/);
    res.json({ rows, total: totalMatch ? Number(totalMatch[1]) : rows.length, limit, offset });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to query rows.' });
  }
});

apiRouter.post('/workspaces/:workspaceId/database/tables/:table/rows', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId, table } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'editor')) return;
  const safeTable = validateSqlIdentifier(table);
  if (!safeTable) {
    res.status(400).json({ error: 'Invalid table name.' });
    return;
  }
  if (!req.body?.record || typeof req.body.record !== 'object' || Array.isArray(req.body.record)) {
    res.status(400).json({ error: 'Provide a JSON record object to insert.' });
    return;
  }
  const creds = getSupabaseCredsOrReply(workspaceId, res);
  if (!creds) return;

  try {
    const r = await fetch(`${creds.url}/rest/v1/${encodeURIComponent(safeTable)}`, {
      method: 'POST',
      headers: {
        apikey: creds.apiKey,
        Authorization: `Bearer ${creds.apiKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(req.body.record),
      redirect: 'error',
    });
    if (!r.ok) {
      const txt = await r.text();
      res.status(400).json({ error: `Insert failed (HTTP ${r.status}): ${txt.slice(0, 280)}` });
      return;
    }
    const inserted = await r.json();
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'inserted row in', safeTable);
    res.status(201).json({ inserted });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to insert record.' });
  }
});

apiRouter.patch('/workspaces/:workspaceId/database/tables/:table/rows', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId, table } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'editor')) return;
  const safeTable = validateSqlIdentifier(table);
  const safePkCol = validateSqlIdentifier(String(req.body?.pkColumn || ''));
  const pkValue = req.body?.pkValue;
  if (!safeTable || !safePkCol || pkValue === undefined || pkValue === null || String(pkValue) === '') {
    res.status(400).json({ error: 'Provide table, primary key column, and primary key value.' });
    return;
  }
  if (!req.body?.updates || typeof req.body.updates !== 'object' || Array.isArray(req.body.updates)) {
    res.status(400).json({ error: 'Provide an updates object.' });
    return;
  }
  const creds = getSupabaseCredsOrReply(workspaceId, res);
  if (!creds) return;

  try {
    const qs = new URLSearchParams();
    qs.set(safePkCol, `eq.${String(pkValue)}`);
    const r = await fetch(`${creds.url}/rest/v1/${encodeURIComponent(safeTable)}?${qs.toString()}`, {
      method: 'PATCH',
      headers: {
        apikey: creds.apiKey,
        Authorization: `Bearer ${creds.apiKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(req.body.updates),
      redirect: 'error',
    });
    if (!r.ok) {
      const txt = await r.text();
      res.status(400).json({ error: `Update failed (HTTP ${r.status}): ${txt.slice(0, 280)}` });
      return;
    }
    const updated = await r.json();
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'updated row in', safeTable);
    res.json({ updated });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to update record.' });
  }
});

apiRouter.delete('/workspaces/:workspaceId/database/tables/:table/rows', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId, table } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'editor')) return;
  const safeTable = validateSqlIdentifier(table);
  const safePkCol = validateSqlIdentifier(String(req.query.pkColumn || ''));
  const pkValue = req.query.pkValue;
  if (!safeTable || !safePkCol || pkValue === undefined || String(pkValue) === '') {
    res.status(400).json({ error: 'Provide pkColumn and pkValue query parameters.' });
    return;
  }
  const creds = getSupabaseCredsOrReply(workspaceId, res);
  if (!creds) return;

  try {
    const qs = new URLSearchParams();
    qs.set(safePkCol, `eq.${String(pkValue)}`);
    const r = await fetch(`${creds.url}/rest/v1/${encodeURIComponent(safeTable)}?${qs.toString()}`, {
      method: 'DELETE',
      headers: {
        apikey: creds.apiKey,
        Authorization: `Bearer ${creds.apiKey}`,
      },
      redirect: 'error',
    });
    if (!r.ok) {
      const txt = await r.text();
      res.status(400).json({ error: `Delete failed (HTTP ${r.status}): ${txt.slice(0, 280)}` });
      return;
    }
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'deleted row from', safeTable);
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to delete record.' });
  }
});

const CreateTableSchema = z.object({
  tableName: z.string().trim().min(1).max(63),
  columns: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(63),
        type: z.enum(ALLOWED_PG_TYPES),
        nullable: z.boolean().optional(),
        primaryKey: z.boolean().optional(),
        unique: z.boolean().optional(),
        defaultNow: z.boolean().optional(),
        defaultUuid: z.boolean().optional(),
        referencesTable: z.string().trim().optional(),
        referencesColumn: z.string().trim().optional(),
      })
    )
    .min(1)
    .max(40),
});

apiRouter.post('/workspaces/:workspaceId/database/tables', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const parsed = CreateTableSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid table definition.' });
    return;
  }

  let sql: string;
  try {
    sql = buildSafeCreateTableSql(parsed.data.tableName, parsed.data.columns);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid SQL schema.' });
    return;
  }

  const creds = getSupabaseCredsOrReply(workspaceId, res);
  if (!creds) return;

  if (!creds.managementToken) {
    res.status(400).json({
      error: 'A Supabase Management Access Token is required to run CREATE TABLE DDL. Add it under Integrations → Supabase, or run the generated SQL directly in the Supabase SQL Editor.',
      sql,
    });
    return;
  }

  try {
    const r = await fetch(
      `https://api.supabase.com/v1/projects/${encodeURIComponent(creds.projectRef)}/database/query`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.managementToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: sql }),
        redirect: 'error',
      }
    );
    if (!r.ok) {
      const txt = await r.text();
      res.status(400).json({ error: `Table creation failed (HTTP ${r.status}): ${txt.slice(0, 300)}`, sql });
      return;
    }
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'created table', parsed.data.tableName);
    res.status(201).json({ ok: true, tableName: parsed.data.tableName, sql });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to execute DDL.', sql });
  }
});

apiRouter.get('/workspaces/:workspaceId/database/rls-guide', requireAuth, (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const table = String(req.query.table || 'items');
  res.json({ sql: buildRlsPolicySql(table) });
});

// =========================================================================
// DEPLOYMENT CENTER (Vercel + GitHub)
// =========================================================================
function vercelTeamQuery(teamId?: string): string {
  return teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
}

apiRouter.get('/workspaces/:workspaceId/deployments/github/repos', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  let creds: Record<string, string> | null = null;
  try {
    creds = getWorkspaceConnectorSecrets(workspaceId, 'github');
  } catch {
    res.status(500).json({ error: 'GitHub credentials could not be decrypted. Please reconnect.' });
    return;
  }
  if (!creds?.token) {
    res.status(400).json({ error: 'GitHub is not connected. Connect GitHub in Integrations first.' });
    return;
  }
  try {
    const r = await fetch('https://api.github.com/user/repos?per_page=30&sort=updated', {
      headers: {
        Authorization: `Bearer ${creds.token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'AigoBuild-Studio',
      },
      redirect: 'error',
    });
    if (!r.ok) {
      res.status(502).json({ error: `Failed to list GitHub repositories (HTTP ${r.status}).` });
      return;
    }
    const repos = (await r.json()) as Array<{
      id: number;
      full_name: string;
      private: boolean;
      default_branch: string;
      html_url: string;
      updated_at: string;
    }>;
    res.json({
      repos: repos.map((repo) => ({
        id: repo.id,
        fullName: repo.full_name,
        private: repo.private,
        defaultBranch: repo.default_branch,
        url: repo.html_url,
        updatedAt: repo.updated_at,
      })),
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'GitHub request failed.' });
  }
});

const GitHubPushSchema = z.object({
  repo: z.string().trim().min(3).max(200),
  branch: z.string().trim().min(1).max(100).optional().default('main'),
  commitMessage: z.string().trim().min(1).max(160).optional().default('Sync project files from AigoBuild'),
  files: z
    .array(
      z.object({
        path: z.string().trim().min(1).max(200),
        content: z.string().max(200000),
      })
    )
    .min(1)
    .max(40),
});

apiRouter.post('/workspaces/:workspaceId/deployments/github/preview-diff', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const parsed = GitHubPushSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid diff preview request.' });
    return;
  }
  const safeRepo = validateGitHubRepo(parsed.data.repo);
  if (!safeRepo) {
    res.status(400).json({ error: 'Repository must be in owner/repo format.' });
    return;
  }
  let creds: Record<string, string> | null = null;
  try {
    creds = getWorkspaceConnectorSecrets(workspaceId, 'github');
  } catch {
    res.status(500).json({ error: 'GitHub credentials could not be decrypted. Please reconnect.' });
    return;
  }
  if (!creds?.token) {
    res.status(400).json({ error: 'GitHub is not connected.' });
    return;
  }
  const headers = {
    Authorization: `Bearer ${creds.token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'AigoBuild-Studio',
  };

  try {
    const existingFiles: Array<{ path: string; content: string }> = [];
    for (const file of parsed.data.files) {
      if (file.path.includes('..') || file.path.startsWith('/')) continue;
      const apiPath = `https://api.github.com/repos/${safeRepo}/contents/${file.path
        .split('/')
        .map(encodeURIComponent)
        .join('/')}?ref=${encodeURIComponent(parsed.data.branch)}`;
      const remote = await fetch(apiPath, { headers, redirect: 'error' });
      if (remote.ok) {
        const meta = (await remote.json()) as { content?: string; encoding?: string };
        if (meta.content && meta.encoding === 'base64') {
          existingFiles.push({
            path: file.path,
            content: Buffer.from(meta.content.replace(/\n/g, ''), 'base64').toString('utf8'),
          });
        }
      }
    }
    res.json({ repo: safeRepo, branch: parsed.data.branch, existingFiles });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch remote files for diff preview.' });
  }
});

apiRouter.post('/workspaces/:workspaceId/deployments/github/push', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'editor')) return;
  const parsed = GitHubPushSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid repository push payload.' });
    return;
  }
  const safeRepo = validateGitHubRepo(parsed.data.repo);
  if (!safeRepo) {
    res.status(400).json({ error: 'Repository must be in owner/repo format.' });
    return;
  }
  const ent = getUserEntitlementFlags(req.authUser!.uid);
  if (ent.hasActivePlan && !ent.githubSyncAllowed) {
    res.status(403).json({
      error: `GitHub Sync is not included on your ${ent.planName || 'current'} plan. Upgrade to Pro or Business in Billing to unlock ongoing GitHub Sync. You can still export your source code as a ZIP anytime.`,
      code: 'github_sync_upgrade_required',
    });
    return;
  }
  const creds = getWorkspaceConnectorSecrets(workspaceId, 'github');
  if (!creds?.token) {
    res.status(400).json({ error: 'GitHub is not connected.' });
    return;
  }
  const headers = {
    Authorization: `Bearer ${creds.token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'AigoBuild-Studio',
  };

  try {
    const results: string[] = [];
    for (const file of parsed.data.files) {
      if (file.path.includes('..') || file.path.startsWith('/')) continue;
      const apiPath = `https://api.github.com/repos/${safeRepo}/contents/${file.path
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
      let sha: string | undefined;
      const existing = await fetch(`${apiPath}?ref=${encodeURIComponent(parsed.data.branch)}`, { headers, redirect: 'error' });
      if (existing.ok) {
        const meta = (await existing.json()) as { sha?: string };
        sha = meta.sha;
      }
      const putRes = await fetch(apiPath, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          message: parsed.data.commitMessage,
          branch: parsed.data.branch,
          content: Buffer.from(file.content, 'utf8').toString('base64'),
          ...(sha ? { sha } : {}),
        }),
        redirect: 'error',
      });
      if (!putRes.ok) {
        const txt = await putRes.text();
        res.status(400).json({ error: `Failed to push ${file.path} (HTTP ${putRes.status}): ${txt.slice(0, 220)}` });
        return;
      }
      results.push(file.path);
    }
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, `pushed ${results.length} files to`, safeRepo);
    res.json({ ok: true, pushed: results, repo: safeRepo });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'GitHub push failed.' });
  }
});

apiRouter.get('/workspaces/:workspaceId/deployments', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const store = readStore();
  const recorded = store.deployments.filter((d) => d.workspaceId === workspaceId);

  let vercelConnected = false;
  let vercelDeployments: Array<{
    uid: string;
    name: string;
    url: string | null;
    state: string;
    createdAt: number;
    target: string | null;
  }> = [];
  let vercelError: string | null = null;

  try {
    const creds = getWorkspaceConnectorSecrets(workspaceId, 'vercel');
    if (creds?.token) {
      vercelConnected = true;
      const r = await fetch(`https://api.vercel.com/v6/deployments${vercelTeamQuery(creds.teamId)}`, {
        headers: { Authorization: `Bearer ${creds.token}` },
        redirect: 'error',
      });
      if (r.ok) {
        const data = (await r.json()) as {
          deployments?: Array<{
            uid: string;
            name: string;
            url?: string;
            state?: string;
            readyState?: string;
            created?: number;
            target?: string | null;
          }>;
        };
        vercelDeployments = (data.deployments ?? []).slice(0, 25).map((d) => ({
          uid: d.uid,
          name: d.name,
          url: d.url ? `https://${d.url}` : null,
          state: d.readyState || d.state || 'UNKNOWN',
          createdAt: d.created || Date.now(),
          target: d.target || 'preview',
        }));
      } else {
        vercelError = `Vercel API returned HTTP ${r.status}.`;
      }
    }
  } catch (err) {
    vercelError = err instanceof Error ? err.message : 'Could not fetch Vercel deployments.';
  }

  res.json({
    vercelConnected,
    vercelDeployments,
    vercelError,
    recorded,
  });
});

const DeployVercelSchema = z.object({
  projectId: z.string().trim().min(1).max(128),
  projectName: z.string().trim().min(1).max(80),
  target: z.enum(['preview', 'production']).optional().default('preview'),
  files: z
    .array(
      z.object({
        path: z.string().trim().min(1).max(200),
        content: z.string().max(200000),
      })
    )
    .min(1)
    .max(40),
});

apiRouter.post('/workspaces/:workspaceId/deployments/vercel/deploy', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'editor')) return;
  const parsed = DeployVercelSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a project name and at least one source file to deploy.' });
    return;
  }
  const creds = getWorkspaceConnectorSecrets(workspaceId, 'vercel');
  if (!creds?.token) {
    res.status(400).json({ error: 'Vercel is not connected. Connect Vercel in Integrations first.' });
    return;
  }

  const slug = parsed.data.projectName
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'aigobuild-app';

  const ent = getUserEntitlementFlags(req.authUser!.uid);
  const deployFiles = parsed.data.files
    .filter((f) => !f.path.includes('..') && !f.path.startsWith('/'))
    .map((f) => {
      if (ent.badgeRequired && /(^|\/)index\.html$/i.test(f.path)) {
        return {
          file: f.path,
          data: injectPublishedBadgeHtml(f.content, ent.badgeConfig),
        };
      }
      return {
        file: f.path,
        data: f.content,
      };
    });

  const started = Date.now();
  try {
    const r = await fetch(`https://api.vercel.com/v13/deployments${vercelTeamQuery(creds.teamId)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${creds.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: slug,
        target: parsed.data.target === 'production' ? 'production' : undefined,
        files: deployFiles,
        projectSettings: { framework: null },
      }),
      redirect: 'error',
    });

    const data = (await r.json()) as {
      id?: string;
      url?: string;
      readyState?: string;
      error?: { message?: string };
    };

    if (!r.ok || !data.id) {
      const msg = data.error?.message || `Vercel deployment failed (HTTP ${r.status}).`;
      recordUsageEvent({
        ownerUid: req.authUser!.uid,
        workspaceId,
        projectId: parsed.data.projectId,
        projectName: parsed.data.projectName,
        kind: 'deployment',
        inputTokens: 0,
        outputTokens: 0,
        status: 'error',
        errorMessage: msg,
        durationMs: Date.now() - started,
      });
      res.status(400).json({ error: msg });
      return;
    }

    const deployUrl = data.url ? `https://${data.url}` : null;
    const saved = mutateStore((s) => {
      const row = {
        id: newId('dep'),
        workspaceId,
        projectId: parsed.data.projectId,
        projectName: parsed.data.projectName,
        provider: 'vercel' as const,
        providerDeploymentId: data.id!,
        url: deployUrl,
        status: data.readyState || 'QUEUED',
        createdBy: req.authUser!.uid,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      s.deployments.unshift(row);
      return row;
    });

    recordUsageEvent({
      ownerUid: req.authUser!.uid,
      workspaceId,
      projectId: parsed.data.projectId,
      projectName: parsed.data.projectName,
      kind: 'deployment',
      inputTokens: 0,
      outputTokens: 0,
      status: 'success',
      durationMs: Date.now() - started,
    });
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, 'deployed to Vercel', parsed.data.projectName);
    res.status(201).json({ deployment: saved });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Vercel deployment request failed.' });
  }
});

apiRouter.get('/workspaces/:workspaceId/deployments/:deploymentId/logs', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId, deploymentId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const creds = getWorkspaceConnectorSecrets(workspaceId, 'vercel');
  if (!creds?.token) {
    res.status(400).json({ error: 'Vercel is not connected.' });
    return;
  }
  try {
    const r = await fetch(
      `https://api.vercel.com/v2/deployments/${encodeURIComponent(deploymentId)}/events${vercelTeamQuery(creds.teamId)}`,
      {
        headers: { Authorization: `Bearer ${creds.token}` },
        redirect: 'error',
      }
    );
    if (!r.ok) {
      res.status(502).json({ error: `Could not fetch deployment logs (HTTP ${r.status}).` });
      return;
    }
    const events = (await r.json()) as Array<{
      type?: string;
      created?: number;
      payload?: { text?: string };
      text?: string;
    }>;
    const lines = (Array.isArray(events) ? events : []).map((ev) => ({
      timestamp: ev.created || Date.now(),
      type: ev.type || 'log',
      text: ev.payload?.text || ev.text || '',
    }));
    res.json({ logs: lines });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch logs.' });
  }
});

const RollbackVercelSchema = z.object({
  deploymentId: z.string().trim().min(1).max(160),
  projectName: z.string().trim().min(1).max(160),
});

apiRouter.post('/workspaces/:workspaceId/deployments/vercel/rollback', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'editor')) return;
  const parsed = RollbackVercelSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid Vercel deployment ID and project name.' });
    return;
  }
  const creds = getWorkspaceConnectorSecrets(workspaceId, 'vercel');
  if (!creds?.token) {
    res.status(400).json({ error: 'Vercel is not connected. Connect Vercel in Integrations first.' });
    return;
  }

  const teamQs = vercelTeamQuery(creds.teamId);
  try {
    // Resolve project ID from Vercel project lookup first
    const projRes = await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(parsed.data.projectName)}${teamQs}`,
      {
        headers: { Authorization: `Bearer ${creds.token}` },
        redirect: 'error',
      }
    );
    const projData = (await projRes.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };
    if (!projRes.ok || !projData.id) {
      res.status(projRes.status >= 400 ? projRes.status : 502).json({
        error: projData.error?.message || `Could not locate Vercel project "${parsed.data.projectName}" for rollback.`,
      });
      return;
    }

    const rollbackRes = await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(projData.id)}/rollback/${encodeURIComponent(parsed.data.deploymentId)}${teamQs}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.token}`,
          'Content-Type': 'application/json',
        },
        redirect: 'error',
      }
    );

    if (!rollbackRes.ok) {
      const errBody = (await rollbackRes.json().catch(() => ({}))) as { error?: { message?: string } };
      res.status(rollbackRes.status >= 400 ? rollbackRes.status : 502).json({
        error: errBody.error?.message || `Vercel Instant Rollback failed (HTTP ${rollbackRes.status}).`,
      });
      return;
    }

    recordActivity(
      workspaceId,
      req.authUser!.uid,
      req.authUser!.email,
      'rolled back Vercel deployment',
      `${parsed.data.projectName} → ${parsed.data.deploymentId}`
    );
    res.json({ ok: true, deploymentId: parsed.data.deploymentId, projectName: parsed.data.projectName });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Vercel rollback request failed.' });
  }
});

apiRouter.get('/workspaces/:workspaceId/deployments/vercel/env', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const project = String(req.query.project || '').trim();
  if (!project) {
    res.status(400).json({ error: 'Specify a Vercel project name or ID.' });
    return;
  }
  const creds = getWorkspaceConnectorSecrets(workspaceId, 'vercel');
  if (!creds?.token) {
    res.status(400).json({ error: 'Vercel is not connected.' });
    return;
  }
  try {
    const r = await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(project)}/env${vercelTeamQuery(creds.teamId)}`,
      { headers: { Authorization: `Bearer ${creds.token}` }, redirect: 'error' }
    );
    if (!r.ok) {
      res.status(400).json({ error: `Could not load environment variables (HTTP ${r.status}).` });
      return;
    }
    const data = (await r.json()) as {
      envs?: Array<{ id: string; key: string; target: string[]; type: string; updatedAt?: number }>;
    };
    res.json({ envs: (data.envs ?? []).map((e) => ({ id: e.id, key: e.key, target: e.target, type: e.type, updatedAt: e.updatedAt })) });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch env vars.' });
  }
});

apiRouter.post('/workspaces/:workspaceId/deployments/vercel/env', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const project = String(req.body?.project || '').trim();
  const key = validateEnvVarKey(String(req.body?.key || ''));
  const value = String(req.body?.value || '');
  const target = Array.isArray(req.body?.target) ? req.body.target : ['production', 'preview'];
  if (!project || !key || !value) {
    res.status(400).json({ error: 'Provide project name, uppercase ENV_KEY, and value.' });
    return;
  }
  const creds = getWorkspaceConnectorSecrets(workspaceId, 'vercel');
  if (!creds?.token) {
    res.status(400).json({ error: 'Vercel is not connected.' });
    return;
  }
  try {
    const r = await fetch(
      `https://api.vercel.com/v10/projects/${encodeURIComponent(project)}/env${vercelTeamQuery(creds.teamId)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ key, value, type: 'encrypted', target }),
        redirect: 'error',
      }
    );
    if (!r.ok) {
      const txt = await r.text();
      res.status(400).json({ error: `Failed to save environment variable (HTTP ${r.status}): ${txt.slice(0, 220)}` });
      return;
    }
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, `added env var ${key} on`, project);
    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Env var request failed.' });
  }
});

apiRouter.delete('/workspaces/:workspaceId/deployments/vercel/env/:envId', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId, envId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const project = String(req.query.project || '').trim();
  if (!project) {
    res.status(400).json({ error: 'Specify project query parameter.' });
    return;
  }
  const creds = getWorkspaceConnectorSecrets(workspaceId, 'vercel');
  if (!creds?.token) {
    res.status(400).json({ error: 'Vercel is not connected.' });
    return;
  }
  try {
    const r = await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(project)}/env/${encodeURIComponent(envId)}${vercelTeamQuery(creds.teamId)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${creds.token}` }, redirect: 'error' }
    );
    if (!r.ok) {
      res.status(400).json({ error: `Failed to delete env var (HTTP ${r.status}).` });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Env var delete failed.' });
  }
});

apiRouter.get('/workspaces/:workspaceId/deployments/vercel/domains', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const project = String(req.query.project || '').trim();
  if (!project) {
    res.status(400).json({ error: 'Specify a Vercel project name or ID.' });
    return;
  }
  const creds = getWorkspaceConnectorSecrets(workspaceId, 'vercel');
  if (!creds?.token) {
    res.status(400).json({ error: 'Vercel is not connected.' });
    return;
  }
  try {
    const r = await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(project)}/domains${vercelTeamQuery(creds.teamId)}`,
      { headers: { Authorization: `Bearer ${creds.token}` }, redirect: 'error' }
    );
    if (!r.ok) {
      res.status(400).json({ error: `Could not load domains (HTTP ${r.status}).` });
      return;
    }
    const data = (await r.json()) as { domains?: Array<{ name: string; verified?: boolean }> };
    res.json({ domains: data.domains ?? [] });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to load domains.' });
  }
});

apiRouter.post('/workspaces/:workspaceId/deployments/vercel/domains', requireAuth, async (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'admin')) return;
  const project = String(req.body?.project || '').trim();
  const domain = validateDomainName(String(req.body?.domain || ''));
  if (!project || !domain) {
    res.status(400).json({ error: 'Provide a project name and valid domain name (e.g. app.example.com).' });
    return;
  }
  const creds = getWorkspaceConnectorSecrets(workspaceId, 'vercel');
  if (!creds?.token) {
    res.status(400).json({ error: 'Vercel is not connected.' });
    return;
  }
  try {
    const r = await fetch(
      `https://api.vercel.com/v10/projects/${encodeURIComponent(project)}/domains${vercelTeamQuery(creds.teamId)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: domain }),
        redirect: 'error',
      }
    );
    if (!r.ok) {
      const txt = await r.text();
      res.status(400).json({ error: `Failed to add domain (HTTP ${r.status}): ${txt.slice(0, 220)}` });
      return;
    }
    const data = await r.json();
    recordActivity(workspaceId, req.authUser!.uid, req.authUser!.email, `added domain ${domain} to`, project);
    res.status(201).json({ domain: data });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Domain request failed.' });
  }
});

// =========================================================================
// LIVE FIGMA DESIGN REFERENCE IMPORT (Uses workspace encrypted token)
// =========================================================================
const FigmaImportSchema = z.object({
  fileUrl: z.string().trim().url().max(600),
});

apiRouter.post(
  '/workspaces/:workspaceId/integrations/figma/file',
  requireAuth,
  async (req: Request, res: Response) => {
    const { workspaceId } = req.params;
    if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
    const parsed = FigmaImportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid Figma file URL (https://www.figma.com/file/... or /design/...).' });
      return;
    }

    let fileKey: string | null = null;
    try {
      const u = new URL(parsed.data.fileUrl);
      const hostOk = u.protocol === 'https:' && (u.hostname === 'www.figma.com' || u.hostname === 'figma.com');
      const m = u.pathname.match(/^\/(?:file|design)\/([a-zA-Z0-9_-]{6,64})(?:\/|$)/);
      if (hostOk && m) fileKey = m[1];
    } catch {
      fileKey = null;
    }
    if (!fileKey) {
      res.status(400).json({ error: 'URL must be an HTTPS Figma file or design link (figma.com/design/<key>/...).' });
      return;
    }

    const creds = getWorkspaceConnectorSecrets(workspaceId, 'figma');
    if (!creds?.accessToken) {
      res.status(400).json({ error: 'Figma is not connected in this workspace yet. Connect it in Integrations first.' });
      return;
    }

    try {
      const r = await fetch(`https://api.figma.com/v1/files/${encodeURIComponent(fileKey)}?depth=2`, {
        headers: { 'X-Figma-Token': creds.accessToken },
        redirect: 'error',
      });
      if (!r.ok) {
        res.status(r.status === 403 || r.status === 404 ? 400 : 502).json({
          error: `Figma API returned HTTP ${r.status}. Verify your token has read access to this file.`,
        });
        return;
      }
      const data = (await r.json()) as {
        name?: string;
        lastModified?: string;
        thumbnailUrl?: string;
        document?: {
          children?: Array<{
            name?: string;
            type?: string;
            children?: Array<{ name?: string; type?: string }>;
          }>;
        };
      };
      const pages = (data.document?.children ?? []).slice(0, 12).map((page) => ({
        name: page.name ?? 'Page',
        frames: (page.children ?? [])
          .filter((child) => child.type === 'FRAME' || child.type === 'SECTION' || child.type === 'COMPONENT')
          .slice(0, 20)
          .map((child) => child.name ?? 'Frame'),
      }));
      res.json({
        file: {
          key: fileKey,
          name: data.name ?? 'Figma Design',
          lastModified: data.lastModified ?? null,
          thumbnailUrl:
            data.thumbnailUrl && data.thumbnailUrl.startsWith('https://') ? data.thumbnailUrl : null,
          pages,
        },
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch Figma file.' });
    }
  }
);

// =========================================================================
// REAL USAGE ANALYTICS (Zero fabricated numbers)
// =========================================================================
apiRouter.get('/workspaces/:workspaceId/analytics', requireAuth, (req: Request, res: Response) => {
  const { workspaceId } = req.params;
  if (!assertWorkspaceRole(req, res, workspaceId, 'viewer')) return;
  const store = readStore();
  const events = store.usageEvents.filter((e) => e.workspaceId === workspaceId);

  const totals = {
    aiRequests: 0,
    builds: 0,
    deployments: 0,
    databaseOps: 0,
    inputTokens: 0,
    outputTokens: 0,
    errorCount: 0,
  };

  const byProjectMap = new Map<
    string,
    { projectId: string; projectName: string; aiRequests: number; builds: number; deployments: number; tokens: number }
  >();
  const dailyMap = new Map<string, { date: string; requests: number; builds: number; deployments: number }>();

  for (const ev of events) {
    if (ev.kind === 'ai_request') totals.aiRequests += 1;
    if (ev.kind === 'build') totals.builds += 1;
    if (ev.kind === 'deployment') totals.deployments += 1;
    if (ev.kind === 'database_op') totals.databaseOps += 1;
    if (ev.status === 'error') totals.errorCount += 1;
    totals.inputTokens += ev.inputTokens;
    totals.outputTokens += ev.outputTokens;

    const proj = byProjectMap.get(ev.projectId) ?? {
      projectId: ev.projectId,
      projectName: ev.projectName,
      aiRequests: 0,
      builds: 0,
      deployments: 0,
      tokens: 0,
    };
    if (ev.kind === 'ai_request') proj.aiRequests += 1;
    if (ev.kind === 'build') proj.builds += 1;
    if (ev.kind === 'deployment') proj.deployments += 1;
    proj.tokens += ev.inputTokens + ev.outputTokens;
    byProjectMap.set(ev.projectId, proj);

    const day = new Date(ev.createdAt).toISOString().slice(0, 10);
    const dayBucket = dailyMap.get(day) ?? { date: day, requests: 0, builds: 0, deployments: 0 };
    if (ev.kind === 'ai_request') dayBucket.requests += 1;
    if (ev.kind === 'build') dayBucket.builds += 1;
    if (ev.kind === 'deployment') dayBucket.deployments += 1;
    dailyMap.set(day, dayBucket);
  }

  const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14);
  const byProject = Array.from(byProjectMap.values()).sort(
    (a, b) => b.aiRequests + b.builds + b.deployments - (a.aiRequests + a.builds + a.deployments)
  );

  // Account limits are explicit configuration values (null = no artificial hard cap enforced locally)
  const limits = {
    maxConnectorsPerWorkspace: CONNECTOR_CATALOG.length,
    connectedConnectors: store.connectors.filter((c) => c.workspaceId === workspaceId && c.status === 'connected').length,
    recordedEvents: events.length,
    externalQuotaNote: 'Gemini, Supabase, and Vercel enforce usage quotas directly inside your connected provider accounts.',
  };

  res.json({
    totals,
    byProject,
    daily,
    recentEvents: events.slice(0, 40),
    limits,
  });
});
