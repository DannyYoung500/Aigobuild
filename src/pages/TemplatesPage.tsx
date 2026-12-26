import { useMemo, useState } from 'react';
import { Eye, Monitor, Search, Smartphone, Tablet, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { SiteFooter } from '../components/SiteFooter';
import { TemplateVisual } from '../components/TemplateVisual';
import { useApp } from '../context/AppContext';
import type { TemplateCategory, TemplateItem } from '../types';
import { encodeFileId } from '../utils/fileParser';
import { buildPreviewDocument } from '../utils/previewBuilder';
import { filterTemplates, TEMPLATE_CATEGORIES, TEMPLATES } from '../utils/templates';

export function TemplatesPage() {
  const { navigate, createFromTemplate } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<TemplateCategory>('All');
  const [previewTemplate, setPreviewTemplate] = useState<TemplateItem | null>(null);
  const [forkingId, setForkingId] = useState<string | null>(null);

  const filtered = useMemo(
    () => filterTemplates(TEMPLATES, query, category),
    [query, category]
  );

  const previewHtml = useMemo(() => {
    if (!previewTemplate) return '';
    return buildPreviewDocument(
      previewTemplate.files.map((f) => ({
        id: encodeFileId(f.path),
        path: f.path,
        language: f.path.endsWith('.css') ? 'css' : f.path.endsWith('.js') ? 'javascript' : 'html',
        content: f.content,
        updatedAt: Date.now(),
      }))
    ).html;
  }, [previewTemplate]);

  const handleUse = async (tpl: TemplateItem) => {
    setForkingId(tpl.id);
    try {
      const project = await createFromTemplate(tpl);
      navigate('/workspace', { projectId: project.id });
    } finally {
      setForkingId(null);
    }
  };

  return (
    <AppShell title="Templates" footer={<SiteFooter compact />}>
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight">Templates gallery</h2>
              <p className="text-sm text-zinc-500 mt-1">
                Every template loads real multi-file source code straight into your workspace and live preview.
              </p>
            </div>
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search templates..."
                aria-label="Search templates"
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111113] text-sm"
              />
            </div>
          </div>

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
        </div>

        {filtered.length === 0 ? (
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
                className="group border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl overflow-hidden flex flex-col"
              >
                <TemplateVisual template={tpl} />
                <div className="p-5 flex-1 flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <span>{tpl.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tpl.stack}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{tpl.files.length} files</span>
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
                      {forkingId === tpl.id ? 'Creating...' : 'Use template'}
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

      {/* Live Preview Modal */}
      {previewTemplate && (
        <TemplatePreviewModal
          template={previewTemplate}
          html={previewHtml}
          forking={forkingId === previewTemplate.id}
          onUse={() => void handleUse(previewTemplate)}
          onClose={() => setPreviewTemplate(null)}
        />
      )}
    </AppShell>
  );
}

function TemplatePreviewModal({
  template,
  html,
  forking,
  onUse,
  onClose,
}: {
  template: TemplateItem;
  html: string;
  forking: boolean;
  onUse: () => void;
  onClose: () => void;
}) {
  const [vp, setVp] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const widthClass =
    vp === 'mobile'
      ? 'w-[390px] max-w-full border-x border-zinc-200 dark:border-zinc-800 shadow-lg'
      : vp === 'tablet'
      ? 'w-[768px] max-w-full border-x border-zinc-200 dark:border-zinc-800 shadow-lg'
      : 'w-full';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${template.name}`}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
    >
      <div className="w-full max-w-6xl h-[88vh] bg-white dark:bg-[#0d0d10] border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col shadow-2xl">
        <div className="h-14 px-4 sm:px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold truncate">{template.name}</h3>
            <p className="text-[11px] text-zinc-500">
              {template.category} · {template.stack} · {template.files.length} files
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            {([
              { id: 'desktop', icon: Monitor, label: 'Desktop preview' },
              { id: 'tablet', icon: Tablet, label: 'Tablet preview' },
              { id: 'mobile', icon: Smartphone, label: 'Mobile preview' },
            ] as const).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setVp(item.id)}
                  aria-label={item.label}
                  aria-pressed={vp === item.id}
                  className={`h-7 w-8 rounded-md inline-flex items-center justify-center transition-colors ${
                    vp === item.id
                      ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                      : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={forking}
              onClick={onUse}
              className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium whitespace-nowrap disabled:opacity-50"
            >
              {forking ? 'Creating…' : 'Use template'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="h-9 w-9 rounded-lg border border-zinc-300 dark:border-zinc-700 inline-flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 flex justify-center overflow-auto bg-zinc-100 dark:bg-[#09090b]">
          <iframe
            title={`Template preview for ${template.name}`}
            sandbox="allow-scripts allow-forms"
            srcDoc={html}
            className={`h-full bg-white transition-all duration-200 ${widthClass}`}
          />
        </div>
      </div>
    </div>
  );
}
