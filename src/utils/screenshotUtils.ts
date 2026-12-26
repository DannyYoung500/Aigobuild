export interface ScreenshotMeta {
  id: string;
  label: string;
  viewport: 'desktop' | 'tablet' | 'mobile';
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  storageBackend?: 'supabase' | 'local-browser';
  storagePath?: string;
  annotated?: boolean;
  createdAt: number;
}

const ALLOWED_IMAGE_DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;

/**
 * Strips executable scripts and inline event handlers from captured iframe HTML
 * so the parent can safely render a static pixel snapshot without allow-same-origin.
 */
export function sanitizeSnapshotHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  return rawHtml
    // Remove script tags and contents
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    // Remove inline event handlers (onclick, onerror, onload, etc.)
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Neutralize javascript: URLs
    .replace(/(href|src|action)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2')
    // Remove nested iframes/objects/embeds for safe deterministic rasterization
    .replace(/<(iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed)\b[^>]*\/?>/gi, '');
}

/**
 * Parses a validated image data URL into MIME type and raw base64 payload.
 */
export function parseImageDataUrl(dataUrl: string): {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  base64: string;
  approxBytes: number;
} | null {
  const match = ALLOWED_IMAGE_DATA_URL.exec((dataUrl || '').trim());
  if (!match) return null;
  const mimeType = match[1] as 'image/png' | 'image/jpeg' | 'image/webp';
  const base64 = match[2];
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const approxBytes = Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
  return { mimeType, base64, approxBytes };
}

/**
 * Formats byte counts concisely for screenshot metadata displays.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Builds a clean, filesystem-safe download filename for a screenshot.
 */
export function buildScreenshotFilename(
  projectName: string,
  viewport: 'desktop' | 'tablet' | 'mobile',
  createdAt: number,
  annotated = false
): string {
  const slug = (projectName || 'aigobuild-project')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'aigobuild-project';
  const ts = new Date(createdAt).toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const tag = annotated ? '-annotated' : '';
  return `${slug}-${viewport}${tag}-${ts}.png`;
}

/**
 * Computes aspect-preserving target dimensions bounded by maxWidth and maxHeight.
 */
export function computeBoundedDimensions(
  width: number,
  height: number,
  maxWidth = 1280,
  maxHeight = 1600
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const scale = Math.min(1, maxWidth / safeW, maxHeight / safeH);
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}
