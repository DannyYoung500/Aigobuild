import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireOwner } from './ownerAuth.ts';
import {
  mutateStore,
  readStore,
  recordOwnerAuditLog,
  type PlatformTemplateRecord,
} from './store.ts';

export const templateRouter = Router();

const VALID_CATEGORIES = [
  'Business Websites',
  'SaaS',
  'Dashboards',
  'Commerce',
  'Marketing',
  'Blogs',
  'Admin Panels',
  'Telegram Mini Apps',
  'Social Platforms',
  'Developer Tools',
  'Portfolios',
] as const;

const VALID_SCHEMATICS = ['grid', 'split', 'columns', 'editorial', 'console', 'catalog'] as const;

const TemplateFileSchema = z.object({
  path: z.string().min(1).max(200),
  content: z.string().max(200_000),
});

function isSafeImageUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 400_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeTemplatePath(raw: string): string | null {
  const normalized = raw.replace(/\\/g, '/').trim().replace(/^\/+/, '');
  if (!normalized || normalized.includes('..') || normalized.includes('\0')) return null;
  if (/^[a-zA-Z]:/.test(normalized)) return null;
  return normalized.slice(0, 180);
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || 'template';
}

const CreateTemplateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.enum(VALID_CATEGORIES),
  stack: z.string().trim().min(1).max(60).optional().default('HTML / CSS / JS'),
  description: z.string().trim().max(600).optional().default(''),
  promptHint: z.string().trim().max(400).optional().default(''),
  imageUrl: z.string().max(400_000).optional().default(''),
  schematic: z.enum(VALID_SCHEMATICS).optional().default('grid'),
  files: z.array(TemplateFileSchema).min(1).max(40),
  published: z.boolean().optional().default(false),
});

const UpdateTemplateSchema = CreateTemplateSchema.partial();

function getSupabaseAdminConfig(): { url: string; serviceRoleKey: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '') || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !serviceRoleKey || !/^https:\/\//i.test(url)) return null;
  return { url, serviceRoleKey };
}

function fromSupabaseRow(row: Record<string, unknown>): PlatformTemplateRecord {
  const rawFiles = Array.isArray(row.files) ? row.files : [];
  return {
    id: String(row.id ?? ''),
    slug: String(row.slug ?? ''),
    name: String(row.name ?? ''),
    category: (VALID_CATEGORIES.includes(row.category as (typeof VALID_CATEGORIES)[number])
      ? row.category
      : 'SaaS') as PlatformTemplateRecord['category'],
    stack: String(row.stack ?? 'HTML / CSS / JS'),
    description: String(row.description ?? ''),
    promptHint: String(row.prompt_hint ?? ''),
    imageUrl: typeof row.image_url === 'string' && row.image_url ? row.image_url : undefined,
    schematic: (VALID_SCHEMATICS.includes(row.schematic as (typeof VALID_SCHEMATICS)[number])
      ? row.schematic
      : 'grid') as PlatformTemplateRecord['schematic'],
    files: rawFiles
      .map((item) => {
        const obj = item as { path?: unknown; content?: unknown };
        const cleanPath = sanitizeTemplatePath(String(obj?.path ?? ''));
        if (!cleanPath) return null;
        return { path: cleanPath, content: String(obj?.content ?? '') };
      })
      .filter((f): f is { path: string; content: string } => f !== null),
    published: Boolean(row.published),
    createdBy: String(row.created_by ?? ''),
    createdAt: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).getTime() : Date.now(),
  };
}

function toSupabaseRow(tpl: PlatformTemplateRecord) {
  return {
    id: tpl.id,
    slug: tpl.slug,
    name: tpl.name,
    category: tpl.category,
    stack: tpl.stack,
    description: tpl.description,
    prompt_hint: tpl.promptHint,
    image_url: tpl.imageUrl || null,
    schematic: tpl.schematic,
    files: tpl.files,
    published: tpl.published,
    created_by: tpl.createdBy,
    created_at: new Date(tpl.createdAt).toISOString(),
    updated_at: new Date(tpl.updatedAt).toISOString(),
  };
}

async function fetchTemplatesFromBackend(publishedOnly: boolean): Promise<{
  source: 'supabase' | 'server-store';
  templates: PlatformTemplateRecord[];
}> {
  const sb = getSupabaseAdminConfig();
  if (sb) {
    const query = publishedOnly
      ? 'select=*&published=eq.true&order=updated_at.desc'
      : 'select=*&order=updated_at.desc';
    const resp = await fetch(`${sb.url}/rest/v1/platform_templates?${query}`, {
      headers: {
        apikey: sb.serviceRoleKey,
        Authorization: `Bearer ${sb.serviceRoleKey}`,
        Accept: 'application/json',
      },
    });
    if (!resp.ok) {
      throw new Error(`Supabase template read failed (HTTP ${resp.status}).`);
    }
    const rows = (await resp.json()) as Record<string, unknown>[];
    return {
      source: 'supabase',
      templates: rows.map(fromSupabaseRow),
    };
  }

  const store = readStore();
  const list = Array.isArray(store.platformTemplates) ? store.platformTemplates : [];
  const filtered = publishedOnly ? list.filter((t) => t.published) : list;
  return {
    source: 'server-store',
    templates: [...filtered].sort((a, b) => b.updatedAt - a.updatedAt),
  };
}

