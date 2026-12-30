import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Eye, Search, Settings2, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { OwnerTemplatesView } from '../components/owner/OwnerTemplatesView';
import { PageMediaBanner, StudioCardCover } from '../components/PageMediaBanner';
import { ProviderLogo } from '../components/ProviderLogo';
import { SiteFooter } from '../components/SiteFooter';
import { TemplatePreviewModal } from '../components/TemplatePreviewModal';
import { TemplateVisual } from '../components/TemplateVisual';
import { useApp } from '../context/AppContext';
import { listPublishedTemplates } from '../services/templatesService';
import type { TemplateCategory, TemplateItem } from '../types';
import {
  APP_BLUEPRINTS,
  BLUEPRINT_CATEGORIES,
  type BlueprintCategory,
} from '../utils/appBlueprints';
import { filterTemplates, TEMPLATE_CATEGORIES } from '../utils/templates';
import heroStudioImg from '../assets/images/hero_studio_monochrome_1798229343318.jpg';

export function TemplatesPage() {
  const { navigate, isPlatformOwner, createFromTemplate } = useApp();
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<TemplateCategory>('All');
  const [blueprintCategory, setBlueprintCategory] = useState<BlueprintCategory>('All');
  const [previewTemplate, setPreviewTemplate] = useState<TemplateItem | null>(null);
  const [forkingId, setForkingId] = useState<string | null>(null);
  const [managerOpen, setManagerOpen] = useState(false);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listPublishedTemplates();
      setTemplates(res.templates);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load published templates.');
      setTemplates([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const filtered = useMemo(
    () => filterTemplates(templates, query, category),
    [templates, query, category]
  );

  const visibleBlueprints = useMemo(
    () =>
      blueprintCategory === 'All'
        ? APP_BLUEPRINTS
        : APP_BLUEPRINTS.filter((bp) => bp.category === blueprintCategory),
    [blueprintCategory]
  );

  const handleUse = async (tpl: TemplateItem) => {
    setForkingId(tpl.id);
    try {
      const project = await createFromTemplate(tpl);
      setPreviewTemplate(null);
      navigate('/workspace', { projectId: project.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create copy from template.');
    } finally {
      setForkingId(null);
    }
  };

  return (
    <AppShell
      title="Gallery"
      actions={
        isPlatformOwner ? (
          <button
            type="button"
            onClick={() => setManagerOpen(true)}
            className="h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Manage
          </button>
        ) : undefined
      }
      footer={<SiteFooter compact />}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 lg:py-10 space-y-8">
        <PageMediaBanner
          imageSrc={heroStudioImg}
          imageAlt="AigoBuild monochrome template studio showcase"
          eyebrow="App Blueprints & Foundations"
          title="Template Gallery"
          description="Launch structured app blueprints directly in AI Workspace or clone owner-published foundations into your private studio."
          logos={['auto', 'groq', 'gemini', 'openai', 'react', 'typescript', 'supabase', 'stripe', 'paystack']}
        />

        {templates.length > 0 && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <div
              role="tablist"
              aria-label="Template categories"
              className="flex flex-wrap items-center gap-1.5"
            >
              {TEMPLATE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={category === cat}
                  onClick={() => setCategory(cat)}
                  className={`h-8 px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    category === cat
                      ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                      : 'border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative w-full md:w-72 shrink-0">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search templates..."
                aria-label="Search templates"
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs"
              />
            </div>
          </div>
        )}

        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-64 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/50 animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="border border-zinc-300 dark:border-zinc-800 rounded-2xl p-10 text-center space-y-3">
            <p className="text-sm font-medium">Unable to load Gallery</p>
            <p className="text-xs text-zinc-500">{error}</p>
            <button
              type="button"
              onClick={() => void loadTemplates()}
              className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium"
            >
              Retry
            </button>
          </div>
        ) : templates.length === 0 ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold tracking-tight">
                  Start with an app blueprint
                </h2>
                <p className="text-xs text-zinc-500">
                  Real prompt launchpads that open directly inside AI Workspace.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('/workspace')}
                  className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  Open Workspace
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                {isPlatformOwner && (
                  <button
                    type="button"
                    onClick={() => setManagerOpen(true)}
                    className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    Publish template
                  </button>
                )}
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Blueprint categories"
              className="flex flex-wrap items-center gap-1.5"
            >
              {BLUEPRINT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={blueprintCategory === cat}
                  onClick={() => setBlueprintCategory(cat)}
                  className={`h-8 px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    blueprintCategory === cat
                      ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                      : 'border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleBlueprints.map((bp) => (
                <article
                  key={bp.id}
                  className="group aigo-surface-hover rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden flex flex-col hover:border-zinc-400 dark:hover:border-zinc-500 transition-colors"
                >
                  <StudioCardCover
                    imageSrc={bp.imageSrc}
                    imageAlt={bp.imageAlt}
                    logos={bp.logos}
                  />
                  <div className="p-5 flex flex-col flex-1 gap-2">
                    <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                      <span>{bp.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{bp.stackLabel}</span>
                    </div>
                    <h3 className="font-display text-base font-semibold tracking-tight">{bp.title}</h3>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed flex-1">
                      {bp.description}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        navigate('/workspace', {
                          pendingPrompt: bp.prompt,
                          pendingMode: 'build',
                        })
                      }
                      className="self-start mt-2 h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      Build this
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl p-12 text-center space-y-2">
            <p className="text-sm font-medium">No templates match your search.</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
              }}
              className="text-xs underline underline-offset-4 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((tpl) => (
              <article
                key={tpl.id}
                className="group aigo-surface-hover border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden flex flex-col hover:border-zinc-400 dark:hover:border-zinc-500"
              >
                <TemplateVisual template={tpl} />
                <div className="p-5 flex-1 flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <ProviderLogo providerId={tpl.stack} size={13} bare />
                    <span>{tpl.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tpl.stack}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {tpl.files.length} {tpl.files.length === 1 ? 'file' : 'files'}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold tracking-tight">{tpl.name}</h3>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed flex-1">
                    {tpl.description}
                  </p>
                  <div className="flex items-center gap-2 pt-3">
                    <button
                      type="button"
                      disabled={forkingId === tpl.id}
                      onClick={() => void handleUse(tpl)}
                      className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap disabled:opacity-60"
                    >
                      {forkingId === tpl.id ? 'Copying…' : 'Use template'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTemplate(tpl)}
                      className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {previewTemplate && (
        <TemplatePreviewModal
          template={previewTemplate}
          forking={forkingId === previewTemplate.id}
          onUse={() => void handleUse(previewTemplate)}
          onClose={() => setPreviewTemplate(null)}
        />
      )}

      {managerOpen && isPlatformOwner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage Gallery Templates"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-6"
          onClick={() => setManagerOpen(false)}
        >
          <div
            className="w-full max-w-5xl max-h-[90vh] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
              <h3 className="font-display text-sm font-semibold">Template Management</h3>
              <button
                type="button"
                onClick={() => setManagerOpen(false)}
                aria-label="Close template manager"
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
              <OwnerTemplatesView onChanged={() => void loadTemplates()} />
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
