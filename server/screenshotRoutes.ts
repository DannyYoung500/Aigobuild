import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import { tryExtractAuth } from './auth.ts';

const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB cap for safe storage & AI multimodal payloads

const UploadScreenshotSchema = z.object({
  id: z.string().min(4).max(96).regex(/^[a-zA-Z0-9_-]+$/),
  dataUrl: z.string().min(32).max(6_500_000),
  label: z.string().min(1).max(120).optional().default('Preview capture'),
  viewport: z.enum(['desktop', 'tablet', 'mobile']).optional().default('desktop'),
  width: z.number().int().min(1).max(4096),
  height: z.number().int().min(1).max(8192),
  conversationId: z.string().max(120).optional(),
  messageId: z.string().max(120).optional(),
  annotated: z.boolean().optional().default(false),
});

function getSupabaseServerConfig(): { url: string; serviceRoleKey: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '') || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !serviceRoleKey || !url.startsWith('https://')) {
    return null;
  }
  return { url, serviceRoleKey };
}

function safeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120 || !/^[a-zA-Z0-9_-]+$/.test(trimmed)) return null;
  return trimmed;
}

function decodeDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer } | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1];
  if (!ALLOWED_MIMES.has(mimeType)) return null;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null;
  return { mimeType, buffer };
}

export const screenshotRouter = express.Router();

/**
 * Honest backend status endpoint for screenshot storage.
 */
screenshotRouter.get('/screenshots/status', (_req: Request, res: Response) => {
  const sb = getSupabaseServerConfig();
  res.json({
    supabaseStorageConfigured: Boolean(sb),
    bucket: 'project-screenshots',
    maxSizeBytes: MAX_IMAGE_BYTES,
  });
});

/**
 * List persisted screenshots for a project from Supabase when configured.
 */
