import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  Shield,
  Wrench,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';
import { listProjectFiles } from '../services/storage';
import { appendAiTask, createAiTask, updateAiTask } from '../utils/aiTasks';
import { scanProjectSecurity, type SecurityScanReport } from '../utils/securityScanner';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { ProjectBrandIcon, RichSelect } from '../components/RichSelect';
import { OwaspReferencePanel } from '../components/StandardsCard';
import securityPhoto from '../assets/images/docs_security_vault_1798542810929.jpg';

interface EnvCheckResponse {
  checkedAt: number;
  checks: Array<{
    key: string;
    label: string;
    configured: boolean;
    scope: string;
    required: boolean;
  }>;
  leakedClientVars: string[];
}

export function SecurityPage() {
  const { user, projects, navigate } = useApp();
  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const projectId = selectedProjectId || activeProjects[0]?.id || '';

  const [scanning, setScanning] = useState(false);
  const [report, setReport] = useState<SecurityScanReport | null>(null);
  const [envStatus, setEnvStatus] = useState<EnvCheckResponse | null>(null);
  const [envError, setEnvError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void apiRequest<EnvCheckResponse>('/api/security/env-check')
      .then((res) => {
        if (active) setEnvStatus(res);
      })
      .catch((err) => {
        if (active) setEnvError(err instanceof Error ? err.message : 'Could not fetch environment status.');
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedProject = activeProjects.find((p) => p.id === projectId) ?? null;

  const handleRunScan = async () => {
    if (!projectId || !selectedProject) return;
    setScanning(true);
    const task = createAiTask({
      projectId,
      projectName: selectedProject.name,
      title: 'Security inspector scan',
      mode: 'security',
      prompt: 'Inspect source code for secrets, XSS, RLS flaws, API issues, and unpinned scripts.',
      initialStatus: 'running',
    });
    appendAiTask(task);

    try {
      const files = await listProjectFiles(user?.uid ?? null, projectId);
      const result = scanProjectSecurity(files);
      setReport(result);
      updateAiTask(
        task.id,
        {
          status: 'completed',
          progress: 100,
          finishedAt: Date.now(),
        },
        {
          at: Date.now(),
          level: result.counts.critical > 0 || result.counts.high > 0 ? 'warn' : 'info',
          message: `Scanned ${result.scannedFiles} file(s). Score: ${result.score}/100 (${result.findings.length} finding(s)).`,
        }
      );
    } finally {
      setScanning(false);
    }
  };

  const handleFixFindings = () => {
    if (!projectId || !report || report.findings.length === 0) return;
    const summary = report.findings
      .slice(0, 12)
      .map((f) => `- [${f.severity.toUpperCase()}] ${f.file}:${f.line} — ${f.title}. ${f.remediation}`)
      .join('\n');
    navigate('/workspace', {
      projectId,
      pendingMode: 'build',
      pendingPrompt: `Remediate the following security findings cleanly without breaking functionality:\n\n${summary}`,
    });
  };

  return (
    <AppShell
      title="Security Inspector"
      subtitle="Scan real project files for exposed secrets, XSS patterns, missing RLS policies, insecure API usage, and unpinned CDN scripts—plus inspect server environment hygiene safely."
    >
      <PageMediaBanner
        compact
        eyebrow="Security & Guardrails"
        title="Audit secrets, RLS, and runtime hygiene"
        description="Inspect project files for exposed credentials, XSS vectors, missing database policies, and server environment health before shipping."
        imageSrc={securityPhoto}
        imageAlt="Matte-black machined titanium vault block representing application security"
        logos={['owasp', 'supabase', 'firebase', 'sentry', 'cloudflare', 'auth']}
      />
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="flex-1 sm:max-w-xs min-w-0">
          <RichSelect
            ariaLabel="Select project to scan"
            value={projectId}
            onChange={(val) => setSelectedProjectId(val)}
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

        <div className="flex items-center gap-2 sm:ml-auto">
          {report && report.findings.length > 0 && (
            <button
              type="button"
              onClick={handleFixFindings}
              className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" />
              Remediate with AI
            </button>
          )}
          <button
            type="button"
            disabled={!projectId || scanning}
            onClick={() => void handleRunScan()}
            className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
          >
            {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {scanning ? 'Scanning...' : 'Run Security Scan'}
          </button>
        </div>
      </div>

      {/* Scan Findings */}
      {!report ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center space-y-2">
          <Shield className="w-6 h-6 mx-auto text-zinc-400" />
          <h3 className="font-display text-base font-semibold">Run a scan to inspect project security</h3>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            AigoBuild never claims a project is secure without actually checking its files and environment configuration.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Security Score', value: `${report.score}/100` },
              { label: 'Critical', value: report.counts.critical },
              { label: 'High', value: report.counts.high },
              { label: 'Medium', value: report.counts.medium },
              { label: 'Low', value: report.counts.low },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4"
              >
                <p className="text-[11px] text-zinc-500">{s.label}</p>
                <p className="font-display text-2xl font-semibold tabular-nums mt-1">{s.value}</p>
              </div>
            ))}
          </div>

          {report.findings.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 flex items-center gap-3 text-sm">
              <CheckCircle2 className="w-5 h-5 text-zinc-500 shrink-0" />
              <span>
                No static issues detected across {report.scannedFiles} scanned file(s). Always review backend auth and database RLS before production launch.
              </span>
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
              {report.findings.map((finding) => (
                <div key={finding.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-sm font-semibold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-zinc-500 shrink-0" />
                      {finding.title}
                    </p>
                    <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
                      {finding.severity} · {finding.category}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-zinc-500">
                    {finding.file}:{finding.line} — {finding.snippet}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Remediation: {finding.remediation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Server Environment Variable Hygiene */}
      <section className="space-y-3 pt-2">
        <div>
          <h2 className="font-display text-base font-semibold">Platform Environment Checks</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Verifies boolean presence only—secret values are never transmitted to the browser.
          </p>
        </div>

        {envError ? (
          <p className="text-xs text-zinc-500">{envError}</p>
        ) : envStatus ? (
          <div className="space-y-3">
            {envStatus.leakedClientVars.length > 0 && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-900 text-xs"
              >
                Warning: Server-only secrets detected with a VITE_ prefix:{' '}
                <span className="font-mono">{envStatus.leakedClientVars.join(', ')}</span>
              </div>
            )}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
              {envStatus.checks.map((item) => (
                <div key={item.key} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{item.label}</p>
                    <p className="font-mono text-[10px] text-zinc-500">
                      {item.key} · {item.scope}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300 shrink-0">
                    {item.configured ? 'Configured' : 'Not set'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-zinc-500">Checking server environment...</p>
        )}
      </section>
      <div className="mt-6">
        <OwaspReferencePanel />
      </div>
    </AppShell>
  );
}
