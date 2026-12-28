import { supabase } from '../lib/supabase';
import type {
  AiMode,
  Project,
  ProjectFile,
  ProjectMessage,
  ProjectStatus,
  ProjectType,
  ReasoningLevel,
  ThemeMode,
  UserPreferences,
  UserProfile,
} from '../types';
import { detectLanguage, encodeFileId, sanitizeFilePath } from '../utils/fileParser';
import { requireUserId } from './storageAuth';


export const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  defaultMode: 'plan',
  defaultReasoning: 'medium',
  autoPreview: true,
};

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function toMillis(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured. Please try again later.');
  return supabase;
}

export function loadLocalPreferences(): UserPreferences { return DEFAULT_PREFS; }

export function saveLocalPreferences(_prefs: UserPreferences): void { /* Authenticated preferences are persisted in Supabase profiles. */ }








function mapProject(row: Record<string, unknown>): Project {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    name: String(row.name),
    description: String(row.description ?? ''),
    templateId: typeof row.template_id === 'string' ? row.template_id : undefined,
    iconUrl: typeof row.icon_url === 'string' ? row.icon_url : undefined,
    projectType: typeof row.project_type === 'string' ? row.project_type as ProjectType : undefined,
    mode: row.mode === 'build' ? 'build' : 'plan',
    entryFile: String(row.entry_file ?? 'index.html'),
    fileCount: Number(row.file_count ?? 0),
    status: (row.status === 'ready' || row.status === 'error' ? row.status : 'draft') as ProjectStatus,
    createdAt: toMillis(row.created_at),
    updatedAt: toMillis(row.updated_at),
    pinned: Boolean(row.pinned),
    archived: Boolean(row.archived),
    latestScreenshotUrl: typeof row.latest_screenshot_url === 'string' ? row.latest_screenshot_url : undefined,
  };
}

export async function ensureUserProfile(uid: string, displayName: string, email: string): Promise<UserProfile> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .upsert({ id: uid, display_name: displayName.trim().slice(0, 80) || 'Builder', email }, { onConflict: 'id' })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return {
    uid,
    displayName: String(data.display_name ?? 'Builder'),
    email: String(data.email ?? email),
    theme: data.theme === 'light' ? 'light' : 'dark',
    defaultMode: data.default_mode === 'build' ? 'build' : 'plan',
    defaultReasoning: (data.default_reasoning === 'low' || data.default_reasoning === 'high' ? data.default_reasoning : 'medium') as ReasoningLevel,
    autoPreview: Boolean(data.auto_preview),
    createdAt: toMillis(data.created_at),
    updatedAt: toMillis(data.updated_at),
  };
}

export async function updateUserProfileRemote(uid: string, patch: Partial<UserPreferences> & { displayName?: string }): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.theme !== undefined) payload.theme = patch.theme;
  if (patch.defaultMode !== undefined) payload.default_mode = patch.defaultMode;
  if (patch.defaultReasoning !== undefined) payload.default_reasoning = patch.defaultReasoning;
  if (patch.autoPreview !== undefined) payload.auto_preview = patch.autoPreview;
  if (patch.displayName !== undefined) payload.display_name = patch.displayName.slice(0, 80);
  if (Object.keys(payload).length === 0) return;
  const { error } = await requireSupabase().from('profiles').update(payload).eq('id', uid);
  if (error) throw new Error(error.message);
}