screenshotRouter.get('/projects/:projectId/screenshots', async (req: Request, res: Response) => {
  const authUser = await tryExtractAuth(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required to list project screenshots.' });
    return;
  }
  const projectId = safeId(String(req.params.projectId ?? ''));
  if (!projectId) {
    res.status(400).json({ error: 'Invalid project identifier.' });
    return;
  }

  const sb = getSupabaseServerConfig();
  if (!sb) {
    res.json({ storageBackend: 'local-browser', screenshots: [] });
    return;
  }

  try {
    const queryUrl = `${sb.url}/rest/v1/project_screenshots?project_id=eq.${encodeURIComponent(
      projectId
    )}&owner_id=eq.${encodeURIComponent(authUser.uid)}&order=created_at.desc&limit=40`;
    const resp = await fetch(queryUrl, {
      headers: {
        apikey: sb.serviceRoleKey,
        Authorization: `Bearer ${sb.serviceRoleKey}`,
      },
    });
    if (!resp.ok) {
      res.status(502).json({ error: `Could not query Supabase screenshots (HTTP ${resp.status}).` });
      return;
    }
    const rows = (await resp.json()) as Array<{
      id: string;
      project_id: string;
      storage_path: string;
      label: string;
      viewport: 'desktop' | 'tablet' | 'mobile';
      width: number;
      height: number;
      mime_type: string;
      size_bytes: number;
      annotated: boolean;
      created_at: string;
    }>;

    // Mint short-lived signed URLs for private bucket reads
    const screenshots = await Promise.all(
      rows.map(async (row) => {
        let signedUrl: string | null = null;
        try {
          const signResp = await fetch(
            `${sb.url}/storage/v1/object/sign/project-screenshots/${row.storage_path
              .split('/')
              .map(encodeURIComponent)
              .join('/')}`,
            {
              method: 'POST',
              headers: {
                apikey: sb.serviceRoleKey,
                Authorization: `Bearer ${sb.serviceRoleKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ expiresIn: 3600 }),
            }
          );
          if (signResp.ok) {
            const signData = (await signResp.json()) as { signedURL?: string };
            if (signData.signedURL) {
              signedUrl = `${sb.url}/storage/v1${signData.signedURL}`;
            }
          }
        } catch {
          signedUrl = null;
        }
        return {
          id: row.id,
          projectId: row.project_id,
          storagePath: row.storage_path,
          url: signedUrl,
          label: row.label,
          viewport: row.viewport,
          width: row.width,
          height: row.height,
          mimeType: row.mime_type,
          sizeBytes: row.size_bytes,
          annotated: row.annotated,
          createdAt: Date.parse(row.created_at) || Date.now(),
          storageBackend: 'supabase' as const,
        };
      })
    );

    res.json({ storageBackend: 'supabase', screenshots });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to load screenshots from Supabase.',
    });
  }
});

/**
 * Upload a real captured preview screenshot to Supabase Storage (if configured)
 * and return normalized attachment metadata. Never returns fake URLs.
 */
screenshotRouter.post('/projects/:projectId/screenshots', async (req: Request, res: Response) => {
  const authUser = await tryExtractAuth(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required to upload screenshots.' });
    return;
  }
  const projectId = safeId(String(req.params.projectId ?? ''));
  if (!projectId) {
    res.status(400).json({ error: 'Invalid project identifier.' });
    return;
  }

  const parsed = UploadScreenshotSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid screenshot payload.' });
    return;
  }

  const decoded = decodeDataUrl(parsed.data.dataUrl);
  if (!decoded) {
    res.status(400).json({
      error: 'Unsupported or oversized image. Use PNG, JPEG, or WebP under 4 MB.',
    });
    return;
  }

  const ext = decoded.mimeType === 'image/jpeg' ? 'jpg' : decoded.mimeType === 'image/webp' ? 'webp' : 'png';
  const storagePath = `${authUser.uid}/${projectId}/${parsed.data.id}.${ext}`;
  const sb = getSupabaseServerConfig();

  if (!sb) {
    // Honest fallback: Supabase credentials aren't configured in this runtime yet.
    // Return the real validated metadata so the client stores the real data URI cleanly in project state.
    res.status(200).json({
      stored: true,
      storageBackend: 'local-browser',
      screenshot: {
        id: parsed.data.id,
        projectId,
        storagePath: `local/${projectId}/${parsed.data.id}.${ext}`,
        label: parsed.data.label,
        viewport: parsed.data.viewport,
        width: parsed.data.width,
        height: parsed.data.height,
        mimeType: decoded.mimeType,
        sizeBytes: decoded.buffer.length,
        annotated: parsed.data.annotated,
        createdAt: Date.now(),
        storageBackend: 'local-browser',
      },
    });
    return;
  }

  try {
    const uploadResp = await fetch(
      `${sb.url}/storage/v1/object/project-screenshots/${storagePath
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`,
      {
        method: 'POST',
        headers: {
          apikey: sb.serviceRoleKey,
          Authorization: `Bearer ${sb.serviceRoleKey}`,
          'Content-Type': decoded.mimeType,
          'x-upsert': 'true',
        },
        body: new Uint8Array(decoded.buffer),
      }
    );

    if (!uploadResp.ok) {
      const detail = await uploadResp.text();
      res.status(502).json({
        error: `Supabase Storage upload failed (HTTP ${uploadResp.status}): ${detail.slice(0, 180)}`,
      });
      return;
    }

    // Insert metadata row
    await fetch(`${sb.url}/rest/v1/project_screenshots`, {
      method: 'POST',
      headers: {
        apikey: sb.serviceRoleKey,
        Authorization: `Bearer ${sb.serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        id: parsed.data.id,
        project_id: projectId,
        conversation_id: parsed.data.conversationId || null,
        message_id: parsed.data.messageId || null,
        owner_id: authUser.uid,
        storage_path: storagePath,
        label: parsed.data.label,
        viewport: parsed.data.viewport,
        width: parsed.data.width,
        height: parsed.data.height,
        mime_type: decoded.mimeType,
        size_bytes: decoded.buffer.length,
        annotated: parsed.data.annotated,
      }),
    });

    // Update project's latest screenshot reference (best-effort)
    const signResp = await fetch(
      `${sb.url}/storage/v1/object/sign/project-screenshots/${storagePath
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`,
      {
        method: 'POST',
        headers: {
          apikey: sb.serviceRoleKey,
          Authorization: `Bearer ${sb.serviceRoleKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ expiresIn: 3600 }),
      }
    );
    const signData = signResp.ok ? ((await signResp.json()) as { signedURL?: string }) : {};
    const signedUrl = signData.signedURL ? `${sb.url}/storage/v1${signData.signedURL}` : null;

    res.status(201).json({
      stored: true,
      storageBackend: 'supabase',
      screenshot: {
        id: parsed.data.id,
        projectId,
        storagePath,
        url: signedUrl,
        label: parsed.data.label,
        viewport: parsed.data.viewport,
        width: parsed.data.width,
        height: parsed.data.height,
        mimeType: decoded.mimeType,
        sizeBytes: decoded.buffer.length,
        annotated: parsed.data.annotated,
        createdAt: Date.now(),
        storageBackend: 'supabase',
      },
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Screenshot upload failed.',
    });
  }
});

/**
 * Delete a screenshot from Supabase Storage and metadata table.
 */
screenshotRouter.delete(
  '/projects/:projectId/screenshots/:screenshotId',
  async (req: Request, res: Response) => {
    const authUser = await tryExtractAuth(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const projectId = safeId(String(req.params.projectId ?? ''));
    const screenshotId = safeId(String(req.params.screenshotId ?? ''));
    if (!projectId || !screenshotId) {
      res.status(400).json({ error: 'Invalid identifier.' });
      return;
    }
    const sb = getSupabaseServerConfig();
    if (!sb) {
      res.json({ deleted: true, storageBackend: 'local-browser' });
      return;
    }

    try {
      const findResp = await fetch(
        `${sb.url}/rest/v1/project_screenshots?id=eq.${encodeURIComponent(
          screenshotId
        )}&project_id=eq.${encodeURIComponent(projectId)}&owner_id=eq.${encodeURIComponent(
          authUser.uid
        )}&select=storage_path`,
        {
          headers: {
            apikey: sb.serviceRoleKey,
            Authorization: `Bearer ${sb.serviceRoleKey}`,
          },
        }
      );
      if (findResp.ok) {
        const rows = (await findResp.json()) as Array<{ storage_path: string }>;
        if (rows[0]?.storage_path) {
          await fetch(`${sb.url}/storage/v1/object/project-screenshots`, {
            method: 'DELETE',
            headers: {
              apikey: sb.serviceRoleKey,
              Authorization: `Bearer ${sb.serviceRoleKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ prefixes: [rows[0].storage_path] }),
          });
        }
      }
      await fetch(
        `${sb.url}/rest/v1/project_screenshots?id=eq.${encodeURIComponent(
          screenshotId
        )}&owner_id=eq.${encodeURIComponent(authUser.uid)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: sb.serviceRoleKey,
            Authorization: `Bearer ${sb.serviceRoleKey}`,
          },
        }
      );
      res.json({ deleted: true, storageBackend: 'supabase' });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not delete screenshot.',
      });
    }
  }
);
