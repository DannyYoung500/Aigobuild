import { useMemo, useState } from 'react';
import { RefreshCw, Search, X } from 'lucide-react';
import { inspectProjectForOwner } from '../../services/ownerFirestore';
import type { Project, ProjectFile, ProjectMessage } from '../../types';

function fmtDate(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function OwnerProjectsView({
  projects,
  loading,
  error,
  onRefresh,
}: {
  projects: Project[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'draft' | 'error'>('all');
  const [selected, setSelected] = useState<Project | null>(null);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [messages, setMessages] = useState<ProjectMessage[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspectTab, setInspectTab] = useState<'files' | 'messages'>('files');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.ownerId.toLowerCase().includes(q)
      );
    });
  }, [projects, search, statusFilter]);

  const openProject = async (project: Project) => {
    setSelected(project);
    setInspectTab('files');
    setInspectLoading(true);
    setInspectError(null);
    setFiles([]);
    setMessages([]);
    try {
      const data = await inspectProjectForOwner(project.id);
      setFiles(data.files);
      setMessages(data.messages);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Unable to inspect project contents.');
    } finally {
      setInspectLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">Projects</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Owner-scoped read inspection across Cloud Firestore projects, files, and message histories.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#111113] px-4 py-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name, ID, or owner UID…"
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs"
          />
        </div>
        <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 self-start sm:self-auto">
          {(['all', 'ready', 'draft', 'error'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              aria-pressed={statusFilter === st}
              className={`h-7 px-2.5 rounded-md text-[11px] font-medium capitalize ${
                statusFilter === st
                  ? 'bg-white dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]'
                  : 'text-zinc-500'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-900/50 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Project</th>
                <th className="px-4 py-2.5 font-medium">Owner UID</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Files</th>
                <th className="px-4 py-2.5 font-medium text-right">Created</th>
                <th className="px-4 py-2.5 font-medium text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {loading && filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">Loading projects…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">No projects match your filters.</td></tr>
              ) : (
                filtered.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => void openProject(p)}
                    className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#09090b] dark:text-[#fafafa]">{p.name}</p>
                      <p className="text-[11px] text-zinc-500 truncate max-w-[260px]">{p.description || p.id}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-500 max-w-[140px] truncate">{p.ownerId}</td>
                    <td className="px-4 py-3 capitalize text-zinc-600 dark:text-zinc-300">{p.status}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{p.fileCount}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">{fmtDate(p.createdAt)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">{fmtDate(p.updatedAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Inspect project">
          <button type="button" aria-label="Close overlay" onClick={() => setSelected(null)} className="fixed inset-0 bg-black/60" />
          <aside className="relative z-10 w-full max-w-xl h-full bg-white dark:bg-[#0d0d10] border-l border-zinc-200 dark:border-zinc-800 overflow-y-auto p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="min-w-0">
                <h3 className="font-display text-base font-semibold truncate">{selected.name}</h3>
                <p className="text-[11px] font-mono text-zinc-500 mt-0.5">{selected.id} · owner {selected.ownerId}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close" className="p-1.5 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setInspectTab('files')}
                className={`h-7 px-3 rounded-md font-medium ${inspectTab === 'files' ? 'bg-white dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]' : 'text-zinc-500'}`}
              >
                Files ({files.length})
              </button>
              <button
                type="button"
                onClick={() => setInspectTab('messages')}
                className={`h-7 px-3 rounded-md font-medium ${inspectTab === 'messages' ? 'bg-white dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa]' : 'text-zinc-500'}`}
              >
                Messages ({messages.length})
              </button>
            </div>

            {inspectLoading ? (
              <p className="text-zinc-500">Reading authorized Firestore records…</p>
            ) : inspectError ? (
              <p className="text-red-600 dark:text-red-400">{inspectError}</p>
            ) : inspectTab === 'files' ? (
              files.length === 0 ? (
                <p className="text-zinc-500">No saved files in this project.</p>
              ) : (
                <div className="space-y-2">
                  {files.map((f) => (
                    <details key={f.id} className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                      <summary className="px-3 py-2 cursor-pointer font-mono flex justify-between hover:bg-zinc-50 dark:hover:bg-zinc-900">
                        <span>{f.path}</span>
                        <span className="text-zinc-500">{f.content.length.toLocaleString()} chars</span>
                      </summary>
                      <pre className="p-3 bg-zinc-950 text-zinc-200 text-[11px] font-mono overflow-x-auto max-h-64">
                        {f.content.slice(0, 4000)}
                      </pre>
                    </details>
                  ))}
                </div>
              )
            ) : messages.length === 0 ? (
              <p className="text-zinc-500">No conversation messages recorded.</p>
            ) : (
              <ul className="space-y-3">
                {messages.map((m) => (
                  <li key={m.id} className="border-b border-zinc-200 dark:border-zinc-800 pb-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span className="font-medium capitalize text-[#09090b] dark:text-[#fafafa]">{m.role} · {m.mode}</span>
                      <span className="font-mono tabular-nums">{fmtDate(m.createdAt)}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-zinc-700 dark:text-zinc-300 leading-relaxed line-clamp-6">{m.content}</p>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
