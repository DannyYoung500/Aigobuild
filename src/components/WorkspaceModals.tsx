import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  Loader2,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import { ProviderLogo } from './ProviderLogo';
import { RichSelect } from './RichSelect';
import {
  connectGoogleWorkspace,
  getGoogleWorkspaceToken,
  GoogleWorkspaceAuthError,
  listDriveFiles,
  readDriveFileAsAttachment,
  type DriveFileItem,
} from '../services/googleWorkspace';
import type { ProjectFile, PromptAttachment } from '../types';
import { formatRelativeDate } from '../utils/projectIdentity';
import type { ProjectSnapshot } from '../utils/snapshots';
import { GoogleSignInButton } from './GoogleSignInButton';

export function SnapshotsModal({
  snapshots,
  hasFiles,
  onSaveSnapshot,
  onRestore,
  onDelete,
  onClose,
}: {
  snapshots: ProjectSnapshot[];
  hasFiles: boolean;
  onSaveSnapshot: (label: string) => void;
  onRestore: (snapshot: ProjectSnapshot) => void;
  onDelete: (snapshotId: string) => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState('');

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 sm:p-6 space-y-5 max-h-[85vh] flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold flex items-center gap-2">
              <History className="w-4 h-4" />
              Version Snapshots
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Restore any saved checkpoint. Current files are auto-saved before rollback.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close snapshots"
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveSnapshot(label.trim() || 'Manual snapshot');
            setLabel('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Snapshot label (optional)"
            className="flex-1 h-9 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs focus:outline-none focus:border-zinc-500"
          />
          <button
            type="submit"
            disabled={!hasFiles}
            className="h-9 px-3.5 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
        </form>

        <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
          {snapshots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500">
              No snapshots yet. AigoBuild saves one automatically before each AI Build update.
            </div>
          ) : (
            snapshots.map((snap) => (
              <div
                key={snap.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{snap.label}</p>
                  <p className="text-[11px] text-zinc-500 tabular-nums mt-0.5">
                    {formatRelativeDate(snap.createdAt)} · {snap.files.length}{' '}
                    {snap.files.length === 1 ? 'file' : 'files'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRestore(snap)}
                    className="h-8 px-3 rounded-full border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(snap.id)}
                    aria-label={`Delete snapshot ${snap.label}`}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function DrivePickerModal({
  onAttach,
  onClose,
}: {
  onAttach: (attachment: PromptAttachment) => void;
  onClose: () => void;
}) {
  const [token, setToken] = useState<string | null>(() => getGoogleWorkspaceToken());
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [attachingId, setAttachingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFiles = async (t: string, q: string) => {
    setLoading(true);
    setError(null);
    try {
      setFiles(await listDriveFiles(t, q));
    } catch (err) {
      if (err instanceof GoogleWorkspaceAuthError && err.status === 401) {
        setToken(null);
      }
      setError(err instanceof Error ? err.message : 'Could not load Google Drive files.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) void loadFiles(token, '');
  }, [token]);

  const handleConnect = async () => {
    setError(null);
    try {
      const res = await connectGoogleWorkspace();
      setToken(res.accessToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google connection was cancelled.');
    }
  };

  const handlePick = async (file: DriveFileItem) => {
    if (!token) return;
    setAttachingId(file.id);
    setError(null);
    try {
      const att = await readDriveFileAsAttachment(token, file);
      onAttach(att);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read selected file.');
    } finally {
      setAttachingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 sm:p-6 space-y-4 max-h-[85vh] flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold">Attach from Google Drive</h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Pick a Doc, Sheet, text file, or image to pass as context into your next AI prompt.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Drive picker" className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 p-3 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!token ? (
          <div className="py-4 space-y-3 text-center">
            <p className="text-xs text-zinc-500">Connect your Google account to browse Drive files securely in memory.</p>
            <GoogleSignInButton label="Connect Google Drive" onClick={() => void handleConnect()} className="w-full" />
          </div>
        ) : (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadFiles(token, query);
              }}
              className="relative"
            >
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Drive files…"
                className="w-full h-9 pl-9 pr-3 rounded-full border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs focus:outline-none focus:border-zinc-500"
              />
            </form>
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {loading ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-500">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading Drive files…
                </div>
              ) : files.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500">No Drive files matched your search.</p>
              ) : (
                files.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    disabled={attachingId === f.id}
                    onClick={() => void handlePick(f)}
                    className="w-full py-2.5 px-2 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-zinc-400 shrink-0" />
                      <span className="text-xs font-medium truncate">{f.name}</span>
                    </div>
                    <span className="text-[11px] font-medium text-zinc-500 shrink-0">
                      {attachingId === f.id ? 'Reading…' : 'Attach'}
                    </span>
                  </button>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function FigmaImportModal({
  workspaceId,
  onAttach,
  onOpenIntegrations,
  onClose,
}: {
  workspaceId: string | null;
  onAttach: (attachment: PromptAttachment) => void;
  onOpenIntegrations: () => void;
  onClose: () => void;
}) {
  const [fileUrl, setFileUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleImport = async (e: FormEvent) => {
    e.preventDefault();
    if (!workspaceId) {
      setError('Select an active workspace before importing from Figma.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        file: {
          key: string;
          name: string;
          lastModified: string | null;
          pages: Array<{ name: string; frames: string[] }>;
        };
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/integrations/figma/file`, {
        method: 'POST',
        body: { fileUrl },
      });
      const summary = [
        `Figma Design Reference: ${res.file.name}`,
        res.file.lastModified ? `Last modified: ${res.file.lastModified}` : '',
        '',
        ...res.file.pages.map(
          (p) => `Page "${p.name}": ${p.frames.length > 0 ? p.frames.join(', ') : '(no top-level frames)'}`
        ),
      ]
        .filter((l) => l !== '')
        .join('\n');

      onAttach({
        id: `figma_${res.file.key}`,
        name: `${res.file.name}.figma.txt`,
        mimeType: 'text/plain',
        size: summary.length,
        kind: 'document',
        data: summary,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import Figma design.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <form
        onSubmit={(e) => void handleImport(e)}
        className="w-full max-w-md rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold flex items-center gap-2">
              <ProviderLogo providerId="figma" size={18} bare />
              Import Figma Reference
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Fetches page and frame structure using your workspace’s connected Figma token.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close Figma import" className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="figma-url" className="text-xs font-medium block">
            Figma file or design URL
          </label>
          <input
            id="figma-url"
            type="url"
            required
            value={fileUrl}
            onChange={(e) => setFileUrl(e.target.value)}
            placeholder="https://www.figma.com/design/..."
            className="w-full h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono focus:outline-none focus:border-zinc-500"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 p-3 text-xs space-y-2">
            <p>{error}</p>
            {error.toLowerCase().includes('not connected') && (
              <button
                type="button"
                onClick={onOpenIntegrations}
                className="underline underline-offset-4 font-medium"
              >
                Open Integrations
              </button>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs font-medium">
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || !fileUrl.trim()}
            className="h-9 px-4 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-50"
          >
            {loading ? 'Importing…' : 'Import structure'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function SyncDeployModal({
  workspaceId,
  projectId,
  projectName,
  files,
  onOpenIntegrations,
  onClose,
}: {
  workspaceId: string | null;
  projectId: string | null;
  projectName: string;
  files: ProjectFile[];
  onOpenIntegrations: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'github' | 'vercel'>('github');
  const [repos, setRepos] = useState<Array<{ fullName: string; defaultBranch: string }>>([]);
  const [repo, setRepo] = useState('');
  const [branch, setBranch] = useState('main');
  const [commitMessage, setCommitMessage] = useState(`Update ${projectName} from AigoBuild`);
  const [vercelName, setVercelName] = useState(
    projectName.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'aigobuild-app'
  );
  const [busy, setBusy] = useState(false);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ text: string; url?: string } | null>(null);

  useEffect(() => {
    if (!workspaceId || tab !== 'github') return;
    setLoadingRepos(true);
    setError(null);
    void apiRequest<{ repos: Array<{ fullName: string; defaultBranch: string }> }>(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/deployments/github/repos`
    )
      .then((res) => {
        setRepos(res.repos);
        if (res.repos[0]) {
          setRepo((prev) => prev || res.repos[0].fullName);
          setBranch(res.repos[0].defaultBranch || 'main');
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'GitHub is not connected.'))
      .finally(() => setLoadingRepos(false));
  }, [workspaceId, tab]);

  const handleGitHubPush = async (e: FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !repo || files.length === 0) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await apiRequest<{ pushedCount?: number; branch?: string }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/deployments/github/push`,
        {
          method: 'POST',
          body: {
            repo,
            branch: branch.trim() || 'main',
            message: commitMessage.trim() || 'Sync from AigoBuild',
            files: files.map((f) => ({ path: f.path, content: f.content })),
          },
        }
      );
      setResult({
        text: `Pushed ${res.pushedCount ?? files.length} files to ${repo} (${res.branch ?? branch}).`,
        url: `https://github.com/${repo}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub push failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVercelDeploy = async (e: FormEvent) => {
    e.preventDefault();
    if (!workspaceId || files.length === 0) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await apiRequest<{ deployment?: { url?: string; state?: string } }>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/deployments/vercel/deploy`,
        {
          method: 'POST',
          body: {
            projectId: projectId ?? 'workspace',
            projectName: vercelName.trim() || 'aigobuild-app',
            files: files.map((f) => ({ path: f.path, content: f.content })),
          },
        }
      );
      const url = res.deployment?.url
        ? res.deployment.url.startsWith('http')
          ? res.deployment.url
          : `https://${res.deployment.url}`
        : undefined;
      setResult({
        text: `Deployment created (${res.deployment?.state ?? 'queued'}).`,
        url,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vercel deployment failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold">Sync &amp; Deploy</h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              {files.length} {files.length === 1 ? 'file' : 'files'} ready from {projectName}.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close sync and deploy" className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => {
              setTab('github');
              setError(null);
              setResult(null);
            }}
            className={`h-8 rounded-full text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
              tab === 'github' ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]' : 'text-zinc-500'
            }`}
          >
            <ProviderLogo providerId="github" size={13} bare />
            GitHub
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('vercel');
              setError(null);
              setResult(null);
            }}
            className={`h-8 rounded-full text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
              tab === 'vercel' ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]' : 'text-zinc-500'
            }`}
          >
            <ProviderLogo providerId="vercel" size={12} bare />
            Vercel
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 p-3 text-xs space-y-1.5">
            <p>{error}</p>
            <button type="button" onClick={onOpenIntegrations} className="underline underline-offset-4 font-medium">
              Check Integrations
            </button>
          </div>
        )}

        {result && (
          <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 p-3 text-xs flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {result.text}
            </span>
            {result.url && (
              <a
                href={result.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline underline-offset-4 font-medium shrink-0"
              >
                Open <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {tab === 'github' ? (
          <form onSubmit={(e) => void handleGitHubPush(e)} className="space-y-3">
            {loadingRepos ? (
              <p className="text-xs text-zinc-500 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading repositories…
              </p>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="ws-gh-repo" className="text-xs font-medium block">Repository</label>
                {repos.length > 0 ? (
                  <RichSelect
                    id="ws-gh-repo"
                    ariaLabel="GitHub repository"
                    value={repo}
                    onChange={setRepo}
                    size="md"
                    searchable={repos.length > 6}
                    triggerClassName="w-full font-mono"
                    menuClassName="min-w-full"
                    options={repos.map((r) => ({
                      value: r.fullName,
                      label: r.fullName,
                      logoId: 'github',
                    }))}
                  />
                ) : (
                  <input
                    id="ws-gh-repo"
                    type="text"
                    required
                    value={repo}
                    onChange={(e) => setRepo(e.target.value)}
                    placeholder="owner/repository"
                    className="w-full h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                  />
                )}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="ws-gh-branch" className="text-xs font-medium block">Branch</label>
                <input
                  id="ws-gh-branch"
                  type="text"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ws-gh-msg" className="text-xs font-medium block">Commit message</label>
                <input
                  id="ws-gh-msg"
                  type="text"
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy || files.length === 0 || !repo.trim()}
              className="w-full h-11 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-50"
            >
              {busy ? 'Pushing files…' : 'Push files to GitHub'}
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleVercelDeploy(e)} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="ws-vercel-name" className="text-xs font-medium block">Vercel project name</label>
              <input
                id="ws-vercel-name"
                type="text"
                required
                value={vercelName}
                onChange={(e) => setVercelName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={busy || files.length === 0}
              className="w-full h-11 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-50"
            >
              {busy ? 'Deploying…' : 'Deploy live to Vercel'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
