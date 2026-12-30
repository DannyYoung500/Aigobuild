import { useEffect, useMemo, useState } from 'react';
import { Braces, Check, Copy, Plus, Save, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { listProjectFiles, saveProjectFiles, updateProjectMeta } from '../services/storage';
import type { ProjectFile } from '../types';
import {
  generateExpressRouterCode,
  generateFetchClientCode,
  generateOpenApiSpec,
  validateEndpointSpec,
  type ApiEndpointSpec,
  type HttpMethod,
} from '../utils/apiBuilder';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { OpenApiReferencePanel } from '../components/StandardsCard';
import { ProjectBrandIcon, RichSelect } from '../components/RichSelect';
import apiPhoto from '../assets/images/docs_database_schema_1798542810952.jpg';

type OutputTab = 'openapi' | 'express' | 'client';

const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

const DEFAULT_ENDPOINTS: ApiEndpointSpec[] = [
  {
    id: 'ep_health',
    method: 'GET',
    path: '/api/health',
    summary: 'Service health check',
    authRequired: false,
    responseSample: '{\n  "ok": true\n}',
  },
  {
    id: 'ep_items',
    method: 'POST',
    path: '/api/items',
    summary: 'Create a workspace record',
    authRequired: true,
    requestSample: '{\n  "title": "Sample item"\n}',
    responseSample: '{\n  "id": "item_123",\n  "created": true\n}',
  },
];

export function ApiBuilderPage() {
  const { user, projects, patchProjectLocal } = useApp();
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? '');
  const [apiTitle, setApiTitle] = useState('AigoBuild API');
  const [endpoints, setEndpoints] = useState<ApiEndpointSpec[]>(DEFAULT_ENDPOINTS);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [method, setMethod] = useState<HttpMethod>('GET');
  const [path, setPath] = useState('/api/users');
  const [summary, setSummary] = useState('');
  const [authRequired, setAuthRequired] = useState(true);
  const [requestSample, setRequestSample] = useState('{\n  "name": "Ada"\n}');
  const [responseSample, setResponseSample] = useState('{\n  "ok": true\n}');
  const [outputTab, setOutputTab] = useState<OutputTab>('openapi');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  useEffect(() => {
    if (activeProject) {
      setApiTitle(`${activeProject.name} API`);
    }
  }, [activeProject]);

  const generated = useMemo(() => {
    if (outputTab === 'openapi') {
      return {
        filename: 'openapi.json',
        language: 'json',
        code: generateOpenApiSpec(apiTitle, endpoints),
      };
    }
    if (outputTab === 'express') {
      return {
        filename: 'server/generated-api.ts',
        language: 'typescript',
        code: generateExpressRouterCode(endpoints),
      };
    }
    return {
      filename: 'api-client.ts',
      language: 'typescript',
      code: generateFetchClientCode(endpoints),
    };
  }, [apiTitle, endpoints, outputTab]);

  const resetForm = () => {
    setEditingId(null);
    setMethod('GET');
    setPath('/api/');
    setSummary('');
    setAuthRequired(true);
    setRequestSample('{\n  "name": "Ada"\n}');
    setResponseSample('{\n  "ok": true\n}');
  };

  const handleSaveEndpoint = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const err = validateEndpointSpec({ method, path, summary });
    if (err) {
      setError(err);
      return;
    }
    const spec: ApiEndpointSpec = {
      id: editingId ?? `ep_${Date.now().toString(36)}`,
      method,
      path: path.trim(),
      summary: summary.trim(),
      authRequired,
      requestSample: method === 'GET' || method === 'DELETE' ? undefined : requestSample,
      responseSample,
    };
    setEndpoints((prev) =>
      editingId ? prev.map((item) => (item.id === editingId ? spec : item)) : [...prev, spec]
    );
    resetForm();
  };

  const handleEdit = (ep: ApiEndpointSpec) => {
    setEditingId(ep.id);
    setMethod(ep.method);
    setPath(ep.path);
    setSummary(ep.summary);
    setAuthRequired(ep.authRequired);
    setRequestSample(ep.requestSample ?? '{\n  "name": "Ada"\n}');
    setResponseSample(ep.responseSample);
    setError(null);
  };

  const handleDelete = (id: string) => {
    setEndpoints((prev) => prev.filter((item) => item.id !== id));
    if (editingId === id) resetForm();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generated.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError('Clipboard access denied.');
    }
  };

  const handleSaveToProject = async () => {
    if (!activeProject) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const files = await listProjectFiles(user?.uid ?? null, activeProject.id);
      const now = Date.now();
      const targetPath = generated.filename;
      const existing = files.find((f) => f.path === targetPath);
      const nextFile: ProjectFile = existing
        ? { ...existing, content: generated.code, language: generated.language, updatedAt: now }
        : {
            id: `file_${now.toString(36)}`,
            path: targetPath,
            language: generated.language,
            content: generated.code,
            updatedAt: now,
          };
      const nextFiles = existing
        ? files.map((f) => (f.path === targetPath ? nextFile : f))
        : [...files, nextFile];
      await saveProjectFiles(user?.uid ?? null, activeProject.id, nextFiles);
      await updateProjectMeta(user?.uid ?? null, activeProject.id, {
        fileCount: nextFiles.length,
      });
      patchProjectLocal(activeProject.id, { fileCount: nextFiles.length });
      setNotice(`Saved ${targetPath} into "${activeProject.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save generated file.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="API Builder"
      subtitle="Design REST endpoint specifications and generate OpenAPI 3.1 JSON, Express TypeScript routers, and typed fetch clients. Save generated files directly into any saved project."
      actions={
        <button
          type="button"
          onClick={() => void handleSaveToProject()}
          disabled={!activeProject || saving || endpoints.length === 0}
          className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving…' : `Save ${generated.filename}`}
        </button>
      }
    >
      <div className="space-y-6">
        <PageMediaBanner
          compact
          eyebrow="Backend Contracts"
          title="Schema-first REST API designer"
          description="Define endpoints once and generate OpenAPI 3.1 specifications, Express TypeScript routers, and typed fetch clients saved right into your project."
          imageSrc={apiPhoto}
          imageAlt="Stacked smoked glass layers with machined silver spacers representing structured API schemas"
          logos={['openapi', 'nodejs', 'typescript', 'supabase', 'postgresql', 'cloudflare']}
        />
        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="api-project" className="text-[11px] font-medium text-zinc-500">
              Target project
            </label>
            <RichSelect
              id="api-project"
              ariaLabel="Target project"
              size="md"
              value={selectedProjectId}
              onChange={(val) => {
                setSelectedProjectId(val);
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
          <div className="space-y-1.5">
            <label htmlFor="api-title" className="text-[11px] font-medium text-zinc-500">
              OpenAPI title
            </label>
            <input
              id="api-title"
              type="text"
              value={apiTitle}
              onChange={(e) => setApiTitle(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
            />
          </div>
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Endpoint designer */}
          <div className="space-y-4">
            <form
              onSubmit={handleSaveEndpoint}
              className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">
                  {editingId ? 'Edit endpoint' : 'Add endpoint'}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-3">
                <div className="space-y-1">
                  <label htmlFor="ep-method" className="text-[11px] text-zinc-500">
                    Method
                  </label>
                  <RichSelect
                    id="ep-method"
                    ariaLabel="HTTP method"
                    value={method}
                    onChange={(val) => setMethod(val as HttpMethod)}
                    size="sm"
                    triggerClassName="w-full font-mono"
                    options={METHODS.map((m) => ({
                      value: m,
                      label: m,
                      badge: m === 'GET' ? 'Read' : m === 'DELETE' ? 'Remove' : 'Write',
                    }))}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ep-path" className="text-[11px] text-zinc-500">
                    Path
                  </label>
                  <input
                    id="ep-path"
                    type="text"
                    value={path}
                    onChange={(e) => setPath(e.target.value)}
                    placeholder="/api/resource"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="ep-summary" className="text-[11px] text-zinc-500">
                  Summary
                </label>
                <input
                  id="ep-summary"
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="e.g. Fetch active orders"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={authRequired}
                  onChange={(e) => setAuthRequired(e.target.checked)}
                  className="rounded border-zinc-400"
                />
                Require Bearer authentication
              </label>

              {method !== 'GET' && method !== 'DELETE' && (
                <div className="space-y-1">
                  <label htmlFor="ep-req" className="text-[11px] text-zinc-500">
                    Request body JSON sample
                  </label>
                  <textarea
                    id="ep-req"
                    rows={3}
                    value={requestSample}
                    onChange={(e) => setRequestSample(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs font-mono"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="ep-res" className="text-[11px] text-zinc-500">
                  Response JSON sample
                </label>
                <textarea
                  id="ep-res"
                  rows={3}
                  value={responseSample}
                  onChange={(e) => setResponseSample(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs font-mono"
                />
              </div>

              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingId ? 'Update endpoint' : 'Add endpoint'}
              </button>
            </form>

            <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl divide-y divide-zinc-200 dark:divide-zinc-800">
              {endpoints.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500 space-y-1.5">
                  <Braces className="w-5 h-5 mx-auto text-zinc-400" />
                  <p>No endpoints defined yet.</p>
                </div>
              ) : (
                endpoints.map((ep) => (
                  <div
                    key={ep.id}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleEdit(ep)}
                      className="min-w-0 text-left flex-1 space-y-0.5"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 font-semibold">
                          {ep.method}
                        </span>
                        <span className="text-xs font-mono truncate">{ep.path}</span>
                        {ep.authRequired && (
                          <span className="text-[10px] font-mono text-zinc-500">Auth</span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 truncate">{ep.summary}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ep.id)}
                      aria-label={`Remove ${ep.method} ${ep.path}`}
                      className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Generated code preview */}
          <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-zinc-100 dark:bg-[#0d0d10] p-1 rounded-lg">
                {(
                  [
                    { id: 'openapi', label: 'OpenAPI 3.1' },
                    { id: 'express', label: 'Express Router' },
                    { id: 'client', label: 'Fetch Client' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOutputTab(tab.id)}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors ${
                      outputTab === tab.id
                        ? 'bg-white dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa] shadow-sm'
                        : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="h-7 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium inline-flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="px-4 py-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#0d0d10] text-[11px] font-mono text-zinc-500">
              {generated.filename}
            </div>
            <pre className="p-4 text-[11px] leading-relaxed font-mono overflow-x-auto max-h-[540px] bg-zinc-50/50 dark:bg-[#09090b] text-zinc-800 dark:text-zinc-200">
              {generated.code}
            </pre>
          </div>
        </div>
        <OpenApiReferencePanel />
      </div>
    </AppShell>
  );
}
