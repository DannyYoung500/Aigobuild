import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AiMode,
  Project,
  ProjectFile,
  ProjectMessage,
  ProjectStatus,
  ProjectType,
  ReasoningLevel,
  ScreenshotAttachment,
  ThemeMode,
  UserPreferences,
  UserProfile,
} from '../types';
import { detectLanguage, encodeFileId, sanitizeFilePath } from '../utils/fileParser';

const LOCAL_PROJECTS_KEY = 'aigobuild.projects.v1';
const LOCAL_FILES_PREFIX = 'aigobuild.files.v1.';
const LOCAL_MESSAGES_PREFIX = 'aigobuild.messages.v1.';
const LOCAL_PREFS_KEY = 'aigobuild.prefs.v1';

export const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  defaultMode: 'plan',
  defaultReasoning: 'medium',
  autoPreview: true,
};

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

export function loadLocalPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      defaultMode: parsed.defaultMode === 'build' ? 'build' : 'plan',
      defaultReasoning:
        parsed.defaultReasoning === 'low' || parsed.defaultReasoning === 'high'
          ? parsed.defaultReasoning
          : 'medium',
      autoPreview: typeof parsed.autoPreview === 'boolean' ? parsed.autoPreview : true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveLocalPreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalProjects(): Project[] {
  try {
    const raw = localStorage.getItem(LOCAL_PROJECTS_KEY);
    return raw ? (JSON.parse(raw) as Project[]) : [];
  } catch {
    return [];
  }
}

function writeLocalProjects(projects: Project[]): void {
  localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(projects));
}

function readLocalFiles(projectId: string): ProjectFile[] {
  try {
    const raw = localStorage.getItem(LOCAL_FILES_PREFIX + projectId);
    return raw ? (JSON.parse(raw) as ProjectFile[]) : [];
  } catch {
    return [];
  }
}

function writeLocalFiles(projectId: string, files: ProjectFile[]): void {
  localStorage.setItem(LOCAL_FILES_PREFIX + projectId, JSON.stringify(files));
}

function readLocalMessages(projectId: string): ProjectMessage[] {
  try {
    const raw = localStorage.getItem(LOCAL_MESSAGES_PREFIX + projectId);
    return raw ? (JSON.parse(raw) as ProjectMessage[]) : [];
  } catch {
    return [];
  }
}