export async function listProjects(uid: string | null): Promise<Project[]> {
  if (!uid) return [];
  const { data, error } = await requireSupabase()
    .from('projects').select('*').eq('owner_id', uid).order('updated_at', { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapProject(row as Record<string, unknown>));
}

export async function createProject(
  uid: string | null,
  input: {
    name: string; description?: string; templateId?: string; iconUrl?: string;
    projectType?: ProjectType; mode?: AiMode; files?: Array<{ path: string; content: string }>;
  }
): Promise<{ project: Project; files: ProjectFile[] }> {
  const ownerId = requireUserId(uid);
  const id = makeId('proj');
  const now = Date.now();
  const safeName = input.name.trim().slice(0, 100) || 'Untitled Project';
  const safeDesc = (input.description ?? '').trim().slice(0, 400);
  const mode: AiMode = input.mode === 'build' ? 'build' : 'plan';
  const normalizedFiles: ProjectFile[] = (input.files ?? []).map((file) => {
    const path = sanitizeFilePath(file.path);
    if (!path) return null;
    return { id: encodeFileId(path), path, language: detectLanguage(path), content: file.content.slice(0, 200000), updatedAt: now };
  }).filter((file): file is ProjectFile => file !== null);
  const status: ProjectStatus = normalizedFiles.some((file) => file.path === 'index.html') ? 'ready' : 'draft';
  const project: Project = {
    id, ownerId, name: safeName, description: safeDesc,
    templateId: input.templateId, iconUrl: input.iconUrl, projectType: input.projectType,
    mode, entryFile: 'index.html', fileCount: normalizedFiles.length, status,
    createdAt: now, updatedAt: now,
  };

  const client = requireSupabase();
  const { error: projectError } = await client.from('projects').insert({
    id, owner_id: ownerId, name: safeName, description: safeDesc,
    template_id: input.templateId ?? null, icon_url: input.iconUrl ?? null,
    project_type: input.projectType ?? null, mode, entry_file: 'index.html',
    file_count: normalizedFiles.length, status,
  });
  if (projectError) throw new Error(projectError.message);

  if (normalizedFiles.length) {
    const rows = normalizedFiles.map((file) => ({
      id: file.id, project_id: id, owner_id: ownerId, path: file.path,
      language: file.language, content: file.content,
    }));
    const { error } = await client.from('project_files').insert(rows);
    if (error) {
      await client.from('projects').delete().eq('id', id).eq('owner_id', ownerId);
      throw new Error(error.message);
    }
  }
  return { project, files: normalizedFiles };
}

export async function duplicateProjectRecord(uid: string | null, source: Project): Promise<Project> {
  const files = await listProjectFiles(uid, source.id);
  const created = await createProject(uid, {
    name: (source.name + ' copy').slice(0, 100),
    description: source.description,
    templateId: source.templateId,
    iconUrl: source.iconUrl,
    projectType: source.projectType,
    mode: source.mode,
    files: files.map((file) => ({ path: file.path, content: file.content })),
  });
  return created.project;
}

export async function updateProjectMeta(
  uid: string | null,
  projectId: string,
  updates: Partial<Pick<Project, 'name' | 'description' | 'mode' | 'entryFile' | 'fileCount' | 'status' | 'iconUrl' | 'projectType' | 'pinned' | 'archived' | 'latestScreenshotUrl'>>
): Promise<void> {
  const ownerId = requireUserId(uid);
  const payload: Record<string, unknown> = {};
  if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 100);
  if (updates.description !== undefined) payload.description = updates.description.slice(0, 400);
  if (updates.mode !== undefined) payload.mode = updates.mode;
  if (updates.entryFile !== undefined) payload.entry_file = updates.entryFile.slice(0, 160);
  if (updates.fileCount !== undefined) payload.file_count = Math.max(0, Math.min(100, Math.round(updates.fileCount)));
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.iconUrl !== undefined) payload.icon_url = updates.iconUrl.slice(0, 280000);
  if (updates.projectType !== undefined) payload.project_type = updates.projectType;
  if ('pinned' in updates) payload.pinned = Boolean((updates as { pinned?: boolean }).pinned);
  if ('archived' in updates) payload.archived = Boolean((updates as { archived?: boolean }).archived);
  if ('latestScreenshotUrl' in updates) payload.latest_screenshot_url = updates.latestScreenshotUrl?.slice(0, 280000) ?? null;
  payload.updated_at = new Date().toISOString();
  const { error } = await requireSupabase().from('projects').update(payload).eq('id', projectId).eq('owner_id', ownerId);
  if (error) throw new Error(error.message);
}

