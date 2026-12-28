import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { tryExtractAuth } from './auth.ts';

export const importRouter = Router();

const UrlImportSchema = z.object({
  url: z.string().trim().url().max(1000),
});

function isBlockedHostname(rawHost: string): boolean {
  const host = rawHost.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '::1' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

const MAX_BYTES = 1_000_000;

importRouter.post('/url', async (req: Request, res: Response) => {
  const user = await tryExtractAuth(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required to import websites.' });
    return;
  }

  const parsed = UrlImportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid http:// or https:// URL.' });
    return;
  }

  let target: URL;
  try {
    target = new URL(parsed.data.url);
  } catch {
    res.status(400).json({ error: 'Invalid URL format.' });
    return;
  }

  if (target.protocol !== 'https:' && target.protocol !== 'http:') {
    res.status(400).json({ error: 'Only HTTP and HTTPS website URLs are supported.' });
    return;
  }
  if (isBlockedHostname(target.hostname)) {
    res.status(400).json({ error: 'Private, loopback, and internal addresses cannot be imported.' });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const upstream = await fetch(target.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': 'AigoBuild-Importer/1.0',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
      },
      redirect: 'manual',
      signal: controller.signal,
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      res.status(400).json({
        error: 'The target URL redirected. Please paste the final destination URL directly.',
      });
      return;
    }

    if (!upstream.ok) {
      res.status(502).json({ error: `Website returned HTTP ${upstream.status}.` });
      return;
    }

    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      res.status(400).json({ error: `Expected HTML content, received "${contentType || 'unknown'}".` });
      return;
    }

    const rawText = await upstream.text();
    const html = rawText.length > MAX_BYTES ? rawText.slice(0, MAX_BYTES) : rawText;

    // Strip executable inline script tags before returning for safe sandbox import
    const titleMatch = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i);
    const descMatch = html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,300})["']/i
    );
    const sanitizedHtml = html.replace(/<script\b[\s\S]*?<\/script>/gi, '');

    res.json({
      url: target.toString(),
      title: titleMatch ? titleMatch[1].trim() : target.hostname,
      description: descMatch ? descMatch[1].trim() : `Imported from ${target.hostname}`,
      html: sanitizedHtml,
      truncated: rawText.length > MAX_BYTES,
      scriptsStripped: sanitizedHtml !== html,
    });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Website request timed out after 8 seconds.'
          : err instanceof Error
            ? err.message
            : 'Failed to fetch website.',
    });
  } finally {
    clearTimeout(timeout);
  }
});
