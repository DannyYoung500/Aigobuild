import type { ProjectFile } from '../types';

export interface ProjectSnapshot {
  id: string;
  label: string;
  createdAt: number;
  files: Array<Pick<ProjectFile, 'id' | 'path' | 'language' | 'content'>>;
}

const SNAPSHOT_PREFIX = 'aigobuild.snapshots.v1.';
const MAX_SNAPSHOTS_PER_PROJECT = 15;
const MAX_TOTAL_CHARS_PER_SNAPSHOT = 350_000;

export function createSnapshotRecord(
  label: string,
  files: ProjectFile[],
  nowMs: number = Date.now()
): ProjectSnapshot {
  const cleanLabel = label.trim().slice(0, 80) || 'Snapshot';
  let total = 0;
  const kept: Array<Pick<ProjectFile, 'id' | 'path' | 'language' | 'content'>> = [];
  for (const f of files) {
    if (total + f.content.length > MAX_TOTAL_CHARS_PER_SNAPSHOT) continue;
    total += f.content.length;
    kept.push({
      id: f.id,
      path: f.path,
      language: f.language,
      content: f.content,
    });
  }
  return {
    id: `snap_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    label: cleanLabel,
    createdAt: nowMs,
    files: kept,
  };
}

export function trimSnapshots(list: ProjectSnapshot[], limit = MAX_SNAPSHOTS_PER_PROJECT): ProjectSnapshot[] {
  return [...list].sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
}

export function restoreFilesFromSnapshot(
  snapshot: ProjectSnapshot,
  nowMs: number = Date.now()
): ProjectFile[] {
  return snapshot.files
    .map((f) => ({
      id: f.id,
      path: f.path,
      language: f.language,
      content: f.content,
      updatedAt: nowMs,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

export function listProjectSnapshots(projectId: string): ProjectSnapshot[] {
  try {
    const raw = localStorage.getItem(SNAPSHOT_PREFIX + projectId);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ProjectSnapshot[];
    if (!Array.isArray(parsed)) return [];
    return trimSnapshots(parsed);
  } catch {
    return [];
  }
}

export function saveProjectSnapshot(projectId: string, label: string, files: ProjectFile[]): ProjectSnapshot[] {
  if (files.length === 0) return listProjectSnapshots(projectId);
  const existing = listProjectSnapshots(projectId);
  const next = trimSnapshots([createSnapshotRecord(label, files), ...existing]);
  try {
    localStorage.setItem(SNAPSHOT_PREFIX + projectId, JSON.stringify(next));
  } catch {
    // If localStorage is tight, retry keeping only latest 5 snapshots
    try {
      const compact = next.slice(0, 5);
      localStorage.setItem(SNAPSHOT_PREFIX + projectId, JSON.stringify(compact));
      return compact;
    } catch {
      return existing;
    }
  }
  return next;
}

export function deleteProjectSnapshot(projectId: string, snapshotId: string): ProjectSnapshot[] {
  const next = listProjectSnapshots(projectId).filter((s) => s.id !== snapshotId);
  try {
    localStorage.setItem(SNAPSHOT_PREFIX + projectId, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}
