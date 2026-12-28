import type { TemplateFile, TemplateItem } from '../types';
import { apiRequest } from './apiClient';

export interface TemplatesResponse {
  source: 'supabase' | 'server-store';
  templates: TemplateItem[];
}

export interface TemplatePayload {
  name: string;
  category: TemplateItem['category'];
  stack: string;
  description: string;
  promptHint: string;
  imageUrl?: string;
  schematic: TemplateItem['schematic'];
  files: TemplateFile[];
  published: boolean;
}

export async function listPublishedTemplates(): Promise<TemplatesResponse> {
  const res = await fetch('/api/templates', { cache: 'no-store' });
  if (!res.ok) {
    return { source: 'server-store', templates: [] };
  }
  const data = (await res.json()) as Partial<TemplatesResponse>;
  return {
    source: data.source === 'supabase' ? 'supabase' : 'server-store',
    templates: Array.isArray(data.templates) ? data.templates : [],
  };
}

export async function listOwnerTemplates(): Promise<TemplatesResponse> {
  return apiRequest<TemplatesResponse>('/api/owner/templates');
}

export async function createOwnerTemplate(
  payload: TemplatePayload
): Promise<{ source: 'supabase' | 'server-store'; template: TemplateItem }> {
  return apiRequest<{ source: 'supabase' | 'server-store'; template: TemplateItem }>(
    '/api/owner/templates',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function updateOwnerTemplate(
  id: string,
  patch: Partial<TemplatePayload>
): Promise<{ source: 'supabase' | 'server-store'; template: TemplateItem }> {
  return apiRequest<{ source: 'supabase' | 'server-store'; template: TemplateItem }>(
    `/api/owner/templates/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
}

export async function deleteOwnerTemplate(id: string): Promise<{ ok: boolean; id: string }> {
  return apiRequest<{ ok: boolean; id: string }>(
    `/api/owner/templates/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    }
  );
}