export async function deleteProject(uid: string | null, projectId: string): Promise<void> {
  const ownerId = requireUserId(uid);
  const client = requireSupabase();
  const files = await client.from('project_files').delete().eq('project_id', projectId).eq('owner_id', ownerId);
  if (files.error) throw new Error(files.error.message);
  const messages = await client.from('project_messages').delete().eq('project_id', projectId).eq('owner_id', ownerId);
  if (messages.error) throw new Error(messages.error.message);
  const project = await client.from('projects').delete().eq('id', projectId).eq('owner_id', ownerId);
  if (project.error) throw new Error(project.error.message);
}

export async function listProjectFiles(uid: string | null, projectId: string): Promise<ProjectFile[]> {
  if (!uid) return [];
  const { data, error } = await requireSupabase()
    .from('project_files').select('*').eq('project_id', projectId).eq('owner_id', uid).order('path');
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: String(row.id), path: String(row.path), language: String(row.language ?? 'text'),
    content: String(row.content ?? ''), updatedAt: toMillis(row.updated_at),
  }));
}

export async function saveProjectFiles(uid: string | null, projectId: string, files: ProjectFile[]): Promise<void> {
  const ownerId = requireUserId(uid);
  const client = requireSupabase();
  const rows = files.slice(0, 100).map((file) => ({
    id: file.id, project_id: projectId, owner_id: ownerId, path: file.path.slice(0, 200),
    language: file.language.slice(0, 40), content: file.content.slice(0, 200000),
  }));
  if (rows.length) {
    const { error } = await client.from('project_files').upsert(rows, { onConflict: 'project_id,id' });
    if (error) throw new Error(error.message);
  }
  const { error } = await client.from('projects').update({
    file_count: rows.length, updated_at: new Date().toISOString(),
  }).eq('id', projectId).eq('owner_id', ownerId);
  if (error) throw new Error(error.message);
}

export async function deleteProjectFile(uid: string | null, projectId: string, fileId: string): Promise<void> {
  const ownerId = requireUserId(uid);
  const { error } = await requireSupabase().from('project_files').delete()
    .eq('project_id', projectId).eq('id', fileId).eq('owner_id', ownerId);
  if (error) throw new Error(error.message);
}

export async function listProjectMessages(uid: string | null, projectId: string): Promise<ProjectMessage[]> {
  if (!uid) return [];
  const { data, error } = await requireSupabase().from('project_messages').select('*')
    .eq('project_id', projectId).eq('owner_id', uid).order('created_at', { ascending: true }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: String(row.id),
    role: row.role === 'assistant' ? 'assistant' : 'user',
    mode: row.mode === 'build' ? 'build' : 'plan',
    content: String(row.content ?? ''),
    filePaths: Array.isArray(row.file_paths) ? row.file_paths.map(String) : [],
    errorMessage: typeof row.error_message === 'string' ? row.error_message : undefined,
    createdAt: toMillis(row.created_at),
  }));
}

export async function saveProjectMessage(
  uid: string | null,
  projectId: string,
  message: Omit<ProjectMessage, 'id' | 'createdAt'>
): Promise<ProjectMessage> {
  const ownerId = requireUserId(uid);
  const full: ProjectMessage = { ...message, id: makeId('msg'), createdAt: Date.now() };
  const { error } = await requireSupabase().from('project_messages').insert({
    id: full.id, project_id: projectId, owner_id: ownerId, role: full.role,
    mode: full.mode, content: full.content.slice(0, 60000),
    file_paths: full.filePaths.slice(0, 40),
    error_message: full.errorMessage?.slice(0, 1000) ?? null,
  });
  if (error) throw new Error(error.message);
  return full;
}
