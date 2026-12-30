import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  Globe,
  KeyRound,
  RefreshCw,
  Rocket,
  RotateCcw,
  ScrollText,
  Search,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AuthGatePanel } from '../components/AuthGatePanel';
import { DiffReviewModal } from '../components/DiffReviewModal';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { ProviderLogo } from '../components/ProviderLogo';
import { ProjectBrandIcon, RichSelect } from '../components/RichSelect';
import deployPhoto from '../assets/images/docs_cloud_deploy_1798542811207.jpg';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';
import { listProjectFiles } from '../services/storage';
import type { ProjectFile } from '../types';
import {
  classifyLogLevel,
  countLogsByLevel,
  filterDeploymentLogs,
  formatLogsAsText,
  getEligibleRollbackIds,
  type LogLevelFilter,
} from '../utils/deploymentLogs';
import { detectLanguage, encodeFileId, type ParsedFileBlock } from '../utils/fileParser';
import {
  buildAutoFixPromptFromReadiness,
  evaluateReadinessChecklist,
  type ReadinessCategory,
} from '../utils/readinessChecklist';
import { listProjectSnapshots } from '../utils/snapshots';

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
  const [logQuery, setLogQuery] = useState('');
  const [logLevel, setLogLevel] = useState<LogLevelFilter>('all');
  const [logsCopied, setLogsCopied] = useState(false);

  const [historyTargetFilter, setHistoryTargetFilter] = useState<'all' | 'production' | 'preview'>('all');
  const [historyQuery, setHistoryQuery] = useState('');
  const [rollbackCandidate, setRollbackCandidate] = useState<VercelDeploymentItem | null>(null);
  const [rollbackBusy, setRollbackBusy] = useState(false);

  const [readinessFiles, setReadinessFiles] = useState<ProjectFile[]>([]);
  const [supabaseConnected, setSupabaseConnected] = useState(false);
  const [supabaseDdlEnabled, setSupabaseDdlEnabled] = useState(false);
  const [readinessFilter, setReadinessFilter] = useState<'all' | ReadinessCategory>('all');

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

  useEffect(() => {
    let active = true;
    if (!user || !selectedProjectId) {
      setReadinessFiles([]);
      return;
    }
    void listProjectFiles(user.uid, selectedProjectId)
      .then((list) => {
        if (active) setReadinessFiles(list);
      })
      .catch(() => {
        if (active) setReadinessFiles([]);
      });
    return () => {
      active = false;
    };
  }, [selectedProjectId, user]);

  useEffect(() => {
    let active = true;
    if (!user || !activeWorkspaceId) {
      setSupabaseConnected(false);
      setSupabaseDdlEnabled(false);
      return;
    }
    void apiRequest<{ ddlEnabled?: boolean }>(
      `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/database/schema`
    )
      .then((res) => {
        if (!active) return;
        setSupabaseConnected(true);
        setSupabaseDdlEnabled(Boolean(res?.ddlEnabled));
      })
      .catch(() => {
        if (!active) return;
        setSupabaseConnected(false);
        setSupabaseDdlEnabled(false);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspaceId, user]);

  const selectedProjectObj = projects.find((p) => p.id === selectedProjectId) ?? null;

  const readinessReport = useMemo(() => {
    const hasSnapshot = selectedProjectId
      ? listProjectSnapshots(selectedProjectId).length > 0
      : false;
    return evaluateReadinessChecklist({
      files: readinessFiles,
      entryFile: selectedProjectObj?.entryFile ?? 'index.html',
      vercelConnected: Boolean(data?.vercelConnected),
      supabaseConnected,
      ddlEnabled: supabaseDdlEnabled,
      hasSnapshot,
    });
  }, [
    data?.vercelConnected,
    readinessFiles,
    selectedProjectId,
    selectedProjectObj?.entryFile,
    supabaseConnected,
    supabaseDdlEnabled,
  ]);

  const readinessFixPrompt = useMemo(
    () => buildAutoFixPromptFromReadiness(readinessReport.items),
    [readinessReport.items]
  );

  const visibleReadinessItems = useMemo(() => {
    if (readinessFilter === 'all') return readinessReport.items;
    return readinessReport.items.filter((i) => i.category === readinessFilter);
  }, [readinessFilter, readinessReport.items]);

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
    setLogQuery('');
    setLogLevel('all');
    setLogsCopied(false);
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

  const handleConfirmRollback = async () => {
    if (!activeWorkspaceId || !rollbackCandidate) return;
    setRollbackBusy(true);
    setError(null);
    setDeployNotice(null);
    try {
      await apiRequest<{ ok: boolean }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/deployments/vercel/rollback`,
        {
          method: 'POST',
          body: {
            deploymentId: rollbackCandidate.uid,
            projectName: rollbackCandidate.name,
          },
        }
      );
      setDeployNotice(
        `Instant Rollback triggered for ${rollbackCandidate.name} → ${rollbackCandidate.uid}. Production domains will re-route without rebuilding.`
      );
      setRollbackCandidate(null);
      await loadDeployments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Instant Rollback failed.');
      setRollbackCandidate(null);
    } finally {
      setRollbackBusy(false);
    }
  };

  const filteredDeployments = useMemo(() => {
    const list = data?.vercelDeployments ?? [];
    const q = historyQuery.trim().toLowerCase();
    return list.filter((d) => {
      const target = d.target === 'production' ? 'production' : 'preview';
      if (historyTargetFilter !== 'all' && target !== historyTargetFilter) return false;
      if (q && !d.name.toLowerCase().includes(q) && !d.state.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data?.vercelDeployments, historyQuery, historyTargetFilter]);

  const eligibleRollbackIds = useMemo(() => {
    const byProject = new Map<string, VercelDeploymentItem[]>();
    for (const d of data?.vercelDeployments ?? []) {
      const arr = byProject.get(d.name) ?? [];
      arr.push(d);
      byProject.set(d.name, arr);
    }
    const eligible = new Set<string>();
    byProject.forEach((items) => {
      getEligibleRollbackIds(items).forEach((id) => eligible.add(id));
    });
    return eligible;
  }, [data?.vercelDeployments]);

  const logCounts = useMemo(() => countLogsByLevel(logs), [logs]);
  const filteredLogs = useMemo(
    () => filterDeploymentLogs(logs, { query: logQuery, level: logLevel }),
    [logs, logQuery, logLevel]
  );

  const handleCopyLogs = async () => {
    const text = formatLogsAsText(filteredLogs);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setLogsCopied(true);
      window.setTimeout(() => setLogsCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const handleDownloadLogs = () => {
    const text = formatLogsAsText(filteredLogs);
    if (!text || !logModalId) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aigobuild-${logModalId.slice(0, 12)}.log`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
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
      <div className="mb-6">
        <PageMediaBanner
          compact
          eyebrow="Release Pipeline"
          title="Ship to production with confidence"
          description="Deploy directly to Vercel, sync source repositories to GitHub, manage environment variables, and attach custom domains."
          imageSrc={deployPhoto}
          imageAlt="Brutalist brushed aluminum and glass deployment fins"
          logos={['vercel', 'github', 'netlify', 'cloudflare', 'docker']}
        />
      </div>
      {!user ? (
        <AuthGatePanel
          title="Sign in to deploy projects"
          description="Deployment tokens for Vercel and GitHub are encrypted per workspace and verified live before any deployment starts."
        />
      ) : (
        <div className="space-y-6">
          {/* Provider status strip */}
          <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex items-center -space-x-2 shrink-0">
                <ProviderLogo providerId="vercel" size={38} />
                <ProviderLogo providerId="github" size={38} />
              </div>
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
                  {t.id === 'github' ? (
                    <ProviderLogo providerId="github" size={14} bare />
                  ) : t.id === 'deploy' ? (
                    <ProviderLogo providerId="vercel" size={13} bare />
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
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
                    <RichSelect
                      id="dep-project"
                      ariaLabel="Project"
                      size="md"
                      value={selectedProjectId}
                      onChange={setSelectedProjectId}
                      disabled={projects.length === 0}
                      searchable={projects.length > 5}
                      placeholder="No projects created yet"
                      options={projects.map((p) => ({
                        value: p.id,
                        label: p.name,
                        description: `${p.fileCount} ${p.fileCount === 1 ? 'file' : 'files'}`,
                        icon: <ProjectBrandIcon iconUrl={p.iconUrl} name={p.name} size={16} />,
                      }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="dep-target" className="text-[11px] font-medium text-zinc-500">
                      Environment
                    </label>
                    <RichSelect
                      id="dep-target"
                      ariaLabel="Environment"
                      size="md"
                      value={deployTarget}
                      onChange={(val) =>
                        setDeployTarget(val === 'production' ? 'production' : 'preview')
                      }
                      options={[
                        { value: 'preview', label: 'Preview', description: 'Shareable staging URL' },
                        { value: 'production', label: 'Production', description: 'Live custom domain', logoId: 'vercel' },
                      ]}
                    />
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

              {/* Production Readiness Checklist */}
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <ShieldCheck className="w-4 h-4 text-zinc-500" />
                      <h3 className="text-sm font-semibold">Production readiness checklist</h3>
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
                        {readinessReport.score}% · {readinessReport.passed}/{readinessReport.total} passed
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500">
                      {readinessReport.readyToShip
                        ? 'All launch-critical checks passed for deployment.'
                        : `${readinessReport.failed} blocker(s), ${readinessReport.warnings} recommendation(s) before production launch.`}
                    </p>
                  </div>
                  {readinessFixPrompt && selectedProjectId && (
                    <button
                      type="button"
                      onClick={() =>
                        navigate('/workspace', {
                          projectId: selectedProjectId,
                          pendingMode: 'build',
                          pendingPrompt: readinessFixPrompt,
                        })
                      }
                      className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-center whitespace-nowrap"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      Fix issues with AI
                    </button>
                  )}
                </div>

                <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5 bg-zinc-50/50 dark:bg-zinc-900/20">
                  <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-[#09090b] dark:bg-[#fafafa] transition-all duration-300"
                      style={{ width: `${readinessReport.score}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {(['all', 'build', 'mobile', 'security', 'database', 'deploy'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setReadinessFilter(cat)}
                        className={`h-7 px-2.5 rounded-md text-[11px] font-medium capitalize border whitespace-nowrap shrink-0 transition-colors ${
                          readinessFilter === cat
                            ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {visibleReadinessItems.map((item) => {
                    const Icon =
                      item.status === 'pass'
                        ? CheckCircle2
                        : item.status === 'fail'
                        ? AlertCircle
                        : AlertTriangle;
                    return (
                      <div
                        key={item.id}
                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 shrink-0 mt-0.5 text-zinc-600 dark:text-zinc-300" />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold">{item.title}</span>
                              <span className="text-[10px] font-mono uppercase text-zinc-500">
                                {item.category} · {item.status}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-500 leading-relaxed">{item.detail}</p>
                          </div>
                        </div>
                        {item.actionLabel && item.actionRoute && (
                          <button
                            type="button"
                            onClick={() => navigate(item.actionRoute!)}
                            className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900 shrink-0 self-start sm:self-center whitespace-nowrap"
                          >
                            {item.actionLabel}
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-sm font-semibold">Deployment history</h3>
                    <span className="text-[11px] font-mono text-zinc-500">
                      {data?.vercelConnected
                        ? `${filteredDeployments.length} / ${data.vercelDeployments.length}`
                        : `${data?.recorded.length ?? 0} recorded`}
                    </span>
                  </div>
                  {data?.vercelConnected && data.vercelDeployments.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                        {(['all', 'production', 'preview'] as const).map((tf) => (
                          <button
                            key={tf}
                            type="button"
                            onClick={() => setHistoryTargetFilter(tf)}
                            className={`h-6 px-2.5 rounded text-[11px] capitalize font-medium transition-colors ${
                              historyTargetFilter === tf
                                ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                                : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                            }`}
                          >
                            {tf}
                          </button>
                        ))}
                      </div>
                      <div className="relative">
                        <Search className="w-3 h-3 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={historyQuery}
                          onChange={(e) => setHistoryQuery(e.target.value)}
                          placeholder="Filter name or status"
                          aria-label="Filter deployments"
                          className="h-7 pl-7 pr-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent text-[11px] w-40"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {loading && !data ? (
                  <div className="p-10 text-center text-xs text-zinc-500">Loading deployment history…</div>
                ) : data?.vercelConnected && filteredDeployments.length > 0 ? (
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
                        {filteredDeployments.map((d) => {
                          const canRollback = eligibleRollbackIds.has(d.uid);
                          return (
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
                                  {canRollback && (
                                    <button
                                      type="button"
                                      onClick={() => setRollbackCandidate(d)}
                                      className="h-7 px-2.5 rounded-md border border-zinc-400 dark:border-zinc-600 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                                    >
                                      <RotateCcw className="w-3 h-3" /> Rollback
                                    </button>
                                  )}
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
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-10 text-center text-xs text-zinc-500">
                    {data?.vercelConnected
                      ? data.vercelDeployments.length > 0
                        ? 'No deployments match your current filter.'
                        : 'No Vercel deployments found yet.'
                      : 'Connect Vercel in Integrations to view live deployments, Instant Rollback, and filtered build logs.'}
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
                  <RichSelect
                    ariaLabel="AigoBuild project"
                    value={selectedProjectId}
                    onChange={setSelectedProjectId}
                    size="md"
                    disabled={projects.length === 0}
                    placeholder="No projects available"
                    triggerClassName="w-full"
                    menuClassName="min-w-full"
                    options={projects.map((p) => ({
                      value: p.id,
                      label: p.name,
                      description: `${p.fileCount} ${p.fileCount === 1 ? 'file' : 'files'}`,
                      icon: <ProjectBrandIcon iconUrl={p.iconUrl} name={p.name} size={16} />,
                    }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium block">Target repository</label>
                  {repos.length > 0 ? (
                    <RichSelect
                      ariaLabel="Target repository"
                      value={targetRepo}
                      onChange={(val) => {
                        setTargetRepo(val);
                        const match = repos.find((r) => r.fullName === val);
                        if (match) setTargetBranch(match.defaultBranch || 'main');
                      }}
                      size="md"
                      searchable={repos.length > 6}
                      triggerClassName="w-full font-mono"
                      menuClassName="min-w-full"
                      options={repos.map((r) => ({
                        value: r.fullName,
                        label: r.fullName,
                        description: r.private ? 'Private repository' : 'Public repository',
                        logoId: 'github',
                        badge: r.private ? 'Private' : 'Public',
                      }))}
                    />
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

          {/* Filtered build logs modal */}
          {logModalId && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Deployment build logs"
                className="w-full max-w-3xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden flex flex-col max-h-[85vh]"
              >
                <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-semibold truncate">
                    Build logs · {logModalId}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyLogs()}
                      disabled={filteredLogs.length === 0}
                      className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
                    >
                      {logsCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {logsCopied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadLogs}
                      disabled={filteredLogs.length === 0}
                      className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-[11px] inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
                    >
                      <Download className="w-3 h-3" />
                      .log
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogModalId(null)}
                      className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
                      aria-label="Close logs"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {logs.length > 0 && (
                  <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 flex-wrap">
                      {(['all', 'error', 'warn', 'command', 'info'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setLogLevel(lvl)}
                          className={`h-6 px-2 rounded text-[10px] font-mono capitalize inline-flex items-center gap-1 border transition-colors ${
                            logLevel === lvl
                              ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                          }`}
                        >
                          {lvl}
                          <span className="opacity-70 tabular-nums">{logCounts[lvl]}</span>
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <Search className="w-3 h-3 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={logQuery}
                        onChange={(e) => setLogQuery(e.target.value)}
                        placeholder="Search logs…"
                        aria-label="Search build logs"
                        className="h-7 pl-7 pr-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-[11px] font-mono w-44"
                      />
                    </div>
                  </div>
                )}
                <div className="p-4 bg-[#09090b] text-zinc-200 font-mono text-[11px] overflow-y-auto flex-1 space-y-1">
                  {logsLoading ? (
                    <p className="text-zinc-500">Fetching events from Vercel…</p>
                  ) : logsError ? (
                    <p className="text-zinc-300">{logsError}</p>
                  ) : filteredLogs.length === 0 ? (
                    <p className="text-zinc-500">
                      {logs.length === 0
                        ? 'No log lines returned for this deployment.'
                        : 'No log lines match the current filter.'}
                    </p>
                  ) : (
                    filteredLogs.map((line, i) => {
                      const lvl = classifyLogLevel(line);
                      return (
                        <div
                          key={i}
                          className={`whitespace-pre-wrap break-words leading-relaxed px-1.5 py-0.5 rounded ${
                            lvl === 'error'
                              ? 'bg-zinc-900 border-l-2 border-zinc-100 text-white'
                              : lvl === 'warn'
                                ? 'bg-zinc-900/60 border-l-2 border-zinc-500 text-zinc-200'
                                : 'text-zinc-300'
                          }`}
                        >
                          <span className="text-zinc-500 mr-2 tabular-nums">
                            {new Date(line.timestamp).toLocaleTimeString()}
                          </span>
                          <span className="text-[10px] uppercase text-zinc-500 mr-2">[{lvl}]</span>
                          <span>{line.text || `[${line.type}]`}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Instant Rollback confirmation modal */}
          {rollbackCandidate && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Confirm Instant Rollback"
                className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4"
              >
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold">Confirm Instant Rollback</h3>
                  <p className="text-xs text-zinc-500 leading-relaxed">
                    Re-route production domains for <span className="font-mono text-[#09090b] dark:text-[#fafafa]">{rollbackCandidate.name}</span> to deployment{' '}
                    <span className="font-mono text-[#09090b] dark:text-[#fafafa]">{rollbackCandidate.uid.slice(0, 14)}</span> created{' '}
                    {new Date(rollbackCandidate.createdAt).toLocaleString()}.
                  </p>
                  <p className="text-[11px] text-zinc-500 pt-1 leading-relaxed">
                    Instant Rollback switches traffic without rebuilding. The restored build retains the environment variables captured when it was originally built.
                  </p>
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={rollbackBusy}
                    onClick={() => setRollbackCandidate(null)}
                    className="h-9 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={rollbackBusy}
                    onClick={() => void handleConfirmRollback()}
                    className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {rollbackBusy ? 'Rolling back…' : 'Rollback production'}
                  </button>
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
