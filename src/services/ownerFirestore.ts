import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Project, ProjectFile, ProjectMessage } from '../types';

export interface FirestoreUserSummary {
  uid: string;
  displayName: string;
  email: string;
  createdAt: number;
  updatedAt: number;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return 0;
}

/**
 * Owner-only Firestore query.
 * Protected server-side in firestore.rules by isPlatformOwner() (exact verified owner allowlist).
 */
export async function listAllUsersForOwner(): Promise<FirestoreUserSummary[]> {
  const snap = await getDocs(query(collection(db, 'users'), limit(200)));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      uid: String(data.uid ?? d.id),
      displayName: String(data.displayName ?? 'Builder'),
      email: String(data.email ?? ''),
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    };
  });
}

/**
 * Owner-only Firestore query for all saved projects across all users.
 * Protected server-side in firestore.rules by isPlatformOwner().
 */
export async function listAllProjectsForOwner(): Promise<Project[]> {
  const snap = await getDocs(
    query(collection(db, 'projects'), orderBy('updatedAt', 'desc'), limit(200))
  );
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ownerId: String(data.ownerId ?? ''),
      name: String(data.name ?? 'Untitled Project'),
      description: String(data.description ?? ''),
      templateId: typeof data.templateId === 'string' ? data.templateId : undefined,
      iconUrl: typeof data.iconUrl === 'string' ? data.iconUrl : undefined,
      projectType: typeof data.projectType === 'string' ? (data.projectType as Project['projectType']) : undefined,
      mode: data.mode === 'build' ? 'build' : 'plan',
      entryFile: String(data.entryFile ?? 'index.html'),
      fileCount: Number(data.fileCount ?? 0),
      status: data.status === 'ready' || data.status === 'error' ? data.status : 'draft',
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    };
  });
}

/**
 * Owner-only read inspection of a specific project's files and chat messages.
 */
export async function inspectProjectForOwner(projectId: string): Promise<{
  files: ProjectFile[];
  messages: ProjectMessage[];
}> {
  const [filesSnap, msgsSnap] = await Promise.all([
    getDocs(query(collection(db, 'projects', projectId, 'files'), limit(100))),
    getDocs(query(collection(db, 'projects', projectId, 'messages'), orderBy('createdAt', 'desc'), limit(50))),
  ]);

  const files: ProjectFile[] = filesSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        path: String(data.path ?? ''),
        language: String(data.language ?? 'plaintext'),
        content: String(data.content ?? ''),
        updatedAt: toMillis(data.updatedAt),
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));

  const messages: ProjectMessage[] = msgsSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        role: (data.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        mode: (data.mode === 'build' ? 'build' : 'plan') as 'plan' | 'build',
        content: String(data.content ?? ''),
        filePaths: Array.isArray(data.filePaths) ? data.filePaths.map(String) : [],
        errorMessage: typeof data.errorMessage === 'string' ? data.errorMessage : undefined,
        createdAt: toMillis(data.createdAt),
      };
    })
    .reverse();

  return { files, messages };
}
