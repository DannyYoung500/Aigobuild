import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  Wrench,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { listProjectFiles } from '../services/storage';
import { appendAiTask, createAiTask, updateAiTask } from '../utils/aiTasks';
import { buildPreviewDocument } from '../utils/previewBuilder';
import { runStaticProjectTests, type ProjectTestReport } from '../utils/projectTester';

export function TestingPage() {
  const { user, projects, navigate } = useApp();
  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const projectId = selectedProjectId || activeProjects[0]?.id || '';

  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<ProjectTestReport | null>(null);
  const [runtimeErrors, setRuntimeErrors] = useState<string[]>([]);
  const [probeHtml, setProbeHtml] = useState<string | null>(null);
  const probeTimerRef = useRef<number | null>(null);

  const selectedProject = activeProjects.find((p) => p.id === projectId) ?? null;

  const handleRunSuite = async () => {
    if (!projectId || !selectedProject) return;
    setRunning(true);
    setRuntimeErrors([]);
    setReport(null);

    const task = createAiTask({
      projectId,
      projectName: selectedProject.name,
      title: 'Preview & automated test run',
      mode: 'test',
      prompt: 'Run build, mobile, link, form, accessibility, performance, and runtime checks.',
      initialStatus: 'running',
    });
    appendAiTask(task);

    try {
      const files = await listProjectFiles(user?.uid ?? null, projectId);
      const staticReport = runStaticProjectTests(files, selectedProject.entryFile || 'index.html');
      setReport(staticReport);

      // Run a real hidden sandboxed runtime probe to capture live JS console/runtime errors
      const built = buildPreviewDocument(files, selectedProject.entryFile || 'index.html');
      const captured: string[] = [];

      const onMsg = (e: MessageEvent) => {
        if (e.data?.source === 'aigobuild-preview' && (e.data.kind === 'runtime' || e.data.kind === 'console')) {
          const line = e.data.line ? `:${e.data.line}` : '';
          const msg = `[${e.data.kind}${line}] ${String(e.data.message || 'Runtime error')}`;
          if (!captured.includes(msg)) captured.push(msg);
        }
      };

      if (built.hasEntry) {
        window.addEventListener('message', onMsg);
        setProbeHtml(built.html);
        await new Promise<void>((resolve) => {
          probeTimerRef.current = window.setTimeout(() => {
            window.removeEventListener('message', onMsg);
            resolve();
          }, 1200);
        });
        setProbeHtml(null);
      }

      setRuntimeErrors(captured);
      updateAiTask(
        task.id,
        {
          status: staticReport.failed > 0 || captured.length > 0 ? 'failed' : 'completed',
          progress: 100,
          finishedAt: Date.now(),
          errorMessage:
            staticReport.failed > 0
              ? `${staticReport.failed} check(s) failed.`
              : captured.length > 0
              ? `${captured.length} runtime error(s) detected.`
              : undefined,
        },
        {
          at: Date.now(),
          level: staticReport.failed > 0 || captured.length > 0 ? 'warn' : 'info',
          message: `Completed: ${staticReport.passed} passed, ${staticReport.warnings} warnings, ${staticReport.failed} failed, ${captured.length} runtime errors.`,
        }
      );
    } finally {
      if (probeTimerRef.current) window.clearTimeout(probeTimerRef.current);
      setRunning(false);
    }
  };

  const handleFixWithAi = () => {
    if (!projectId || !report) return;
    const issues = [
      ...report.checks
        .filter((c) => c.status !== 'pass')
        .map((c) => `- [${c.status.toUpperCase()}] ${c.title}: ${c.detail}${c.recommendation ? ` (${c.recommendation})` : ''}`),
      ...runtimeErrors.map((e) => `- [RUNTIME] ${e}`),
    ];
    if (issues.length === 0) return;
    navigate('/workspace', {
      projectId,
      pendingMode: 'build',
      pendingPrompt: `Fix the following automated test findings and return complete updated files:\n\n${issues.join('\n')}`,
    });
  };

  const hasIssues = Boolean(report && (report.failed > 0 || report.warnings > 0 || runtimeErrors.length > 0));

  return (
    <AppShell
      title="Preview & Testing"
      subtitle="Run real static validation and live sandboxed runtime error probes on any project across build integrity, mobile responsiveness, links, forms, accessibility, and performance."
    >
      {/* Hidden runtime probe iframe */}
      {probeHtml && (
        <iframe
          title="Runtime test probe"
          sandbox="allow-scripts allow-forms"
          srcDoc={probeHtml}
          className="fixed -left-[9999px] top-0 w-[390px] h-[640px] opacity-0 pointer-events-none"
        />
      )}

      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <select
          aria-label="Select project to test"
          value={projectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] text-xs flex-1 sm:max-w-xs"
        >
          {activeProjects.length === 0 ? (
            <option value="">No projects yet</option>
          ) : (
            activeProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))
          )}
        </select>

        <div className="flex items-center gap-2 sm:ml-auto">
          {hasIssues && (
            <button
              type="button"
              onClick={handleFixWithAi}
              className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" />
              Fix with AI
            </button>
          )}
          <button
            type="button"
            disabled={!projectId || running}
            onClick={() => void handleRunSuite()}
            className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
          >
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {running ? 'Running checks...' : 'Run Tests'}
          </button>
        </div>
      </div>

      {!report ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-12 text-center space-y-2.5">
          <FlaskConical className="w-6 h-6 mx-auto text-zinc-400" />
          <h3 className="font-display text-base font-semibold">No test run yet</h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            Select a project and run the suite to inspect real validation results and sandboxed console output.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Passed', value: report.passed },
              { label: 'Warnings', value: report.warnings },
              { label: 'Failed', value: report.failed },
              { label: 'Runtime errors', value: runtimeErrors.length },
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

          {runtimeErrors.length > 0 && (
            <div
              role="alert"
              className="rounded-2xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 p-4 space-y-2"
            >
              <p className="text-xs font-semibold">Live Runtime Errors Detected</p>
              <div className="space-y-1 font-mono text-[11px]">
                {runtimeErrors.map((err, i) => (
                  <p key={i} className="break-words">{err}</p>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
            {report.checks.map((check) => {
              const Icon =
                check.status === 'pass'
                  ? CheckCircle2
                  : check.status === 'warn'
                  ? AlertTriangle
                  : XCircle;
              return (
                <div key={check.id} className="p-4 flex items-start gap-3">
                  <Icon className="w-4 h-4 mt-0.5 shrink-0 text-zinc-600 dark:text-zinc-300" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-sm font-medium">{check.title}</p>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        {check.category} · {check.status}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 leading-relaxed">{check.detail}</p>
                    {check.recommendation && (
                      <p className="text-xs text-zinc-700 dark:text-zinc-300">
                        Recommendation: {check.recommendation}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </AppShell>
  );
}
