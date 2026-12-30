import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  Stethoscope,
  Undo2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { listProjectFiles, saveProjectFiles, updateProjectMeta } from '../services/storage';
import { appendAiTask, createAiTask, updateAiTask } from '../utils/aiTasks';
import { applyDoctorAutoFixes } from '../utils/appDoctor';
import { buildPreviewDocument } from '../utils/previewBuilder';
import { runStaticProjectTests, type ProjectTestReport } from '../utils/projectTester';
import {
  listProjectSnapshots,
  restoreFilesFromSnapshot,
  saveProjectSnapshot,
} from '../utils/snapshots';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { ProjectBrandIcon, RichSelect } from '../components/RichSelect';
import testingPhoto from '../assets/images/docs_quality_testing_1798542809830.jpg';

type TestFilter = 'all' | 'fail' | 'warn' | 'pass';

export function TestingPage() {
  const { user, projects, navigate, patchProjectLocal } = useApp();
  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const projectId = selectedProjectId || activeProjects[0]?.id || '';

  const [running, setRunning] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [report, setReport] = useState<ProjectTestReport | null>(null);
  const [statusFilter, setStatusFilter] = useState<TestFilter>('all');
  const [runtimeErrors, setRuntimeErrors] = useState<string[]>([]);
  const [probeHtml, setProbeHtml] = useState<string | null>(null);
  const [fixNotice, setFixNotice] = useState<string | null>(null);
  const [lastSnapshotId, setLastSnapshotId] = useState<string | null>(null);
  const probeTimerRef = useRef<number | null>(null);

  const selectedProject = activeProjects.find((p) => p.id === projectId) ?? null;

  const runProbeForFiles = async (files: Awaited<ReturnType<typeof listProjectFiles>>, entryFile: string) => {
    const built = buildPreviewDocument(files, entryFile);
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

    return captured;
  };

  const handleRunSuite = async () => {
    if (!projectId || !selectedProject) return;
    setRunning(true);
    setRuntimeErrors([]);
    setReport(null);
    setFixNotice(null);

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
      const entryFile = selectedProject.entryFile || 'index.html';
      const staticReport = runStaticProjectTests(files, entryFile);
      setReport(staticReport);
      setStatusFilter('all');

      const captured = await runProbeForFiles(files, entryFile);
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

  const handleAutoFixAndRetest = async () => {
    if (!projectId || !selectedProject) return;
    setFixing(true);
    setFixNotice(null);
    try {
      const files = await listProjectFiles(user?.uid ?? null, projectId);
      const entryFile = selectedProject.entryFile || 'index.html';
      let snapId: string | null = null;
      if (files.length > 0) {
        const saved = saveProjectSnapshot(projectId, 'Before test auto-fix', files);
        snapId = saved[0]?.id ?? null;
      }
      const fixed = applyDoctorAutoFixes(files, selectedProject.name, entryFile);
      if (fixed.fixedCount === 0) {
        setFixNotice('No deterministic auto-fixes available for the remaining items. Use "Fix with AI" for deeper code fixes.');
        return;
      }
      await saveProjectFiles(user?.uid ?? null, projectId, fixed.files);
      await updateProjectMeta(user?.uid ?? null, projectId, { fileCount: fixed.files.length });
      patchProjectLocal(projectId, { fileCount: fixed.files.length });
      const reReport = runStaticProjectTests(fixed.files, entryFile);
      setReport(reReport);
      const captured = await runProbeForFiles(fixed.files, entryFile);
      setRuntimeErrors(captured);
      setLastSnapshotId(snapId);
      setFixNotice(
        `${fixed.fixedCount} fix(es) applied & re-tested · ${reReport.passed} passed, ${reReport.warnings} warnings, ${reReport.failed} failed, ${captured.length} runtime errors.`
      );
    } finally {
      if (probeTimerRef.current) window.clearTimeout(probeTimerRef.current);
      setFixing(false);
    }
  };

  const handleUndoFix = async () => {
    if (!projectId || !selectedProject || !lastSnapshotId) return;
    const snap = listProjectSnapshots(projectId).find((s) => s.id === lastSnapshotId);
    if (!snap) return;
    const restored = restoreFilesFromSnapshot(snap);
    await saveProjectFiles(user?.uid ?? null, projectId, restored);
    await updateProjectMeta(user?.uid ?? null, projectId, { fileCount: restored.length });
    patchProjectLocal(projectId, { fileCount: restored.length });
    setReport(runStaticProjectTests(restored, selectedProject.entryFile || 'index.html'));
    setLastSnapshotId(null);
    setFixNotice('Restored project files from the pre-fix checkpoint.');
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

  const filteredChecks = useMemo(() => {
    if (!report) return [];
    if (statusFilter === 'all') return report.checks;
    return report.checks.filter((c) => c.status === statusFilter);
  }, [report, statusFilter]);

  const totalChecks = report ? report.checks.length : 0;
  const passRate = report && totalChecks > 0 ? Math.round((report.passed / totalChecks) * 100) : 0;
  const hasIssues = Boolean(report && (report.failed > 0 || report.warnings > 0 || runtimeErrors.length > 0));

  return (
    <AppShell
      title="Preview & Testing"
      subtitle="Run static validation and live 390px sandboxed runtime error probes across build integrity, mobile responsiveness, links, forms, accessibility, and performance."
      actions={
        <button
          type="button"
          onClick={() => navigate('/doctor')}
          className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
        >
          <Stethoscope className="w-3.5 h-3.5" />
          App Doctor
        </button>
      }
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

      <div className="space-y-5">
        <PageMediaBanner
          compact
          eyebrow="QA & Verification"
          title="Automated checks & 390px probes"
          description="Verify build integrity, mobile responsiveness, links, forms, accessibility, and sandboxed runtime behavior with snapshot-safe auto-fixes."
          imageSrc={testingPhoto}
          imageAlt="Anodized aluminum precision gauge and glass prism representing automated testing"
          logos={['playwright', 'typescript', 'react', 'vite', 'sentry']}
        />
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex-1 sm:max-w-xs min-w-0">
            <RichSelect
              ariaLabel="Select project to test"
              value={projectId}
              onChange={(val) => {
                setSelectedProjectId(val);
                setReport(null);
                setFixNotice(null);
                setLastSnapshotId(null);
              }}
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

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {hasIssues && (
              <>
                <button
                  type="button"
                  disabled={fixing || running}
                  onClick={() => void handleAutoFixAndRetest()}
                  className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 whitespace-nowrap"
                >
                  {fixing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
                  {fixing ? 'Auto-fixing…' : 'Auto-fix & Re-test'}
                </button>
                <button
                  type="button"
                  onClick={handleFixWithAi}
                  className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap"
                >
                  Fix with AI
                </button>
              </>
            )}
            <button
              type="button"
              disabled={!projectId || running || fixing}
              onClick={() => void handleRunSuite()}
              className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
            >
              {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {running ? 'Running checks...' : 'Run Tests'}
            </button>
          </div>
        </div>

        {fixNotice && (
          <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#111113] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>{fixNotice}</span>
            {lastSnapshotId && (
              <button
                type="button"
                onClick={() => void handleUndoFix()}
                className="h-7 px-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"
              >
                <Undo2 className="w-3 h-3" />
                Undo
              </button>
            )}
          </div>
        )}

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
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium">Pass rate</span>
                <span className="font-mono tabular-nums text-zinc-500">
                  {passRate}% ({report.passed}/{totalChecks} passed)
                </span>
              </div>
              <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-[#09090b] dark:bg-[#fafafa] transition-all duration-300"
                  style={{ width: `${passRate}%` }}
                />
              </div>
            </div>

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

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {([
                { id: 'all', label: 'All', count: report.checks.length },
                { id: 'fail', label: 'Failed', count: report.failed },
                { id: 'warn', label: 'Warnings', count: report.warnings },
                { id: 'pass', label: 'Passed', count: report.passed },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 transition-colors ${
                    statusFilter === f.id
                      ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                  }`}
                >
                  {f.label}
                  <span className="font-mono text-[10px] opacity-75">{f.count}</span>
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] divide-y divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
              {filteredChecks.length === 0 ? (
                <p className="p-8 text-center text-xs text-zinc-500">
                  No checks match the selected filter.
                </p>
              ) : (
                filteredChecks.map((check) => {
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
                })
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

