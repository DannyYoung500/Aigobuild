import { apiRequest } from './apiClient';
import type { ScreenshotAttachment } from '../types';

export interface UploadScreenshotResult {
  screenshot: ScreenshotAttachment;
  storageBackend: 'supabase' | 'local-browser';
}

/**
 * Persists a real captured screenshot via the authenticated server route.
 * Uses Supabase Storage when configured on the server; otherwise returns
 * an honest 'local-browser' result keeping the real captured image intact.
 */
export async function persistProjectScreenshot(
  projectId: string,
  payload: ScreenshotAttachment
): Promise<UploadScreenshotResult> {
  try {
    const res = await apiRequest<{
      stored: boolean;
      storageBackend: 'supabase' | 'local-browser';
      screenshot: {
        id: string;
        storagePath?: string;
        url?: string | null;
        sizeBytes: number;
      };
    }>(`/api/projects/${encodeURIComponent(projectId)}/screenshots`, {
      method: 'POST',
      body: {
        id: payload.id,
        dataUrl: payload.dataUrl,
        label: payload.label,
        viewport: payload.viewport,
        width: payload.width,
        height: payload.height,
        annotated: Boolean(payload.annotated),
      },
    });
    return {
      storageBackend: res.storageBackend,
      screenshot: {
        ...payload,
        storageBackend: res.storageBackend,
        storagePath: res.screenshot.storagePath,
        sizeBytes: res.screenshot.sizeBytes || payload.sizeBytes,
        // Prefer real signed URL from Supabase Storage when minted; otherwise keep real captured data URL
        dataUrl: res.screenshot.url || payload.dataUrl,
      },
    };
  } catch {
    return {
      storageBackend: 'local-browser',
      screenshot: {
        ...payload,
        storageBackend: 'local-browser',
      },
    };
  }
}

export function triggerScreenshotDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
