import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Check, Copy, Plus, Search, Trash2, X } from 'lucide-react';
import type { AiMode } from '../types';
import {
  addCustomPrompt,
  BUILTIN_PROMPT_BLUEPRINTS,
  filterPromptBlueprints,
  loadCustomPrompts,
  removeCustomPrompt,
  type PromptBlueprint,
} from '../utils/promptLibrary';
import { RichSelect } from './RichSelect';

const CATEGORIES: Array<'All' | PromptBlueprint['category']> = [
  'All',
  'Architecture',
  'Frontend',
  'Backend',
  'Quality',
  'Custom',
];

export function PromptLibraryModal({
  open,
  onClose,
  onSelectPrompt,
}: {
  open: boolean;
  onClose: () => void;
  onSelectPrompt?: (payload: { prompt: string; mode: AiMode }) => void;
}) {
  const [customPrompts, setCustomPrompts] = useState<PromptBlueprint[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | PromptBlueprint['category']>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [promptText, setPromptText] = useState('');
  const [mode, setMode] = useState<AiMode>('build');

  useEffect(() => {
    if (!open) return;
    setCustomPrompts(loadCustomPrompts());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const combined = useMemo(
    () => [...customPrompts, ...BUILTIN_PROMPT_BLUEPRINTS],
    [customPrompts]
  );

  const filtered = useMemo(
    () => filterPromptBlueprints(combined, query, category),
    [combined, query, category]
  );

  if (!open) return null;

  const handleCopy = (item: PromptBlueprint) => {
    void navigator.clipboard.writeText(item.prompt);
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1600);
  };

  const handleSaveCustom = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !promptText.trim()) return;
    const next = addCustomPrompt({ title, prompt: promptText, mode });
    setCustomPrompts(next);
    setTitle('');
    setPromptText('');
    setAdding(false);
    setCategory('Custom');
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Prompt Library"
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 aigo-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[86vh] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] shadow-2xl flex flex-col overflow-hidden aigo-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-14 px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-4 h-4 text-zinc-500 shrink-0" />
            <h2 className="font-display text-sm font-semibold truncate">Prompt Library</h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAdding((v) => !v)}
              className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Save prompt
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close prompt library"
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
          {adding && (
            <form
              onSubmit={handleSaveCustom}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] p-4 space-y-3"
            >
              <div className="grid sm:grid-cols-[1fr_140px] gap-2.5">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Blueprint title (e.g. Billing Portal)"
                  aria-label="Prompt title"
                  className="h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#09090b] text-xs"
                />
                <RichSelect
                  ariaLabel="Default AI mode"
                  value={mode}
                  onChange={(val) => setMode(val as AiMode)}
                  size="sm"
                  align="right"
                  triggerClassName="w-full bg-white dark:bg-[#09090b]"
                  options={[
                    { value: 'build', label: 'Build mode', description: 'Generate runnable files' },
                    { value: 'plan', label: 'Plan mode', description: 'Clarify scope first' },
                  ]}
                />
              </div>
              <textarea
                required
                rows={3}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder="Write a reusable engineering prompt..."
                aria-label="Prompt content"
                className="w-full p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#09090b] text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium"
                >
                  Save blueprint
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search blueprints..."
                aria-label="Search prompt blueprints"
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111113] text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`h-7 px-3 rounded-md text-[11px] font-medium transition-colors ${
                    category === cat
                      ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                      : 'border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 py-10 text-center text-xs text-zinc-500">
              {category === 'Custom'
                ? 'No custom prompts saved yet. Click "Save prompt" above to add one.'
                : 'No matching blueprints.'}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {filtered.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-3.5 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    <span>{item.category}</span>
                    <span>{item.mode}</span>
                  </div>
                  <h3 className="font-display text-xs font-semibold">{item.title}</h3>
                  <p className="text-[11px] text-zinc-500 leading-relaxed line-clamp-3 flex-1">
                    {item.prompt}
                  </p>
                  <div className="flex items-center gap-1.5 pt-1">
                    {onSelectPrompt && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectPrompt({ prompt: item.prompt, mode: item.mode });
                          onClose();
                        }}
                        className="h-7 px-2.5 rounded-md bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-[11px] font-medium"
                      >
                        Use
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy(item)}
                      className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] inline-flex items-center gap-1"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedId === item.id ? 'Copied' : 'Copy'}
                    </button>
                    {item.isCustom && (
                      <button
                        type="button"
                        onClick={() => setCustomPrompts(removeCustomPrompt(item.id))}
                        aria-label={`Delete ${item.title}`}
                        className="h-7 w-7 rounded-md border border-zinc-200 dark:border-zinc-700 inline-flex items-center justify-center ml-auto text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
