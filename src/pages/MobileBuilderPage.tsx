import { useCallback, useEffect, useState } from 'react';
import { Check, Download, Smartphone, Sparkles, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { listProjectFiles, saveProjectFiles, updateProjectMeta } from '../services/storage';
import type { ProjectFile } from '../types';
import {
  auditMobileReadiness,
  buildMobilePackageFiles,
  type MobileReadinessReport,
} from '../utils/mobilePackager';
import { buildPreviewDocument } from '../utils/previewBuilder';
import { saveProjectSnapshot } from '../utils/snapshots';
import { downloadProjectZip } from '../utils/zipExporter';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { ProjectBrandIcon, RichSelect } from '../components/RichSelect';
import { PwaPlatformReferencePanel } from '../components/StandardsCard';
import mobilePhoto from '../assets/images/mobile_frame_monolith_1798626021493.jpg';

export function MobileBuilderPage() {
  const { user, projects, patchProjectLocal, navigate } = useApp();
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? '');
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [report, setReport] = useState<MobileReadinessReport | null>(null);
  const [device, setDevice] = useState<'android' | 'ios'>('android');
  const [shortName, setShortName] = useState('');
  const [themeColor, setThemeColor] = useState('#09090b');
  const [displayMode, setDisplayMode] = useState<'standalone' | 'minimal-ui' | 'fullscreen'>('standalone');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  const loadProject = useCallback(async () => {
    if (!activeProject) return;
    const loaded = await listProjectFiles(user?.uid ?? null, activeProject.id);
    setFiles(loaded);
    setReport(auditMobileReadiness(loaded, activeProject.entryFile));
    setShortName(activeProject.name.slice(0, 16));
  }, [activeProject, user?.uid]);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  const handleGeneratePwa = async () => {
    if (!activeProject) return;
    setBusy(true);
    setNotice(null);
    try {
      if (files.length > 0) {
        saveProjectSnapshot(activeProject.id, 'Before mobile PWA package', files);
      }
      const nextFiles = buildMobilePackageFiles(
        files,
        {
          name: activeProject.name,
          shortName: shortName || activeProject.name.slice(0, 16),
          description: activeProject.description,
          themeColor,
          backgroundColor: themeColor,
          display: displayMode,
        },
        activeProject.entryFile
      );
      await saveProjectFiles(user?.uid ?? null, activeProject.id, nextFiles);
      await updateProjectMeta(user?.uid ?? null, activeProject.id, { fileCount: nextFiles.length });
      patchProjectLocal(activeProject.id, { fileCount: nextFiles.length });
      setFiles(nextFiles);
      setReport(auditMobileReadiness(nextFiles, activeProject.entryFile));
      setNotice('Generated manifest.json, sw.js, and mobile.css and linked them into your entry HTML.');
    } finally {
      setBusy(false);
    }
  };

  const previewDoc = buildPreviewDocument(files, activeProject?.entryFile ?? 'index.html');

  return (
    <AppShell
      title="Mobile App Builder"
      subtitle="Preview your project in Android and iOS device frames, audit mobile readiness, and generate installable PWA / Capacitor-ready files."
      actions={
        activeProject && (
          <button
            type="button"
            disabled={files.length === 0}
            onClick={() => downloadProjectZip(`${activeProject.name}-mobile`, files.map((f) => ({ path: f.path, content: f.content })))}
            className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Export ZIP
          </button>
        )
      }
    >
      <div className="mb-6">
        <PageMediaBanner
          compact
          eyebrow="Mobile Packaging"
          title="Ship installable mobile apps"
          description="Audit viewport ergonomics, preview in Android and iOS device frames, and generate PWA manifest, service worker, and Capacitor-ready assets."
          imageSrc={mobilePhoto}
          imageAlt="Minimal monochrome mobile studio workstation"
          logos={['apple', 'android', 'react', 'typescript', 'tailwind', 'vite']}
        />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] gap-6">
        <div className="space-y-5">
          <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-zinc-500 block">Project</span>
                <RichSelect
                  ariaLabel="Project"
                  size="md"
                  value={selectedProjectId}
                  onChange={setSelectedProjectId}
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
              <label className="space-y-1 block">
                <span className="text-[11px] font-medium text-zinc-500">Home screen short name</span>
                <input
                  type="text"
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                />
              </label>
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-zinc-500 block">Display mode</span>
                <RichSelect
                  ariaLabel="Display mode"
                  size="md"
                  value={displayMode}
                  onChange={(val) => setDisplayMode(val)}
                  options={[
                    { value: 'standalone', label: 'Standalone', description: 'Native app-like frame' },
                    { value: 'minimal-ui', label: 'Minimal UI', description: 'Compact browser chrome' },
                    { value: 'fullscreen', label: 'Fullscreen', description: 'Edge-to-edge canvas' },
                  ]}
                />
              </div>
              <label className="space-y-1 block">
                <span className="text-[11px] font-medium text-zinc-500">Theme color</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={themeColor}
                    onChange={(e) => setThemeColor(e.target.value)}
                    className="h-10 w-11 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent p-0.5"
                  />
                  <input
                    type="text"
                    value={themeColor}
                    onChange={(e) => setThemeColor(e.target.value)}
                    className="flex-1 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                  />
                </div>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!activeProject || busy || files.length === 0}
                onClick={() => void handleGeneratePwa()}
                className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <Smartphone className="w-3.5 h-3.5" />
                {busy ? 'Generating…' : 'Generate PWA & mobile layer'}
              </button>
              {activeProject && (
                <button
                  type="button"
                  onClick={() =>
                    navigate('/workspace', {
                      projectId: activeProject.id,
                      pendingPrompt: 'Optimize this application for mobile phones (390px width): comfortable touch targets, sticky compact header, safe-area padding, and zero horizontal overflow.',
                      pendingMode: 'build',
                    })
                  }
                  className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Optimize layout with AI
                </button>
              )}
            </div>
            {notice && (
              <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs">
                {notice}
              </div>
            )}
          </div>

          {report && (
            <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Mobile readiness checklist</h3>
                <span className="text-xs font-mono font-semibold tabular-nums">{report.score}%</span>
              </div>
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {report.checks.map((chk) => (
                  <li key={chk.id} className="px-5 py-3 flex items-start gap-3">
                    {chk.passed ? (
                      <Check className="w-4 h-4 shrink-0 mt-0.5 text-[#09090b] dark:text-[#fafafa]" />
                    ) : (
                      <X className="w-4 h-4 shrink-0 mt-0.5 text-zinc-400" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium">{chk.label}</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">{chk.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Device Frame Preview */}
        <div className="flex flex-col items-center gap-3">
          <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            {(['android', 'ios'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDevice(d)}
                className={`h-7 px-3 rounded text-xs font-medium ${
                  device === d
                    ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                    : 'text-zinc-500'
                }`}
              >
                {d === 'android' ? 'Android 390×844' : 'iOS 393×852'}
              </button>
            ))}
          </div>
          <div
            className={`w-[360px] max-w-full bg-zinc-950 border-[6px] border-zinc-800 shadow-xl overflow-hidden flex flex-col ${
              device === 'ios' ? 'rounded-[42px]' : 'rounded-[28px]'
            }`}
          >
            <div className="h-7 bg-zinc-950 flex items-center justify-center shrink-0">
              <span
                className={`bg-zinc-800 ${
                  device === 'ios' ? 'w-24 h-4 rounded-full' : 'w-2.5 h-2.5 rounded-full'
                }`}
              />
            </div>
            <iframe
              title="Mobile device preview"
              sandbox="allow-scripts allow-forms"
              srcDoc={previewDoc.html}
              className="w-full h-[640px] bg-white"
            />
          </div>
        </div>
      </div>
      <div className="mt-6">
        <PwaPlatformReferencePanel />
      </div>
    </AppShell>
  );
}