// Public Gallery: returns ONLY templates explicitly published by the owner.
templateRouter.get('/templates', async (_req: Request, res: Response) => {
  try {
    const result = await fetchTemplatesFromBackend(true);
    res.json({
      source: result.source,
      templates: result.templates.map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        stack: t.stack,
        description: t.description,
        promptHint: t.promptHint,
        imageUrl: t.imageUrl,
        schematic: t.schematic,
        files: t.files,
        published: t.published,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      })),
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Could not load published templates.',
    });
  }
});

// Owner Template Management (all drafts + published)
templateRouter.get('/owner/templates', requireOwner, async (_req: Request, res: Response) => {
  try {
    const result = await fetchTemplatesFromBackend(false);
    res.json({
      source: result.source,
      templates: result.templates,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Could not load platform templates.',
    });
  }
});

templateRouter.post('/owner/templates', requireOwner, async (req: Request, res: Response) => {
  const parsed = CreateTemplateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid template data.' });
    return;
  }

  const data = parsed.data;
  if (!isSafeImageUrl(data.imageUrl || '')) {
    res.status(400).json({ error: 'Image URL must be https://, http://, or a PNG/JPEG/WebP data URI.' });
    return;
  }

  const cleanFiles = data.files
    .map((f) => {
      const cleanPath = sanitizeTemplatePath(f.path);
      return cleanPath ? { path: cleanPath, content: f.content } : null;
    })
    .filter((f): f is { path: string; content: string } => f !== null);

  if (cleanFiles.length === 0) {
    res.status(400).json({ error: 'At least one valid source file is required.' });
    return;
  }

  const owner = req.authUser!;
  const now = Date.now();
  const id = `tpl_${crypto.randomBytes(8).toString('hex')}`;
  const slug = `${slugify(data.name)}-${id.slice(-4)}`;

  const record: PlatformTemplateRecord = {
    id,
    slug,
    name: data.name,
    category: data.category,
    stack: data.stack,
    description: data.description,
    promptHint: data.promptHint,
    imageUrl: data.imageUrl?.trim() || undefined,
    schematic: data.schematic,
    files: cleanFiles,
    published: data.published,
    createdBy: owner.email || owner.uid,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const sb = getSupabaseAdminConfig();
    if (sb) {
      const resp = await fetch(`${sb.url}/rest/v1/platform_templates`, {
        method: 'POST',
        headers: {
          apikey: sb.serviceRoleKey,
          Authorization: `Bearer ${sb.serviceRoleKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(toSupabaseRow(record)),
      });
      if (!resp.ok) {
        const msg = await resp.text().catch(() => '');
        res.status(502).json({ error: `Failed to save template in Supabase (HTTP ${resp.status}). ${msg.slice(0, 120)}` });
        return;
      }
      const rows = (await resp.json()) as Record<string, unknown>[];
      recordOwnerAuditLog({
        actorUid: owner.uid,
        actorEmail: owner.email || '',
        action: 'template_created',
        resourceType: 'platform_template',
        resourceId: record.id,
        details: `Created template "${record.name}" (published=${record.published}) in Supabase.`,
        outcome: 'success',
      });
      res.status(201).json({ source: 'supabase', template: fromSupabaseRow(rows[0] || toSupabaseRow(record)) });
      return;
    }

    mutateStore((s) => {
      if (!Array.isArray(s.platformTemplates)) s.platformTemplates = [];
      s.platformTemplates.unshift(record);
    });
    recordOwnerAuditLog({
      actorUid: owner.uid,
      actorEmail: owner.email || '',
      action: 'template_created',
      resourceType: 'platform_template',
      resourceId: record.id,
      details: `Created template "${record.name}" (published=${record.published}).`,
      outcome: 'success',
    });
    res.status(201).json({ source: 'server-store', template: record });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Could not create template.',
    });
  }
});

templateRouter.patch('/owner/templates/:id', requireOwner, async (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  if (!id || id.length > 100 || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    res.status(400).json({ error: 'Invalid template ID.' });
    return;
  }

  const parsed = UpdateTemplateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
    return;
  }

  const patch = parsed.data;
  if (patch.imageUrl !== undefined && !isSafeImageUrl(patch.imageUrl)) {
    res.status(400).json({ error: 'Image URL must be https://, http://, or a PNG/JPEG/WebP data URI.' });
    return;
  }

  let cleanFiles: Array<{ path: string; content: string }> | undefined;
  if (patch.files !== undefined) {
    cleanFiles = patch.files
      .map((f) => {
        const cleanPath = sanitizeTemplatePath(f.path);
        return cleanPath ? { path: cleanPath, content: f.content } : null;
      })
      .filter((f): f is { path: string; content: string } => f !== null);
    if (cleanFiles.length === 0) {
      res.status(400).json({ error: 'At least one valid source file is required.' });
      return;
    }
  }

  const owner = req.authUser!;
  const now = Date.now();

  try {
    const sb = getSupabaseAdminConfig();
    if (sb) {
      const body: Record<string, unknown> = { updated_at: new Date(now).toISOString() };
      if (patch.name !== undefined) body.name = patch.name;
      if (patch.category !== undefined) body.category = patch.category;
      if (patch.stack !== undefined) body.stack = patch.stack;
      if (patch.description !== undefined) body.description = patch.description;
      if (patch.promptHint !== undefined) body.prompt_hint = patch.promptHint;
      if (patch.imageUrl !== undefined) body.image_url = patch.imageUrl.trim() || null;
      if (patch.schematic !== undefined) body.schematic = patch.schematic;
      if (cleanFiles !== undefined) body.files = cleanFiles;
      if (patch.published !== undefined) body.published = patch.published;

      const resp = await fetch(
        `${sb.url}/rest/v1/platform_templates?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          headers: {
            apikey: sb.serviceRoleKey,
            Authorization: `Bearer ${sb.serviceRoleKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify(body),
        }
      );
      if (!resp.ok) {
        res.status(502).json({ error: `Failed to update template in Supabase (HTTP ${resp.status}).` });
        return;
      }
      const rows = (await resp.json()) as Record<string, unknown>[];
      if (!rows.length) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }
      recordOwnerAuditLog({
        actorUid: owner.uid,
        actorEmail: owner.email || '',
        action: 'template_updated',
        resourceType: 'platform_template',
        resourceId: id,
        details: `Updated template ${id}.`,
        outcome: 'success',
      });
      res.json({ source: 'supabase', template: fromSupabaseRow(rows[0]) });
      return;
    }

    let updated: PlatformTemplateRecord | null = null;
    mutateStore((s) => {
      if (!Array.isArray(s.platformTemplates)) s.platformTemplates = [];
      const idx = s.platformTemplates.findIndex((t) => t.id === id);
      if (idx === -1) return;
      const cur = s.platformTemplates[idx];
      updated = {
        ...cur,
        name: patch.name !== undefined ? patch.name : cur.name,
        category: patch.category !== undefined ? patch.category : cur.category,
        stack: patch.stack !== undefined ? patch.stack : cur.stack,
        description: patch.description !== undefined ? patch.description : cur.description,
        promptHint: patch.promptHint !== undefined ? patch.promptHint : cur.promptHint,
        imageUrl: patch.imageUrl !== undefined ? patch.imageUrl.trim() || undefined : cur.imageUrl,
        schematic: patch.schematic !== undefined ? patch.schematic : cur.schematic,
        files: cleanFiles !== undefined ? cleanFiles : cur.files,
        published: patch.published !== undefined ? patch.published : cur.published,
        updatedAt: now,
      };
      s.platformTemplates[idx] = updated;
    });

    if (!updated) {
      res.status(404).json({ error: 'Template not found.' });
      return;
    }

    recordOwnerAuditLog({
      actorUid: owner.uid,
      actorEmail: owner.email || '',
      action: 'template_updated',
      resourceType: 'platform_template',
      resourceId: id,
      details: `Updated template ${id}.`,
      outcome: 'success',
    });
    res.json({ source: 'server-store', template: updated });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Could not update template.',
    });
  }
});

templateRouter.delete('/owner/templates/:id', requireOwner, async (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  if (!id || id.length > 100 || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    res.status(400).json({ error: 'Invalid template ID.' });
    return;
  }

  const owner = req.authUser!;
  try {
    const sb = getSupabaseAdminConfig();
    if (sb) {
      const resp = await fetch(
        `${sb.url}/rest/v1/platform_templates?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: sb.serviceRoleKey,
            Authorization: `Bearer ${sb.serviceRoleKey}`,
          },
        }
      );
      if (!resp.ok) {
        res.status(502).json({ error: `Failed to delete template in Supabase (HTTP ${resp.status}).` });
        return;
      }
      recordOwnerAuditLog({
        actorUid: owner.uid,
        actorEmail: owner.email || '',
        action: 'template_deleted',
        resourceType: 'platform_template',
        resourceId: id,
        details: `Deleted template ${id} from Supabase.`,
        outcome: 'success',
      });
      res.json({ ok: true, id });
      return;
    }

    let removed = false;
    mutateStore((s) => {
      if (!Array.isArray(s.platformTemplates)) s.platformTemplates = [];
      const before = s.platformTemplates.length;
      s.platformTemplates = s.platformTemplates.filter((t) => t.id !== id);
      removed = s.platformTemplates.length < before;
    });
    if (!removed) {
      res.status(404).json({ error: 'Template not found.' });
      return;
    }
    recordOwnerAuditLog({
      actorUid: owner.uid,
      actorEmail: owner.email || '',
      action: 'template_deleted',
      resourceType: 'platform_template',
      resourceId: id,
      details: `Deleted template ${id}.`,
      outcome: 'success',
    });
    res.json({ ok: true, id });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Could not delete template.',
    });
  }
});
