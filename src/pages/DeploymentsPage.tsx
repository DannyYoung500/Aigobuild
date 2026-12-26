import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ExternalLink,
  GitBranch,
  Globe,
  KeyRound,
  RefreshCw,
  Rocket,
  ScrollText,
  Trash2,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AuthGatePanel } from '../components/AuthGatePanel';
import { DiffReviewModal } from '../components/DiffReviewModal';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';
import { listProjectFiles } from '../services/storage';
import type { ProjectFile } from '../types';
import { detectLanguage, encodeFileId, type ParsedFileBlock } from '../utils/fileParser';

type DeployTab = 'deploy' | 'github' | 'env' | 'domains';

interface VercelDeploymentItem {
  uid: string;
  name: string;
  url: string | null;
  state: string;
  createdAt: number;
  target: string | null;
}

interface RecordedDeployment {
  id: string;
  projectId: string;
  projectName: string;
  provider: string;
  providerDeploymentId: string;
  url: string | null;
  status: string;
  createdAt: number;
}

interface DeploymentsResponse {
  vercelConnected: boolean;
  vercelDeployments: VercelDeploymentItem[];
  vercelError: string | null;
  recorded: RecordedDeployment[];
}

interface GitHubRepo {
  id: number;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  url: string;
  updatedAt: string;
}

interface EnvVarItem {
  id: string;
  key: string;
  target: string[];
  type: string;
  updatedAt?: number;
}

interface DomainItem {
  name: string;
  verified?: boolean;
}

interface LogLine {
  timestamp: number;
  type: string;
  text: string;
}

