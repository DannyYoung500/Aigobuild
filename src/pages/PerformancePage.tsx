import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Gauge, Loader2, Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { listProjectFiles } from '../services/storage';
import { appendAiTask, createAiTask, updateAiTask } from '../utils/aiTasks';
import {
  analyzeProjectPerformance,
  type PerformanceReport,
} from '../utils/performanceMonitor';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { ProjectBrandIcon, RichSelect } from '../components/RichSelect';
import { WebVitalsReferencePanel } from '../components/StandardsCard';
import perfPhoto from '../assets/images/template_analytics_mono_1798229342857.jpg';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function PerformancePage() {
  const { user, projects, navigate } = useApp();
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? '');
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  const runAudit = useCallback(async () => {
    if (!activeProject) return;
    setRunning(true);
    setError(null);
    const task = createAiTask({
      projectId: activeProject.id,
      projectName: activeProject.name,
      title: `Performance audit · ${activeProject.name}`,
      mode: 'plan',
      prompt: 'Audit bundle weight, render-blocking scripts, image lazy loading, and DOM complexity.',
      initialStatus: 'running',
    });
    appendAiTask(task);
    try {
      const files = await listProjectFiles(user?.uid ?? null, activeProject.id);
      const result = analyzeProjectPerformance(files);
      setReport(result);
      updateAiTask(
        task.id,
        { status: 'completed', progress: 100, finishedAt: Date.now() },
        {
          at: Date.now(),
          level: result.findings.some((f) => f.severity === 'high') ? 'warn' : 'info',
          message: `Score ${result.score}/100 · ${formatBytes(result.totalBytes)} source · ${result.findings.length} finding(s).`,
        }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Performance audit failed.';
      setError(msg);
      updateAiTask(task.id, { status: 'failed', errorMessage: msg, finishedAt: Date.now() });
    } finally {
      setRunning(false);
    }
  }, [activeProject, user?.uid]);

  const optimizePrompt = report && report.findings.length > 0
    ? `Optimize performance in this project based on these static audit findings (score ${report.score}/100, total ${formatBytes(report.totalBytes)}):\n${report.findings
        .map((f) => `- [${f.severity}] ${f.title}${f.file ? ` (${f.file})` : ''}: ${f.recommendation}`)
        .join('\n')}`
    : '';

  return (
    <AppShell
      title="Performance Monitor"
      subtitle="Measure uncompressed source weight, HTML/CSS/JS breakdowns, render-blocking external scripts, eager image loading, and estimated DOM complexity directly from saved project files."
      actions={
        <button
          type="button"
          onClick={() => void runAudit()}
          disabled={!activeProject || running}
          className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
        >
          {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Gauge className="w-3.5 h-3.5" />}
          {running ? 'Auditing…' : 'Run audit'}
        </button>
      }
    >
      <div className="space-y-6">
        <PageMediaBanner
          compact
          eyebrow="Speed & Weight"
          title="Source weight & rendering audit"
          description="Break down HTML, CSS, and JS footprints, flag render-blocking scripts, check lazy-loaded images, and inspect DOM complexity per project."
          imageSrc={perfPhoto}
          imageAlt="Monochrome architectural analytics grid artwork"
          logos={['lighthouse', 'vite', 'nextjs', 'vercel', 'cloudflare', 'analytics']}
        />
        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1.5 flex-1 max-w-md">
            <label htmlFor="perf-project" className="text-[11px] font-medium text-zinc-500">
              Target project
            </label>
            <RichSelect
              id="perf-project"
              ariaLabel="Target project"
              size="md"
              value={selectedProjectId}
              onChange={(val) => {
                setSelectedProjectId(val);
                setReport(null);
              }}
              disabled={projects.length === 0}
              searchable={projects.length > 5}
              placeholder="No projects yet"
              options={projects.map((p) => ({
                value: p.id,
                label: p.name,
                description: `${p.fileCount} ${p.fileCount === 1 ? 'file' : 'files'}`,
                icon: <ProjectBrandIcon iconUrl={p.iconUrl} name={p.name} size={16} />,
              }))}
            />
          </div>
          {report && optimizePrompt && activeProject && (
            <button
              type="button"
              onClick={() =>
                navigate('/workspace', {
                  projectId: activeProject.id,
                  pendingPrompt: optimizePrompt,
                  pendingMode: 'build',
                })
              }
              className="h-10 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Optimize with AI
            </button>
          )}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl border border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-900 text-xs">
            {error}
          </div>
        )}

        {!report ? (
          <div className="border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl p-12 text-center space-y-2">
            <Gauge className="w-6 h-6 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium">Run a static performance audit</p>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Select a saved project to calculate real file sizes, script loading behavior, image attributes, and DOM size. Note: live network Core Web Vitals require a deployed URL.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl p-4">
                <p className="text-[11px] font-mono text-zinc-500 uppercase">Score</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">{report.score} / 100</p>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl p-4">
                <p className="text-[11px] font-mono text-zinc-500 uppercase">Total source</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">{formatBytes(report.totalBytes)}</p>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl p-4">
                <p className="text-[11px] font-mono text-zinc-500 uppercase">Est. DOM tags</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">{report.estimatedNodeCount}</p>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl p-4">
                <p className="text-[11px] font-mono text-zinc-500 uppercase">External refs</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">{report.externalResourceCount}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              {[
                { label: 'HTML', value: formatBytes(report.htmlBytes) },
                { label: 'CSS', value: formatBytes(report.cssBytes) },
                { label: 'JavaScript / TS', value: formatBytes(report.jsBytes) },
                { label: 'Images / Files', value: `${report.imageCount} imgs · ${report.fileCount} files` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] rounded-xl px-4 py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-zinc-500">{stat.label}</span>
                  <span className="font-mono font-medium tabular-nums">{stat.value}</span>
                </div>
              ))}
            </div>

            {report.findings.length === 0 ? (
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-8 text-center space-y-2">
                <CheckCircle2 className="w-6 h-6 mx-auto text-[#09090b] dark:text-[#fafafa]" />
                <p className="text-sm font-semibold">No static performance bottlenecks found</p>
                <p className="text-xs text-zinc-500">
                  Audited {report.fileCount} file(s) at {new Date(report.ranAt).toLocaleTimeString()}.
                </p>
              </div>
            ) : (
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl divide-y divide-zinc-200 dark:divide-zinc-800">
                {report.findings.map((finding) => (
                  <div key={finding.id} className="p-4 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-zinc-500" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold">{finding.title}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 uppercase text-zinc-500">
                          {finding.severity}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500">{finding.detail}</p>
                      <p className="text-xs text-zinc-700 dark:text-zinc-300">
                        {finding.recommendation}
                      </p>
                      {finding.file && (
                        <p className="text-[11px] font-mono text-zinc-400">{finding.file}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <WebVitalsReferencePanel />
      </div>
    </AppShell>
  );
}
