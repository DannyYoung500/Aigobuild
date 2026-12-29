import { useEffect, useMemo, useState } from 'react';
import { GitCompare, History, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { ProjectBrandIcon, RichSelect } from '../components/RichSelect';
import checkpointsPhoto from '../assets/images/docs_database_schema_1798542810952.jpg';
import { useApp } from '../context/AppContext';
import { listProjectFiles, saveProjectFiles, updateProjectMeta } from '../services/storage';
import { computeLineDiff } from '../utils/diff';
import { formatRelativeDate } from '../utils/projectIdentity';
import {
  deleteProjectSnapshot,
  listProjectSnapshots,
  restoreFilesFromSnapshot,
  saveProjectSnapshot,
  type ProjectSnapshot,
} from '../utils/snapshots';

export function CheckpointsPage() {
  const { user, projects, navigate, patchProjectLocal } = useApp();
  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const projectId = selectedProjectId || activeProjects[0]?.id || '';

  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>([]);
  const [label, setLabel] = useState('');
  const [compareA, setCompareA] = useState<string>('');
  const [compareB, setCompareB] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const list = projectId ? listProjectSnapshots(projectId) : [];
    setSnapshots(list);
    setCompareB(list[0]?.id ?? '');
    setCompareA(list[1]?.id ?? '');
  }, [projectId]);

  const handleCreateCheckpoint = async () => {
    if (!projectId) return;
    const files = await listProjectFiles(user?.uid ?? null, projectId);
    if (files.length === 0) {
      setStatusMsg('This project has no files to checkpoint yet.');
      return;
    }
    const next = saveProjectSnapshot(projectId, label.trim() || 'Manual checkpoint', files);
    setSnapshots(next);
    setLabel('');
    setStatusMsg('Checkpoint saved.');
  };

  const handleRestore = async (snap: ProjectSnapshot) => {
    if (!projectId) return;
    const current = await listProjectFiles(user?.uid ?? null, projectId);
    if (current.length > 0) {
      saveProjectSnapshot(projectId, 'Safety backup before restore', current);
    }
    const restored = restoreFilesFromSnapshot(snap);
    await saveProjectFiles(user?.uid ?? null, projectId, restored);
    await updateProjectMeta(user?.uid ?? null, projectId, { fileCount: restored.length });
    patchProjectLocal(projectId, { fileCount: restored.length });
    setSnapshots(listProjectSnapshots(projectId));
    setStatusMsg(`Restored "${snap.label}" (automatic safety backup created).`);
  };

  const diffFiles = useMemo(() => {
    const snapA = snapshots.find((s) => s.id === compareA);
    const snapB = snapshots.find((s) => s.id === compareB);
    if (!snapA || !snapB || snapA.id === snapB.id) return [];

    const mapA = new Map(snapA.files.map((f) => [f.path, f.content]));
    const mapB = new Map(snapB.files.map((f) => [f.path, f.content]));
    const allPaths = Array.from(new Set([...mapA.keys(), ...mapB.keys()])).sort();

    return allPaths
      .map((path) => {
        const before = mapA.get(path) ?? '';
        const after = mapB.get(path) ?? '';
        if (before === after) return null;
        const diff = computeLineDiff(before, after);
        return {
          path,
          kind: !mapA.has(path) ? 'added' : !mapB.has(path) ? 'removed' : 'modified',
          added: diff.added,
          removed: diff.removed,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [snapshots, compareA, compareB]);

  return (
    <AppShell
      title="Versions & Checkpoints"
      subtitle="Inspect automatic snapshots created before AI builds, name important milestones, compare file changes, and roll back safely."
    >
      <div className="mb-5">
        <PageMediaBanner
          compact
          eyebrow="Version History"
          title="Snapshot-backed rollbacks"
          description="Compare file diffs across milestones, capture named checkpoints before big edits, and restore earlier versions with automatic safety backups."
          imageSrc={checkpointsPhoto}
          imageAlt="Stacked smoked glass slabs representing version snapshots"
          logos={['github', 'gitlab', 'supabase']}
        />
      </div>
      {statusMsg && (
        <div
          role="status"
          className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs flex items-center justify-between gap-2"
        >
          <span>{statusMsg}</span>
          {projectId && (
            <button
              type="button"
              onClick={() => navigate('/workspace', { projectId })}
              className="underline underline-offset-4 font-medium"
            >
              Open workspace
            </button>
          )}
        </div>
      )}

      {/* Controls */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 flex flex-col sm:flex-row gap-3">
        <div className="sm:w-56 min-w-0">
          <RichSelect
            ariaLabel="Select project"
            value={projectId}
            onChange={setSelectedProjectId}
            disabled={activeProjects.length === 0}
            searchable={activeProjects.length > 5}
            placeholder="No projects yet"
            options={activeProjects.map((p) => ({
              value: p.id,
              label: p.name,
              description: `${p.fileCount} ${p.fileCount === 1 ? 'file' : 'files'}`,
              icon: <ProjectBrandIcon iconUrl={p.iconUrl} name={p.name} size={16} />,
            }))}
          />
        </div>
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Checkpoint name (e.g. Before checkout redesign)"
          aria-label="Checkpoint label"
          className="flex-1 h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs"
        />
        <button
          type="button"
          disabled={!projectId}
          onClick={() => void handleCreateCheckpoint()}
          className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Save Checkpoint
        </button>
      </div>

      {snapshots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-12 text-center space-y-3">
          <History className="w-6 h-6 mx-auto text-zinc-400" />
          <h3 className="font-display text-base font-semibold">No checkpoints yet</h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            AigoBuild creates automatic snapshots before AI Build updates, or save one manually above.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              Timeline ({snapshots.length})
            </p>
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{snap.label}</p>
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    {snap.files.length} files · {formatRelativeDate(snap.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleRestore(snap)}
                    className="h-8 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => setSnapshots(deleteProjectSnapshot(projectId, snap.id))}
                    aria-label={`Delete ${snap.label}`}
                    className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 inline-flex items-center gap-1.5">
              <GitCompare className="w-3.5 h-3.5" />
              Compare Checkpoints
            </p>
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  aria-label="Base checkpoint"
                  value={compareA}
                  onChange={(e) => setCompareA(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] text-xs"
                >
                  {snapshots.map((s) => (
                    <option key={s.id} value={s.id}>
                      From: {s.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Target checkpoint"
                  value={compareB}
                  onChange={(e) => setCompareB(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] text-xs"
                >
                  {snapshots.map((s) => (
                    <option key={s.id} value={s.id}>
                      To: {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {compareA === compareB ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  Select two different checkpoints to inspect file changes.
                </p>
              ) : diffFiles.length === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  No file differences detected between these checkpoints.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                  {diffFiles.map((d) => (
                    <div
                      key={d.path}
                      className="px-3 py-2.5 text-xs flex items-center justify-between gap-2 bg-zinc-50 dark:bg-[#0d0d10]"
                    >
                      <span className="font-mono truncate">{d.path}</span>
                      <span className="text-[11px] font-mono tabular-nums text-zinc-500 shrink-0">
                        {d.kind} · +{d.added} / -{d.removed}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
