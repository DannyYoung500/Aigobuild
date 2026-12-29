import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Rocket,
  Stethoscope,
  Undo2,
  Wrench,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { listProjectFiles, saveProjectFiles, updateProjectMeta } from '../services/storage';
import { appendAiTask, createAiTask, updateAiTask } from '../utils/aiTasks';
import {
  applyDoctorAutoFixes,
  diagnoseProject,
  type DoctorDiagnosis,
  type DoctorIssue,
} from '../utils/appDoctor';
import {
  listProjectSnapshots,
  restoreFilesFromSnapshot,
  saveProjectSnapshot,
  type ProjectSnapshot,
} from '../utils/snapshots';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { ProjectBrandIcon, RichSelect } from '../components/RichSelect';
import doctorPhoto from '../assets/images/docs_quality_testing_1798542809830.jpg';

type DoctorCategoryFilter = 'all' | DoctorIssue['category'];

const CATEGORY_OPTIONS: Array<{ id: DoctorCategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'build', label: 'Build' },
  { id: 'html', label: 'HTML' },
  { id: 'mobile', label: 'Mobile' },
  { id: 'accessibility', label: 'A11y' },
  { id: 'security', label: 'Security' },
  { id: 'links', label: 'Links' },
];

export function AppDoctorPage() {
  const { user, projects, navigate, patchProjectLocal } = useApp();
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? '');
  const [diagnosis, setDiagnosis] = useState<DoctorDiagnosis | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<DoctorCategoryFilter>('all');
  const [running, setRunning] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [fixSummary, setFixSummary] = useState<{
    beforeScore: number;
    afterScore: number;
    fixedCount: number;
    snapshotId: string | null;
    appliedFixes: string[];
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  const filteredIssues = useMemo(() => {
    if (!diagnosis) return [];
    if (categoryFilter === 'all') return diagnosis.issues;
    return diagnosis.issues.filter((i) => i.category === categoryFilter);
  }, [categoryFilter, diagnosis]);

  const categoryCounts = useMemo(() => {
    const counts: Record<DoctorCategoryFilter, number> = {
      all: diagnosis?.issues.length ?? 0,
      build: 0,
      html: 0,
      mobile: 0,
      accessibility: 0,
      security: 0,
      links: 0,
    };
    if (!diagnosis) return counts;
    for (const issue of diagnosis.issues) {
      counts[issue.category] = (counts[issue.category] ?? 0) + 1;
    }
    return counts;
  }, [diagnosis]);

  const runDiagnosis = useCallback(async () => {
    if (!selectedProjectId || !activeProject) return;
    setRunning(true);
    setError(null);
    setNotice(null);
    setFixSummary(null);
    const task = createAiTask({
      projectId: activeProject.id,
      projectName: activeProject.name,
      title: `App Doctor scan · ${activeProject.name}`,
      mode: 'plan',
      prompt: 'Diagnose HTML, responsiveness, broken links, and security issues.',
      initialStatus: 'running',
    });
    appendAiTask(task);
    try {
      const files = await listProjectFiles(user?.uid ?? null, activeProject.id);
      const result = diagnoseProject(files, activeProject.entryFile);
      setDiagnosis(result);
      setCategoryFilter('all');
      updateAiTask(
        task.id,
        { status: 'completed', progress: 100, finishedAt: Date.now() },
        {
          at: Date.now(),
          level: result.issues.length > 0 ? 'warn' : 'info',
          message: `Score ${result.score}/100 · ${result.issues.length} issue(s) found (${result.autoFixCount} auto-fixable).`,
        }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'App Doctor scan failed.';
      setError(msg);
      updateAiTask(task.id, { status: 'failed', errorMessage: msg, finishedAt: Date.now() });
    } finally {
      setRunning(false);
    }
  }, [activeProject, selectedProjectId, user?.uid]);

  const handleAutoFix = async () => {
    if (!activeProject) return;
    setFixing(true);
    setError(null);
    setNotice(null);
    try {
      const files = await listProjectFiles(user?.uid ?? null, activeProject.id);
      const beforeResult = diagnosis ?? diagnoseProject(files, activeProject.entryFile);
      let snapshotId: string | null = null;
      if (files.length > 0) {
        const savedList = saveProjectSnapshot(activeProject.id, 'Before App Doctor auto-fix', files);
        snapshotId = savedList[0]?.id ?? null;
      }
      const fixed = applyDoctorAutoFixes(files, activeProject.name, activeProject.entryFile);
      if (fixed.fixedCount === 0) {
        setNotice('No deterministic auto-fixes needed.');
      } else {
        await saveProjectFiles(user?.uid ?? null, activeProject.id, fixed.files);
        await updateProjectMeta(user?.uid ?? null, activeProject.id, {
          fileCount: fixed.files.length,
        });
        patchProjectLocal(activeProject.id, { fileCount: fixed.files.length });
        const afterResult = diagnoseProject(fixed.files, activeProject.entryFile);
        setDiagnosis(afterResult);
        setFixSummary({
          beforeScore: beforeResult.score,
          afterScore: afterResult.score,
          fixedCount: fixed.fixedCount,
          snapshotId,
          appliedFixes: fixed.appliedFixes,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply auto-fixes.');
    } finally {
      setFixing(false);
    }
  };

  const handleUndoAutoFix = async () => {
    if (!activeProject || !fixSummary?.snapshotId) return;
    setRestoring(true);
    setError(null);
    try {
      const list = listProjectSnapshots(activeProject.id);
      const snap: ProjectSnapshot | undefined = list.find((s) => s.id === fixSummary.snapshotId);
      if (!snap) {
        setError('Recovery checkpoint is no longer available in local history.');
        return;
      }
      const restored = restoreFilesFromSnapshot(snap);
      await saveProjectFiles(user?.uid ?? null, activeProject.id, restored);
      await updateProjectMeta(user?.uid ?? null, activeProject.id, { fileCount: restored.length });
      patchProjectLocal(activeProject.id, { fileCount: restored.length });
      setDiagnosis(diagnoseProject(restored, activeProject.entryFile));
      setFixSummary(null);
      setNotice('Restored files from the pre-fix checkpoint.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore checkpoint.');
    } finally {
      setRestoring(false);
    }
  };

  const scoreDelta = fixSummary ? fixSummary.afterScore - fixSummary.beforeScore : 0;

  return (
    <AppShell
      title="App Doctor"
      subtitle="Diagnose build errors, missing HTML essentials, broken references, mobile issues, and security findings — with safe checkpoint-backed Auto-Fix & Re-Scan."
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/testing')}
            className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Run Tests
          </button>
          <button
            type="button"
            onClick={() => navigate('/deployments')}
            className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <Rocket className="w-3.5 h-3.5" />
            Deploy
          </button>
          <button
            type="button"
            onClick={() => void runDiagnosis()}
            disabled={!activeProject || running}
            className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Stethoscope className="w-3.5 h-3.5" />}
            {running ? 'Scanning…' : 'Run diagnosis'}
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <PageMediaBanner
          compact
          eyebrow="Project Diagnostics"
          title="Diagnose, checkpoint, and auto-repair"
          description="Catch broken imports, missing viewport rules, accessibility defects, and static security issues with rollback-protected one-click fixes."
          imageSrc={doctorPhoto}
          imageAlt="Anodized aluminum precision gauge and glass prism representing code diagnostics"
          logos={['react', 'typescript', 'tailwind', 'sentry', 'github']}
        />
        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end gap-3 justify-between">
          <div className="space-y-1.5 flex-1 max-w-md">
            <label htmlFor="doctor-project" className="text-[11px] font-medium text-zinc-500">
              Target project
            </label>
            <RichSelect
              id="doctor-project"
              ariaLabel="Target project"
              size="md"
              value={selectedProjectId}
              onChange={(val) => {
                setSelectedProjectId(val);
                setDiagnosis(null);
                setFixSummary(null);
                setNotice(null);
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
          {diagnosis && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={diagnosis.autoFixCount === 0 || fixing}
                onClick={() => void handleAutoFix()}
                className="h-10 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
              >
                {fixing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
                {fixing ? 'Fixing & re-scanning…' : `Auto-Fix & Re-Scan (${diagnosis.autoFixCount})`}
              </button>
              {diagnosis.aiFixPrompt && activeProject && (
                <button
                  type="button"
                  onClick={() =>
                    navigate('/workspace', {
                      projectId: activeProject.id,
                      pendingPrompt: diagnosis.aiFixPrompt,
                      pendingMode: 'build',
                    })
                  }
                  className="h-10 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  Fix all with AI
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl border border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-900 text-xs">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs">
            {notice}
          </div>
        )}

        {fixSummary && (
          <div className="border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#111113] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold">Auto-Fix & Re-Scan complete</span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 tabular-nums">
                    {fixSummary.beforeScore} → {fixSummary.afterScore}
                    {scoreDelta !== 0 ? ` (${scoreDelta > 0 ? '+' : ''}${scoreDelta})` : ''}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Checkpoint saved · {fixSummary.fixedCount} fix(es) applied · Project re-diagnosed
                </p>
              </div>
              {fixSummary.snapshotId && (
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => void handleUndoAutoFix()}
                  className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-40"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  {restoring ? 'Restoring…' : 'Undo fixes'}
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
              {fixSummary.appliedFixes.map((f, idx) => (
                <span key={idx} className="px-2 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  {f}
                </span>
              ))}
            </div>
          </div>
        )}

        {!diagnosis ? (
          <div className="border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl p-12 text-center space-y-2">
            <Stethoscope className="w-6 h-6 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium">Ready to inspect your project</p>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Select a saved project and run diagnosis to detect broken links, missing viewport or accessibility tags, unsafe attributes, and security issues.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl p-4 space-y-2">
                <p className="text-[11px] font-mono text-zinc-500 uppercase">Health score</p>
                <p className="text-2xl font-semibold tabular-nums">{diagnosis.score} / 100</p>
                <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-[#09090b] dark:bg-[#fafafa] transition-all duration-300"
                    style={{ width: `${Math.max(0, Math.min(100, diagnosis.score))}%` }}
                  />
                </div>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl p-4">
                <p className="text-[11px] font-mono text-zinc-500 uppercase">Total issues</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">{diagnosis.issues.length}</p>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl p-4">
                <p className="text-[11px] font-mono text-zinc-500 uppercase">Auto-fixable</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">{diagnosis.autoFixCount}</p>
              </div>
            </div>

            {diagnosis.issues.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {CATEGORY_OPTIONS.filter((opt) => opt.id === 'all' || categoryCounts[opt.id] > 0).map((opt) => {
                  const active = categoryFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCategoryFilter(opt.id)}
                      className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                      }`}
                    >
                      {opt.label}
                      <span className="font-mono text-[10px] opacity-75">{categoryCounts[opt.id]}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {diagnosis.issues.length === 0 ? (
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-8 text-center space-y-2">
                <CheckCircle2 className="w-6 h-6 mx-auto text-[#09090b] dark:text-[#fafafa]" />
                <p className="text-sm font-semibold">No issues found</p>
                <p className="text-xs text-zinc-500">All App Doctor checks passed for {activeProject?.name}.</p>
              </div>
            ) : (
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl divide-y divide-zinc-200 dark:divide-zinc-800">
                {filteredIssues.map((issue) => (
                  <div key={issue.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-zinc-500" />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold">{issue.title}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 uppercase text-zinc-500">
                            {issue.severity}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-500 uppercase">
                            {issue.category}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 leading-relaxed">{issue.detail}</p>
                        {issue.file && <p className="text-[11px] font-mono text-zinc-400">{issue.file}</p>}
                      </div>
                    </div>
                    {issue.autoFixable && issue.fixLabel && (
                      <span className="text-[10px] font-mono px-2 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 shrink-0 self-start">
                        Auto-fix: {issue.fixLabel}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