function writeLocalMessages(projectId: string, messages: ProjectMessage[]): void {
  localStorage.setItem(LOCAL_MESSAGES_PREFIX + projectId, JSON.stringify(messages));
}

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid,
        displayName: String(data.displayName ?? displayName).slice(0, 80),
        email: String(data.email ?? email).slice(0, 160),
        theme: (data.theme === 'light' ? 'light' : 'dark') as ThemeMode,
        defaultMode: (data.defaultMode === 'build' ? 'build' : 'plan') as AiMode,
        defaultReasoning: (data.defaultReasoning === 'low' || data.defaultReasoning === 'high'
          ? data.defaultReasoning
          : 'medium') as ReasoningLevel,
        autoPreview: Boolean(data.autoPreview ?? true),
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    }

    const prefs = loadLocalPreferences();
    const safeName = (displayName.trim() || email.split('@')[0] || 'Builder').slice(0, 80);
    await setDoc(ref, {
      uid,
      displayName: safeName,
      email: email.slice(0, 160),
      theme: prefs.theme,
      defaultMode: prefs.defaultMode,
      defaultReasoning: prefs.defaultReasoning,
      autoPreview: prefs.autoPreview,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      uid,
      displayName: safeName,
      email: email.slice(0, 160),
      ...prefs,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileRemote(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'email' | 'theme' | 'defaultMode' | 'defaultReasoning' | 'autoPreview'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) clean.displayName = updates.displayName.trim().slice(0, 80);
    if (updates.email !== undefined) clean.email = updates.email.slice(0, 160);
    if (updates.theme !== undefined) clean.theme = updates.theme;
    if (updates.defaultMode !== undefined) clean.defaultMode = updates.defaultMode;
    if (updates.defaultReasoning !== undefined) clean.defaultReasoning = updates.defaultReasoning;
    if (updates.autoPreview !== undefined) clean.autoPreview = updates.autoPreview;
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listProjects(uid: string | null): Promise<Project[]> {
  if (!uid) {
    return readLocalProjects().sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        name: String(data.name),
        description: String(data.description ?? ''),
        templateId: typeof data.templateId === 'string' ? data.templateId : undefined,
        iconUrl: typeof data.iconUrl === 'string' ? data.iconUrl : undefined,
        latestScreenshotUrl: typeof data.latestScreenshotUrl === 'string' ? data.latestScreenshotUrl : undefined,
        projectType: typeof data.projectType === 'string' ? (data.projectType as ProjectType) : undefined,
        mode: (data.mode === 'build' ? 'build' : 'plan') as AiMode,
        entryFile: String(data.entryFile ?? 'index.html'),
        fileCount: Number(data.fileCount ?? 0),
        status: (data.status === 'ready' || data.status === 'error' ? data.status : 'draft') as ProjectStatus,
        pinned: Boolean(data.pinned),
        archived: Boolean(data.archived),
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createProject(
  uid: string | null,
  input: {
    name: string;
    description?: string;
    templateId?: string;
    iconUrl?: string;
    projectType?: ProjectType;
    mode?: AiMode;
    files?: Array<{ path: string; content: string }>;
  }
): Promise<{ project: Project; files: ProjectFile[] }> {
  const id = makeId('proj');
  const now = Date.now();
  const safeName = input.name.trim().slice(0, 100) || 'Untitled Project';
  const safeDesc = (input.description ?? '').trim().slice(0, 400);
  const mode: AiMode = input.mode === 'build' ? 'build' : 'plan';

  const normalizedFiles: ProjectFile[] = (input.files ?? [])
    .map((f) => {
      const safePath = sanitizeFilePath(f.path);
      if (!safePath) return null;
      return {
        id: encodeFileId(safePath),
        path: safePath,
        language: detectLanguage(safePath),
        content: f.content.slice(0, 200000),
        updatedAt: now,
      };
    })
    .filter((f): f is ProjectFile => f !== null);

  const status: ProjectStatus = normalizedFiles.some((f) => f.path === 'index.html') ? 'ready' : 'draft';
  const project: Project = {
    id,
    ownerId: uid ?? 'local',
    name: safeName,
    description: safeDesc,
    templateId: input.templateId,
    iconUrl: input.iconUrl,
    projectType: input.projectType,
    mode,
    entryFile: 'index.html',
    fileCount: normalizedFiles.length,
    status,
    createdAt: now,
    updatedAt: now,
  };

  if (!uid) {
    const existing = readLocalProjects();
    writeLocalProjects([project, ...existing]);
    writeLocalFiles(id, normalizedFiles);
    writeLocalMessages(id, []);
    return { project, files: normalizedFiles };
  }

  const projectPath = `projects/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      name: safeName,
      description: safeDesc,
      mode,
      entryFile: 'index.html',
      fileCount: normalizedFiles.length,
      status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.templateId) {
      payload.templateId = input.templateId.slice(0, 80);
    }
    if (input.iconUrl) {
      payload.iconUrl = input.iconUrl.slice(0, 280000);
    }
    if (input.projectType) {
      payload.projectType = input.projectType;
    }
    await setDoc(doc(db, 'projects', id), payload);

    if (normalizedFiles.length > 0) {
      const batch = writeBatch(db);
      for (const file of normalizedFiles) {
        batch.set(doc(db, 'projects', id, 'files', file.id), {
          ownerId: uid,
          projectId: id,
          path: file.path,
          language: file.language,
          content: file.content,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    return { project, files: normalizedFiles };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, projectPath);
  }
}

export async function updateProjectMeta(
  uid: string | null,
  projectId: string,
  updates: Partial<
    Pick<
      Project,
      | 'name'
      | 'description'
      | 'mode'
      | 'entryFile'
      | 'fileCount'
      | 'status'
      | 'iconUrl'
      | 'latestScreenshotUrl'
      | 'projectType'
      | 'pinned'
      | 'archived'
    >
  >
): Promise<void> {
  if (!uid) {
    const list = readLocalProjects().map((p) =>
      p.id === projectId ? { ...p, ...updates, updatedAt: Date.now() } : p
    );
    writeLocalProjects(list);
    return;
  }

  const path = `projects/${projectId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) clean.name = updates.name.trim().slice(0, 100);
    if (updates.description !== undefined) clean.description = updates.description.slice(0, 400);
    if (updates.mode !== undefined) clean.mode = updates.mode;
    if (updates.entryFile !== undefined) clean.entryFile = updates.entryFile.slice(0, 160);
    if (updates.fileCount !== undefined) clean.fileCount = Math.max(0, Math.min(100, Math.round(updates.fileCount)));
    if (updates.status !== undefined) clean.status = updates.status;
    if (updates.iconUrl !== undefined) clean.iconUrl = updates.iconUrl.slice(0, 280000);
    if (updates.latestScreenshotUrl !== undefined) {
      clean.latestScreenshotUrl = updates.latestScreenshotUrl.slice(0, 280000);
    }
    if (updates.projectType !== undefined) clean.projectType = updates.projectType;
    if (updates.pinned !== undefined) clean.pinned = Boolean(updates.pinned);
    if (updates.archived !== undefined) clean.archived = Boolean(updates.archived);
    await updateDoc(doc(db, 'projects', projectId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicateProjectRecord(
  uid: string | null,
  source: Project
): Promise<Project> {
  const existingFiles = await listProjectFiles(uid, source.id);
  const { project } = await createProject(uid, {
    name: `${source.name} (Copy)`.slice(0, 100),
    description: source.description,
    templateId: source.templateId,
    iconUrl: source.iconUrl,
    projectType: source.projectType,
    mode: source.mode,
    files: existingFiles.map((f) => ({ path: f.path, content: f.content })),
  });
  return project;
}

export async function deleteProject(uid: string | null, projectId: string): Promise<void> {
  if (!uid) {
    writeLocalProjects(readLocalProjects().filter((p) => p.id !== projectId));
    localStorage.removeItem(LOCAL_FILES_PREFIX + projectId);
    localStorage.removeItem(LOCAL_MESSAGES_PREFIX + projectId);
    return;
  }

  const path = `projects/${projectId}`;
  try {
    const filesSnap = await getDocs(query(collection(db, 'projects', projectId, 'files'), where('ownerId', '==', uid), limit(100)));
    const msgsSnap = await getDocs(query(collection(db, 'projects', projectId, 'messages'), where('ownerId', '==', uid), limit(200)));
    const batch = writeBatch(db);
    filesSnap.docs.forEach((d) => batch.delete(d.ref));
    msgsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'projects', projectId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listProjectFiles(uid: string | null, projectId: string): Promise<ProjectFile[]> {
  if (!uid) {
    return readLocalFiles(projectId).sort((a, b) => a.path.localeCompare(b.path));
  }

  const path = `projects/${projectId}/files`;
  try {
    const q = query(collection(db, 'projects', projectId, 'files'), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          path: String(data.path),
          language: String(data.language ?? 'plaintext'),
          content: String(data.content ?? ''),
          updatedAt: toMillis(data.updatedAt),
        };
      })
      .sort((a, b) => a.path.localeCompare(b.path));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProjectFiles(
  uid: string | null,
  projectId: string,
  files: ProjectFile[]
): Promise<void> {
  if (!uid) {
    writeLocalFiles(projectId, files);
    const list = readLocalProjects().map((p) =>
      p.id === projectId ? { ...p, fileCount: files.length, updatedAt: Date.now() } : p
    );
    writeLocalProjects(list);
    return;
  }

  const path = `projects/${projectId}/files`;
  try {
    const batch = writeBatch(db);
    for (const file of files.slice(0, 100)) {
      batch.set(doc(db, 'projects', projectId, 'files', file.id), {
        ownerId: uid,
        projectId,
        path: file.path.slice(0, 200),
        language: file.language.slice(0, 40),
        content: file.content.slice(0, 200000),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProjectFile(
  uid: string | null,
  projectId: string,
  fileId: string
): Promise<void> {
  if (!uid) {
    writeLocalFiles(
      projectId,
      readLocalFiles(projectId).filter((f) => f.id !== fileId)
    );
    return;
  }

  const path = `projects/${projectId}/files/${fileId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'files', fileId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listProjectMessages(uid: string | null, projectId: string): Promise<ProjectMessage[]> {
  if (!uid) {
    return readLocalMessages(projectId).sort((a, b) => a.createdAt - b.createdAt);
  }

  const path = `projects/${projectId}/messages`;
  try {
    const q = query(
      collection(db, 'projects', projectId, 'messages'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        role: data.role === 'assistant' ? 'assistant' : 'user',
        mode: data.mode === 'build' ? 'build' : 'plan',
        content: String(data.content ?? ''),
        filePaths: Array.isArray(data.filePaths) ? data.filePaths.map(String) : [],
        screenshots: Array.isArray(data.screenshots)
          ? (data.screenshots as ScreenshotAttachment[])
          : undefined,
        errorMessage: typeof data.errorMessage === 'string' ? data.errorMessage : undefined,
        createdAt: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProjectMessage(
  uid: string | null,
  projectId: string,
  message: Omit<ProjectMessage, 'id' | 'createdAt'>
): Promise<ProjectMessage> {
  const id = makeId('msg');
  const now = Date.now();
  const full: ProjectMessage = {
    ...message,
    id,
    createdAt: now,
  };

  if (!uid) {
    writeLocalMessages(projectId, [...readLocalMessages(projectId), full]);
    return full;
  }

  const path = `projects/${projectId}/messages/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      projectId,
      role: full.role,
      mode: full.mode,
      content: full.content.slice(0, 60000),
      filePaths: full.filePaths.slice(0, 40),
      createdAt: serverTimestamp(),
    };
    if (full.screenshots && full.screenshots.length > 0) {
      // Keep remote screenshot metadata compact inside message docs (full image bytes belong in Supabase Storage when enabled)
      payload.screenshots = full.screenshots.slice(0, 4).map((s) => ({
        ...s,
        dataUrl: s.dataUrl.length <= 220000 ? s.dataUrl : '',
      }));
    }
    if (full.errorMessage) {
      payload.errorMessage = full.errorMessage.slice(0, 1000);
    }
    await setDoc(doc(db, 'projects', projectId, 'messages', id), payload);
    return full;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
