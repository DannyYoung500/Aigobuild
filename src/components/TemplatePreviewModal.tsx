import { useMemo, useState } from 'react';
import { Monitor, Smartphone, Tablet, X } from 'lucide-react';
import type { TemplateItem } from '../types';
import { encodeFileId } from '../utils/fileParser';
import { buildPreviewDocument } from '../utils/previewBuilder';

export function TemplatePreviewModal({
  template,
  forking = false,
  onUse,
  onClose,
}: {
  template: TemplateItem;
  forking?: boolean;
  onUse: () => void;
  onClose: () => void;
}) {
  const [vp, setVp] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  const previewHtml = useMemo(() => {
    return buildPreviewDocument(
      template.files.map((f) => ({
        id: encodeFileId(f.path),
        path: f.path,
        language: f.path.endsWith('.css')
          ? 'css'
          : f.path.endsWith('.js')
            ? 'javascript'
            : 'html',
        content: f.content,
        updatedAt: Date.now(),
      }))
    ).html;
  }, [template]);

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
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[88vh] bg-white dark:bg-[#0d0d10] border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-14 px-4 sm:px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold truncate">{template.name}</h3>
            <p className="text-[11px] text-zinc-500 truncate">
              {template.category} · {template.stack} · {template.files.length}{' '}
              {template.files.length === 1 ? 'file' : 'files'}
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            {(
              [
                { id: 'desktop', icon: Monitor, label: 'Desktop preview' },
                { id: 'tablet', icon: Tablet, label: 'Tablet preview' },
                { id: 'mobile', icon: Smartphone, label: 'Mobile preview' },
              ] as const
            ).map((item) => {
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
              className="h-9 px-3.5 sm:px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              {forking ? 'Copying…' : 'Use template'}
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
            srcDoc={previewHtml}
            className={`h-full bg-white transition-all duration-200 ${widthClass}`}
          />
        </div>
      </div>
    </div>
  );
}
