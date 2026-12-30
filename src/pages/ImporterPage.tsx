import { useRef, useState, type FormEvent } from 'react';
import {
  FileCode2,
  FolderUp,
  Globe,
  Loader2,
  Upload,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';
import { saveProjectFiles, updateProjectMeta } from '../services/storage';
import type { ProjectFile } from '../types';
import {
  buildProjectFilesFromRawHtml,
  importFilesFromZipBytes,
  shouldImportPath,
} from '../utils/projectImporter';
import { detectLanguage, encodeFileId } from '../utils/fileParser';
import { PageMediaBanner } from '../components/PageMediaBanner';
import importPhoto from '../assets/images/import_bridge_monolith_1798626021525.jpg';

type ImportTab = 'zip' | 'url' | 'html';

export function ImporterPage() {
  const { user, createNewProject, patchProjectLocal, navigate } = useApp();
  const [tab, setTab] = useState<ImportTab>('zip');
  const [projectName, setProjectName] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [rawHtml, setRawHtml] = useState('');

  const [previewFiles, setPreviewFiles] = useState<ProjectFile[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleZipSelect = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const res = await importFilesFromZipBytes(buf);
      setPreviewFiles(res.files);
      setSkipped(res.skipped);
      if (!projectName.trim()) {
        setProjectName(file.name.replace(/\.zip$/i, '').replace(/[-_]+/g, ' ').slice(0, 60));
      }
      if (res.files.length === 0) {
        setError('No supported text source files were found in this ZIP archive.');
      } else {
        setNotice(`Ready to import ${res.files.length} source file(s) from ${file.name}.`);
      }
    } catch (err) {
      setPreviewFiles([]);
      setError(err instanceof Error ? err.message : 'Could not read ZIP file.');
    } finally {
      setBusy(false);
    }
  };

  const handleMultiFileSelect = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const loaded: ProjectFile[] = [];
    const skipList: string[] = [];
    for (const file of Array.from(list).slice(0, 80)) {
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const safe = shouldImportPath(rel);
      if (!safe) {
        skipList.push(rel);
        continue;
      }
      const content = await file.text();
      loaded.push({
        id: encodeFileId(safe),
        path: safe,
        language: detectLanguage(safe),
        content,
        updatedAt: Date.now(),
      });
    }
    setPreviewFiles(loaded.sort((a, b) => a.path.localeCompare(b.path)));
    setSkipped(skipList);
    setNotice(loaded.length > 0 ? `Loaded ${loaded.length} file(s) for import.` : null);
    if (loaded.length === 0) setError('No supported text files selected.');
    setBusy(false);
  };

  const handleUrlImport = async (e: FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{
        url: string;
        title: string;
        description: string;
        html: string;
        truncated: boolean;
        scriptsStripped: boolean;
      }>('/api/import/url', {
        method: 'POST',
        body: { url: urlInput.trim() },
      });
      const files = buildProjectFilesFromRawHtml(res.html, 'index.html');
      setPreviewFiles(files);
      setSkipped([]);
      if (!projectName.trim()) setProjectName(res.title.slice(0, 60));
      setNotice(
        `Fetched ${res.url}${res.scriptsStripped ? ' (external/inline scripts stripped for safe editing)' : ''}${res.truncated ? ' (truncated at 1MB)' : ''}.`
      );
    } catch (err) {
      setPreviewFiles([]);
      setError(err instanceof Error ? err.message : 'Could not fetch website URL.');
    } finally {
      setBusy(false);
    }
  };

  const handleRawHtmlPreview = (e: FormEvent) => {
    e.preventDefault();
    if (!rawHtml.trim()) {
      setError('Paste HTML markup before previewing.');
      return;
    }
    setError(null);
    const files = buildProjectFilesFromRawHtml(rawHtml, 'index.html');
    setPreviewFiles(files);
    setSkipped([]);
    setNotice('HTML parsed and ready to create a new project.');
  };

  const handleCreateImportedProject = async () => {
    if (previewFiles.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const finalName = projectName.trim() || 'Imported Project';
      const { project } = await createNewProject({
        name: finalName,
        description: `Imported ${previewFiles.length} source files.`,
        mode: 'build',
      });
      await saveProjectFiles(user?.uid ?? null, project.id, previewFiles);
      await updateProjectMeta(user?.uid ?? null, project.id, {
        fileCount: previewFiles.length,
        status: previewFiles.some((f) => f.path.endsWith('.html')) ? 'ready' : 'draft',
      });
      patchProjectLocal(project.id, {
        fileCount: previewFiles.length,
        status: previewFiles.some((f) => f.path.endsWith('.html')) ? 'ready' : 'draft',
      });
      navigate('/workspace', { projectId: project.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save imported project.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell
      title="Website & ZIP Importer"
      subtitle="Import existing ZIP archives, local project folders, public website HTML (SSRF-protected), or raw markup straight into the AI Design Canvas."
    >
      <div className="space-y-6">
        <PageMediaBanner
          compact
          eyebrow="Codebase Ingestion"
          title="Bring any project into AigoBuild"
          description="Drop in ZIP archives, local project folders, SSRF-protected website URLs, or pasted HTML to continue editing inside the live studio."
          imageSrc={importPhoto}
          imageAlt="Minimal monochrome web application workspace"
          logos={['github', 'gitlab', 'figma', 'react', 'nodejs']}
        />
        <div className="flex items-center gap-1 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto">
          {([
            { id: 'zip', label: 'ZIP / Files', icon: Upload },
            { id: 'url', label: 'Website URL', icon: Globe },
            { id: 'html', label: 'Paste HTML', icon: FileCode2 },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                }}
                className={`h-10 px-3.5 text-xs font-medium inline-flex items-center gap-2 border-b-2 whitespace-nowrap transition-colors ${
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
          <div className="p-3.5 rounded-xl border border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-900 text-xs">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs">
            {notice}
          </div>
        )}

        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 sm:p-6 space-y-4">
          {tab === 'zip' && (
            <div className="space-y-4">
              <div className="border border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl p-8 text-center space-y-3">
                <FolderUp className="w-6 h-6 mx-auto text-zinc-400" />
                <div>
                  <p className="text-sm font-medium">Upload a .zip archive or source files</p>
                  <p className="text-xs text-zinc-500 mt-1">
                    Supports HTML, CSS, JS, TS, JSON, Markdown, SVG, and SQL. Automatically skips node_modules and .git.
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip,.html,.htm,.css,.js,.ts,.tsx,.json,.md,.svg"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = e.target.files;
                    if (!files || files.length === 0) return;
                    if (files.length === 1 && files[0].name.toLowerCase().endsWith('.zip')) {
                      void handleZipSelect(files[0]);
                    } else {
                      void handleMultiFileSelect(files);
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  Choose ZIP or files
                </button>
              </div>
            </div>
          )}

          {tab === 'url' && (
            <form onSubmit={(e) => void handleUrlImport(e)} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="import-url" className="text-xs font-medium block">
                  Public website URL
                </label>
                <p className="text-[11px] text-zinc-500">
                  Fetches HTML safely on the server (blocks private IPs & redirects) and strips executable scripts before opening in AigoBuild.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="import-url"
                  type="url"
                  required
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com"
                  className="flex-1 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={busy || !urlInput.trim()}
                  className="h-10 px-5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                  Fetch HTML
                </button>
              </div>
            </form>
          )}

          {tab === 'html' && (
            <form onSubmit={handleRawHtmlPreview} className="space-y-3">
              <label htmlFor="import-html" className="text-xs font-medium block">
                Paste HTML markup
              </label>
              <textarea
                id="import-html"
                rows={8}
                value={rawHtml}
                onChange={(e) => setRawHtml(e.target.value)}
                placeholder="<!doctype html><html><body>...</body></html>"
                className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono resize-y"
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold"
              >
                Stage HTML for import
              </button>
            </form>
          )}
        </div>

        {previewFiles.length > 0 && (
          <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1 flex-1 max-w-sm">
                <label htmlFor="import-project-name" className="text-[11px] font-medium text-zinc-500">
                  New project name
                </label>
                <input
                  id="import-project-name"
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Imported Website"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateImportedProject()}
                className="h-10 px-5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-40"
              >
                {busy ? 'Creating…' : `Import ${previewFiles.length} file(s) & open`}
              </button>
            </div>
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-200 dark:divide-zinc-800 max-h-60 overflow-y-auto">
              {previewFiles.map((f) => (
                <div key={f.id} className="px-3.5 py-2 flex items-center justify-between text-xs">
                  <span className="font-mono truncate">{f.path}</span>
                  <span className="text-[11px] text-zinc-500 tabular-nums shrink-0">{f.content.length} chars</span>
                </div>
              ))}
            </div>
            {skipped.length > 0 && (
              <p className="text-[11px] text-zinc-500">
                Skipped {skipped.length} unsupported or ignored file(s).
              </p>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