export function DeploymentsPage() {
  const { user, projects, activeWorkspaceId, navigate } = useApp();
  const [tab, setTab] = useState<DeployTab>('deploy');

  const [data, setData] = useState<DeploymentsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [deployTarget, setDeployTarget] = useState<'preview' | 'production'>('preview');
  const [deployBusy, setDeployBusy] = useState(false);
  const [deployNotice, setDeployNotice] = useState<string | null>(null);

  const [logModalId, setLogModalId] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);

  // GitHub
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [reposLoading, setReposLoading] = useState(false);
  const [reposError, setReposError] = useState<string | null>(null);
  const [targetRepo, setTargetRepo] = useState('');
  const [targetBranch, setTargetBranch] = useState('main');
  const [commitMsg, setCommitMsg] = useState('Sync project files from AigoBuild');
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNotice, setPushNotice] = useState<string | null>(null);
  const [diffPreview, setDiffPreview] = useState<{
    repo: string;
    branch: string;
    remoteFiles: ProjectFile[];
    localFiles: ParsedFileBlock[];
  } | null>(null);

  // Env vars
  const [envProject, setEnvProject] = useState('');
  const [envs, setEnvs] = useState<EnvVarItem[]>([]);
  const [envLoading, setEnvLoading] = useState(false);
  const [envError, setEnvError] = useState<string | null>(null);
  const [newEnvKey, setNewEnvKey] = useState('');
  const [newEnvValue, setNewEnvValue] = useState('');
  const [envNotice, setEnvNotice] = useState<string | null>(null);

  // Domains
  const [domainProject, setDomainProject] = useState('');
  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [domainLoading, setDomainLoading] = useState(false);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [newDomain, setNewDomain] = useState('');
  const [domainNotice, setDomainNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const loadDeployments = useCallback(async () => {
    if (!user || !activeWorkspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DeploymentsResponse>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load deployments.');
    } finally {
      setLoading(false);
    }
  }, [user, activeWorkspaceId]);

  useEffect(() => {
    void loadDeployments();
  }, [loadDeployments]);

  const loadRepos = useCallback(async () => {
    if (!user || !activeWorkspaceId) return;
    setReposLoading(true);
    setReposError(null);
    try {
      const res = await apiRequest<{ repos: GitHubRepo[] }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/github/repos`
      );
      setRepos(res.repos);
      if (!targetRepo && res.repos.length > 0) {
        setTargetRepo(res.repos[0].fullName);
        setTargetBranch(res.repos[0].defaultBranch || 'main');
      }
    } catch (err) {
      setRepos([]);
      setReposError(err instanceof Error ? err.message : 'Could not list GitHub repositories.');
    } finally {
      setReposLoading(false);
    }
  }, [user, activeWorkspaceId, targetRepo]);

  useEffect(() => {
    if (tab === 'github' && user && activeWorkspaceId) {
      void loadRepos();
    }
  }, [tab, user, activeWorkspaceId, loadRepos]);

  const handleDeployToVercel = async () => {
    if (!user || !activeWorkspaceId || !selectedProjectId) return;
    const project = projects.find((p) => p.id === selectedProjectId);
    if (!project) return;
    setDeployBusy(true);
    setError(null);
    setDeployNotice(null);
    try {
      const files = await listProjectFiles(user.uid, project.id);
      if (files.length === 0) {
        setError('Selected project has no source files yet. Generate files in the Workspace first.');
        return;
      }
      const res = await apiRequest<{ deployment: RecordedDeployment }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/vercel/deploy`,
        {
          method: 'POST',
          body: {
            projectId: project.id,
            projectName: project.name,
            target: deployTarget,
            files: files.map((f) => ({ path: f.path, content: f.content })),
          },
        }
      );
      setDeployNotice(
        `Deployment queued on Vercel (${res.deployment.status})${
          res.deployment.url ? `: ${res.deployment.url}` : '.'
        }`
      );
      await loadDeployments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vercel deployment failed.');
    } finally {
      setDeployBusy(false);
    }
  };

  const openLogs = async (deploymentId: string) => {
    if (!activeWorkspaceId) return;
    setLogModalId(deploymentId);
    setLogs([]);
    setLogsError(null);
    setLogsLoading(true);
    try {
      const res = await apiRequest<{ logs: LogLine[] }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/${encodeURIComponent(
          deploymentId
        )}/logs`
      );
      setLogs(res.logs);
    } catch (err) {
      setLogsError(err instanceof Error ? err.message : 'Could not fetch build logs.');
    } finally {
      setLogsLoading(false);
    }
  };

  const executeGitHubPush = async (selectedFiles: Array<{ path: string; content: string }>) => {
    if (!activeWorkspaceId || !targetRepo || selectedFiles.length === 0) return;
    setPushBusy(true);
    setReposError(null);
    setPushNotice(null);
    try {
      const res = await apiRequest<{ ok: boolean; pushed: string[]; repo: string }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/github/push`,
        {
          method: 'POST',
          body: {
            repo: targetRepo,
            branch: targetBranch.trim() || 'main',
            commitMessage: commitMsg.trim() || 'Sync project files from AigoBuild',
            files: selectedFiles.map((f) => ({ path: f.path, content: f.content })),
          },
        }
      );
      setPushNotice(`Pushed ${res.pushed.length} files to ${res.repo} (${targetBranch}).`);
    } catch (err) {
      setReposError(err instanceof Error ? err.message : 'GitHub push failed.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleGitHubPush = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !activeWorkspaceId || !selectedProjectId || !targetRepo) return;
    const project = projects.find((p) => p.id === selectedProjectId);
    if (!project) return;
    setPushBusy(true);
    setReposError(null);
    setPushNotice(null);
    try {
      const files = await listProjectFiles(user.uid, project.id);
      if (files.length === 0) {
        setReposError('Selected project has no source files to push.');
        return;
      }
      const res = await apiRequest<{
        repo: string;
        branch: string;
        existingFiles: Array<{ path: string; content: string }>;
      }>(`/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/github/preview-diff`, {
        method: 'POST',
        body: {
          repo: targetRepo,
          branch: targetBranch.trim() || 'main',
          commitMessage: commitMsg.trim() || 'Sync project files from AigoBuild',
          files: files.map((f) => ({ path: f.path, content: f.content })),
        },
      });
      setDiffPreview({
        repo: res.repo,
        branch: res.branch,
        remoteFiles: res.existingFiles.map((f) => ({
          id: encodeFileId(f.path),
          path: f.path,
          language: detectLanguage(f.path),
          content: f.content,
          updatedAt: Date.now(),
        })),
        localFiles: files.map((f) => ({
          path: f.path,
          content: f.content,
          language: f.language,
        })),
      });
    } catch (err) {
      setReposError(err instanceof Error ? err.message : 'Could not fetch repository diff preview.');
    } finally {
      setPushBusy(false);
    }
  };

  const loadEnvs = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!activeWorkspaceId || !envProject.trim()) return;
    setEnvLoading(true);
    setEnvError(null);
    setEnvNotice(null);
    try {
      const qs = new URLSearchParams({ project: envProject.trim() });
      const res = await apiRequest<{ envs: EnvVarItem[] }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/vercel/env?${qs.toString()}`
      );
      setEnvs(res.envs);
    } catch (err) {
      setEnvs([]);
      setEnvError(err instanceof Error ? err.message : 'Could not fetch environment variables.');
    } finally {
      setEnvLoading(false);
    }
  };

  const handleAddEnv = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !envProject.trim()) return;
    setEnvError(null);
    setEnvNotice(null);
    try {
      await apiRequest(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/vercel/env`,
        {
          method: 'POST',
          body: {
            project: envProject.trim(),
            key: newEnvKey.trim(),
            value: newEnvValue,
            target: ['production', 'preview'],
          },
        }
      );
      setNewEnvKey('');
      setNewEnvValue('');
      setEnvNotice('Encrypted environment variable saved to Vercel.');
      await loadEnvs();
    } catch (err) {
      setEnvError(err instanceof Error ? err.message : 'Failed to save env var.');
    }
  };

  const handleDeleteEnv = async (envId: string) => {
    if (!activeWorkspaceId || !envProject.trim()) return;
    setEnvError(null);
    try {
      const qs = new URLSearchParams({ project: envProject.trim() });
      await apiRequest(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/vercel/env/${encodeURIComponent(
          envId
        )}?${qs.toString()}`,
        { method: 'DELETE' }
      );
      setEnvs((prev) => prev.filter((item) => item.id !== envId));
    } catch (err) {
      setEnvError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const loadDomains = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!activeWorkspaceId || !domainProject.trim()) return;
    setDomainLoading(true);
    setDomainError(null);
    setDomainNotice(null);
    try {
      const qs = new URLSearchParams({ project: domainProject.trim() });
      const res = await apiRequest<{ domains: DomainItem[] }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/vercel/domains?${qs.toString()}`
      );
      setDomains(res.domains);
    } catch (err) {
      setDomains([]);
      setDomainError(err instanceof Error ? err.message : 'Could not fetch domains.');
    } finally {
      setDomainLoading(false);
    }
  };

  const handleAddDomain = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !domainProject.trim() || !newDomain.trim()) return;
    setDomainError(null);
    setDomainNotice(null);
    try {
      await apiRequest(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/vercel/domains`,
        {
          method: 'POST',
          body: { project: domainProject.trim(), domain: newDomain.trim() },
        }
      );
      setNewDomain('');
      setDomainNotice('Domain added to Vercel project.');
      await loadDomains();
    } catch (err) {
      setDomainError(err instanceof Error ? err.message : 'Could not add domain.');
    }
  };

  return (
    <AppShell
      title="Deployment Center"
      subtitle="Deploy projects to Vercel, sync source files to GitHub repositories, inspect real build logs, and manage environment variables and domains."
      actions={
        user && (
          <button
            type="button"
            onClick={() => void loadDeployments()}
            disabled={loading}
            className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )
      }
    >
      {!user ? (
        <AuthGatePanel
          title="Sign in to deploy projects"
          description="Deployment tokens for Vercel and GitHub are encrypted per workspace and verified live before any deployment starts."
        />
      ) : (
        <div className="space-y-6">
          {/* Provider status strip */}
          <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold">Vercel Deployment Runtime</span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-800">
                  {data?.vercelConnected ? 'Connected' : 'Not connected'}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {data?.vercelError
                  ? data.vercelError
                  : data?.vercelConnected
                    ? `${data.vercelDeployments.length} recent Vercel deployment${
                        data.vercelDeployments.length === 1 ? '' : 's'
                      } loaded directly from the Vercel API.`
                    : 'Connect Vercel and/or GitHub in the Integration Directory to enable live deployments and repository sync.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/integrations')}
              className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 shrink-0 self-start sm:self-center"
            >
              Configure providers
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-1 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto">
            {(
              [
                { id: 'deploy', label: 'Deploy & History', icon: Rocket },
                { id: 'github', label: 'GitHub Sync', icon: GitBranch },
                { id: 'env', label: 'Environment Variables', icon: KeyRound },
                { id: 'domains', label: 'Domains', icon: Globe },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`h-10 px-3.5 text-xs font-medium inline-flex items-center gap-2 border-b-2 whitespace-nowrap shrink-0 transition-colors ${
                    tab === t.id
                      ? 'border-[#09090b] dark:border-[#fafafa] text-[#09090b] dark:text-[#fafafa]'
                      : 'border-transparent text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {error && (
            <div className="p-3.5 rounded-xl border border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-900 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {deployNotice && (
            <div className="p-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs">
              {deployNotice}
            </div>
          )}

          {/* Tab: Deploy & History */}
          {tab === 'deploy' && (
            <div className="space-y-6">
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 space-y-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold">Deploy project to Vercel</h3>
                  <p className="text-xs text-zinc-500">
                    Deploys the saved source files from your selected AigoBuild project directly via the Vercel Deployments API.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-3 items-end">
                  <div className="space-y-1">
                    <label htmlFor="dep-project" className="text-[11px] font-medium text-zinc-500">
                      Project
                    </label>
                    <select
                      id="dep-project"
                      value={selectedProjectId}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                    >
                      {projects.length === 0 ? (
                        <option value="">No projects created yet</option>
                      ) : (
                        projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.fileCount} files)
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="dep-target" className="text-[11px] font-medium text-zinc-500">
                      Environment
                    </label>
                    <select
                      id="dep-target"
                      value={deployTarget}
                      onChange={(e) =>
                        setDeployTarget(e.target.value === 'production' ? 'production' : 'preview')
                      }
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                    >
                      <option value="preview">Preview</option>
                      <option value="production">Production</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeployToVercel()}
                    disabled={!data?.vercelConnected || !selectedProjectId || deployBusy}
                    className="h-10 px-5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    {deployBusy ? 'Deploying…' : 'Deploy now'}
                  </button>
                </div>
              </div>

              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Deployment history</h3>
                  <span className="text-[11px] font-mono text-zinc-500">
                    {data?.vercelConnected
                      ? `${data.vercelDeployments.length} live`
                      : `${data?.recorded.length ?? 0} recorded`}
                  </span>
                </div>

                {loading && !data ? (
                  <div className="p-10 text-center text-xs text-zinc-500">Loading deployment history…</div>
                ) : data?.vercelConnected && data.vercelDeployments.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40">
                          <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">Name</th>
                          <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">Target</th>
                          <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">Status</th>
                          <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500">Created</th>
                          <th className="px-4 py-2.5 text-[11px] font-mono text-zinc-500 text-right">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                        {data.vercelDeployments.map((d) => (
                          <tr key={d.uid}>
                            <td className="px-4 py-3 text-xs font-mono font-medium">{d.name}</td>
                            <td className="px-4 py-3 text-xs text-zinc-500 capitalize">
                              {d.target || 'preview'}
                            </td>
                            <td className="px-4 py-3 text-[11px] font-mono">{d.state}</td>
                            <td className="px-4 py-3 text-xs text-zinc-500 whitespace-nowrap">
                              {new Date(d.createdAt).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void openLogs(d.uid)}
                                  className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] inline-flex items-center gap-1 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                                >
                                  <ScrollText className="w-3 h-3" /> Logs
                                </button>
                                {d.url && (
                                  <a
                                    href={d.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] inline-flex items-center gap-1 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                                  >
                                    Visit <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-10 text-center text-xs text-zinc-500">
                    {data?.vercelConnected
                      ? 'No Vercel deployments found yet.'
                      : 'Connect Vercel in Integrations to view live deployments and build logs.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab: GitHub Sync */}
          {tab === 'github' && (
            <form
              onSubmit={(e) => void handleGitHubPush(e)}
              className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="text-sm font-semibold">Push project files to GitHub</h3>
                  <p className="text-xs text-zinc-500">
                    Lists real repositories from your connected GitHub token and commits project files directly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadRepos()}
                  disabled={reposLoading}
                  className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${reposLoading ? 'animate-spin' : ''}`} />
                  Reload repos
                </button>
              </div>

              {reposError && (
                <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs">
                  {reposError}
                </div>
              )}
              {pushNotice && (
                <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs">
                  {pushNotice}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium block">AigoBuild project</label>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                  >
                    {projects.length === 0 ? (
                      <option value="">No projects available</option>
                    ) : (
                      projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.fileCount} files)
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium block">Target repository</label>
                  {repos.length > 0 ? (
                    <select
                      value={targetRepo}
                      onChange={(e) => {
                        setTargetRepo(e.target.value);
                        const match = repos.find((r) => r.fullName === e.target.value);
                        if (match) setTargetBranch(match.defaultBranch || 'main');
                      }}
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                    >
                      {repos.map((r) => (
                        <option key={r.id} value={r.fullName}>
                          {r.fullName} {r.private ? '(private)' : '(public)'}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={targetRepo}
                      onChange={(e) => setTargetRepo(e.target.value)}
                      placeholder="owner/repository"
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                    />
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium block">Branch</label>
                  <input
                    type="text"
                    value={targetBranch}
                    onChange={(e) => setTargetBranch(e.target.value)}
                    placeholder="main"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium block">Commit message</label>
                  <input
                    type="text"
                    value={commitMsg}
                    onChange={(e) => setCommitMsg(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!selectedProjectId || !targetRepo.trim() || pushBusy}
                  className="h-10 px-5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-40"
                >
                  {pushBusy ? 'Checking diff…' : 'Preview diff & push'}
                </button>
              </div>
            </form>
          )}

          {/* Tab: Env vars */}
          {tab === 'env' && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => void loadEnvs(e)}
                className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 flex flex-col sm:flex-row gap-3 items-end"
              >
                <div className="flex-1 w-full space-y-1">
                  <label className="text-xs font-medium block">Vercel project name or ID</label>
                  <input
                    type="text"
                    value={envProject}
                    onChange={(e) => setEnvProject(e.target.value)}
                    placeholder="e.g. my-aigobuild-app"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!envProject.trim() || envLoading}
                  className="h-10 px-5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-40"
                >
                  {envLoading ? 'Loading…' : 'Load variables'}
                </button>
              </form>

              {envError && (
                <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs">
                  {envError}
                </div>
              )}
              {envNotice && (
                <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs">
                  {envNotice}
                </div>
              )}

              <form
                onSubmit={(e) => void handleAddEnv(e)}
                className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 space-y-3"
              >
                <h3 className="text-sm font-semibold">Add encrypted environment variable</h3>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3">
                  <input
                    type="text"
                    value={newEnvKey}
                    onChange={(e) => setNewEnvKey(e.target.value.toUpperCase())}
                    placeholder="UPPERCASE_KEY"
                    className="h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                  />
                  <input
                    type="password"
                    autoComplete="off"
                    value={newEnvValue}
                    onChange={(e) => setNewEnvValue(e.target.value)}
                    placeholder="Secret value (never returned)"
                    className="h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                  />
                  <button
                    type="submit"
                    disabled={!envProject.trim() || !newEnvKey.trim() || !newEnvValue}
                    className="h-10 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-40"
                  >
                    Add
                  </button>
                </div>
              </form>

              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
                {envs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500">
                    Load a connected Vercel project to view environment variable keys (values are encrypted and hidden).
                  </div>
                ) : (
                  <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {envs.map((ev) => (
                      <li key={ev.id} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-mono font-semibold truncate">{ev.key}</p>
                          <p className="text-[11px] text-zinc-500 font-mono">
                            {ev.target.join(', ')} · {ev.type}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteEnv(ev.id)}
                          className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                          aria-label={`Delete ${ev.key}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Tab: Domains */}
          {tab === 'domains' && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => void loadDomains(e)}
                className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 flex flex-col sm:flex-row gap-3 items-end"
              >
                <div className="flex-1 w-full space-y-1">
                  <label className="text-xs font-medium block">Vercel project name or ID</label>
                  <input
                    type="text"
                    value={domainProject}
                    onChange={(e) => setDomainProject(e.target.value)}
                    placeholder="e.g. my-aigobuild-app"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!domainProject.trim() || domainLoading}
                  className="h-10 px-5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-40"
                >
                  {domainLoading ? 'Loading…' : 'Load domains'}
                </button>
              </form>

              {domainError && (
                <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs">
                  {domainError}
                </div>
              )}
              {domainNotice && (
                <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs">
                  {domainNotice}
                </div>
              )}

              <form
                onSubmit={(e) => void handleAddDomain(e)}
                className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 flex flex-col sm:flex-row gap-3"
              >
                <input
                  type="text"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="app.example.com"
                  className="flex-1 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={!domainProject.trim() || !newDomain.trim()}
                  className="h-10 px-5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-40"
                >
                  Add domain
                </button>
              </form>

              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
                {domains.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500">
                    Load a Vercel project to inspect or attach custom domains.
                  </div>
                ) : (
                  <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {domains.map((dom) => (
                      <li key={dom.name} className="px-4 py-3 flex items-center justify-between text-xs">
                        <span className="font-mono font-medium">{dom.name}</span>
                        <span className="font-mono text-[11px] text-zinc-500">
                          {dom.verified ? 'Verified' : 'Pending DNS'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Build logs modal */}
          {logModalId && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden flex flex-col max-h-[82vh]">
                <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold truncate">
                    Build logs · {logModalId}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLogModalId(null)}
                    className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    aria-label="Close logs"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-4 bg-[#09090b] text-zinc-200 font-mono text-[11px] overflow-y-auto flex-1 space-y-1">
                  {logsLoading ? (
                    <p className="text-zinc-500">Fetching events from Vercel…</p>
                  ) : logsError ? (
                    <p className="text-zinc-300">{logsError}</p>
                  ) : logs.length === 0 ? (
                    <p className="text-zinc-500">No log lines returned for this deployment.</p>
                  ) : (
                    logs.map((line, i) => (
                      <div key={i} className="whitespace-pre-wrap break-words leading-relaxed">
                        <span className="text-zinc-500 mr-2">
                          {new Date(line.timestamp).toLocaleTimeString()}
                        </span>
                        <span>{line.text || `[${line.type}]`}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      {diffPreview && (
        <DiffReviewModal
          existingFiles={diffPreview.remoteFiles}
          proposedFiles={diffPreview.localFiles}
          summary={`Compare local files against ${diffPreview.repo} (${diffPreview.branch}) before committing.`}
          onAccept={(selected) => {
            setDiffPreview(null);
            void executeGitHubPush(selected);
          }}
          onDiscard={() => setDiffPreview(null)}
        />
      )}
    </AppShell>
  );
}
