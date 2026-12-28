import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  FilePlus2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  createOwnerTemplate,
  deleteOwnerTemplate,
  listOwnerTemplates,
  updateOwnerTemplate,
} from '../../services/templatesService';
import type { TemplateFile, TemplateItem } from '../../types';
import { TEMPLATE_CATEGORIES, TEMPLATE_SCHEMATICS } from '../../utils/templates';
import { TemplatePreviewModal } from '../TemplatePreviewModal';
import { TemplateVisual } from '../TemplateVisual';

const PUBLISH_CATEGORIES = TEMPLATE_CATEGORIES.filter(
  (c): c is TemplateItem['category'] => c !== 'All'
);

interface DraftForm {
  id: string | null;
  name: string;
  category: TemplateItem['category'];
  stack: string;
  description: string;
  promptHint: string;
  imageUrl: string;
  schematic: TemplateItem['schematic'];
  published: boolean;
  files: TemplateFile[];
}

function emptyDraft(): DraftForm {
  return {
    id: null,
    name: '',
    category: 'SaaS',
    stack: 'HTML / CSS / JS',
    description: '',
    promptHint: '',
    imageUrl: '',
    schematic: 'grid',
    published: false,
    files: [
      {
        path: 'index.html',
        content: '<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8" />\n  <meta name="viewport" content="width=device-width,initial-scale=1" />\n  <title>New Template</title>\n</head>\n<body>\n  <main style="padding:32px;font-family:system-ui,sans-serif"><h1>New Template</h1></main>\n</body>\n</html>',
      },
    ],
  };
}

export function OwnerTemplatesView({
  onChanged,
}: {
  onChanged?: () => void;
}) {
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [source, setSource] = useState<'supabase' | 'server-store'>('server-store');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [draft, setDraft] = useState<DraftForm | null>(null);
  const [activeFileIdx, setActiveFileIdx] = useState(0);
  const [newFilePath, setNewFilePath] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TemplateItem | null>(null);
  const [previewTarget, setPreviewTarget] = useState<TemplateItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listOwnerTemplates();
      setTemplates(res.templates);
      setSource(res.source);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load templates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const startEdit = (tpl: TemplateItem) => {
    setError(null);
    setNotice(null);
    setActiveFileIdx(0);
    setDraft({
      id: tpl.id,
      name: tpl.name,
      category: tpl.category,
      stack: tpl.stack,
      description: tpl.description,
      promptHint: tpl.promptHint,
      imageUrl: tpl.imageUrl ?? '',
      schematic: tpl.schematic,
      published: Boolean(tpl.published),
      files: tpl.files.length > 0 ? tpl.files.map((f) => ({ ...f })) : emptyDraft().files,
    });
  };

  const handleAddFile = () => {
    if (!draft) return;
    const clean = newFilePath.trim().replace(/^\/+/, '');
    if (!clean) return;
    if (draft.files.some((f) => f.path === clean)) {
      setError(`File "${clean}" already exists.`);
      return;
    }
    const nextFiles = [...draft.files, { path: clean, content: '' }];
    setDraft({ ...draft, files: nextFiles });
    setActiveFileIdx(nextFiles.length - 1);
    setNewFilePath('');
    setError(null);
  };

  const handleRemoveFile = (idx: number) => {
    if (!draft || draft.files.length <= 1) return;
    const next = draft.files.filter((_, i) => i !== idx);
    setDraft({ ...draft, files: next });
    setActiveFileIdx((cur) => Math.max(0, Math.min(cur, next.length - 1)));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (!draft.name.trim()) {
      setError('Template name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        name: draft.name.trim(),
        category: draft.category,
        stack: draft.stack.trim() || 'HTML / CSS / JS',
        description: draft.description.trim(),
        promptHint: draft.promptHint.trim(),
        imageUrl: draft.imageUrl.trim() || undefined,
        schematic: draft.schematic,
        published: draft.published,
        files: draft.files.filter((f) => f.path.trim().length > 0),
      };
      if (draft.id) {
        const res = await updateOwnerTemplate(draft.id, payload);
        setTemplates((prev) =>
          prev.map((t) => (t.id === draft.id ? res.template : t))
        );
        setNotice(`Updated "${res.template.name}".`);
      } else {
        const res = await createOwnerTemplate(payload);
        setTemplates((prev) => [res.template, ...prev]);
        setNotice(`Created "${res.template.name}"${res.template.published ? ' and published to Gallery' : ' as a draft'}.`);
      }
      setDraft(null);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save template.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (tpl: TemplateItem) => {
    setBusyId(tpl.id);
    setError(null);
    setNotice(null);
    try {
      const nextPub = !tpl.published;
      const res = await updateOwnerTemplate(tpl.id, { published: nextPub });
      setTemplates((prev) => prev.map((t) => (t.id === tpl.id ? res.template : t)));
      setNotice(
        nextPub
          ? `"${tpl.name}" is now published in Gallery.`
          : `"${tpl.name}" was moved back to drafts.`
      );
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change publish status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError(null);
    setNotice(null);
    try {
      await deleteOwnerTemplate(deleteTarget.id);
      setTemplates((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      setNotice(`Removed "${deleteTarget.name}".`);
      setDeleteTarget(null);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove template.');
    } finally {
      setBusyId(null);
    }
  };

  const currentFile = draft?.files[activeFileIdx] ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight">Gallery Templates</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Only published templates appear in the public Gallery. Storage:{' '}
            <span className="font-mono text-zinc-300">
              {source === 'supabase' ? 'Supabase' : 'Server store (connect Supabase keys to sync)'}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setNotice(null);
            setActiveFileIdx(0);
            setDraft(emptyDraft());
          }}
          className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          New template
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl border border-zinc-400 dark:border-zinc-600 bg-zinc-100 dark:bg-zinc-900 text-xs">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs">
          {notice}
        </div>
      )}

      {draft && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              {draft.id ? `Edit "${draft.name || 'Template'}"` : 'Create template'}
            </h3>
            <button
              type="button"
              onClick={() => setDraft(null)}
              aria-label="Close template editor"
              className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="tpl-name" className="text-[11px] text-zinc-500">
                Template name
              </label>
              <input
                id="tpl-name"
                type="text"
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g. Operations Dashboard"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="tpl-cat" className="text-[11px] text-zinc-500">
                Category
              </label>
              <select
                id="tpl-cat"
                value={draft.category}
                onChange={(e) =>
                  setDraft({ ...draft, category: e.target.value as TemplateItem['category'] })
                }
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
              >
                {PUBLISH_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="tpl-stack" className="text-[11px] text-zinc-500">
                Stack label
              </label>
              <input
                id="tpl-stack"
                type="text"
                value={draft.stack}
                onChange={(e) => setDraft({ ...draft, stack: e.target.value })}
                placeholder="HTML / CSS / JS"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="tpl-img" className="text-[11px] text-zinc-500">
                Thumbnail image URL (optional)
              </label>
              <input
                id="tpl-img"
                type="url"
                value={draft.imageUrl}
                onChange={(e) => setDraft({ ...draft, imageUrl: e.target.value })}
                placeholder="https://…"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
              />
            </div>

            <div className="space-y-1 md:col-span-2">
              <label htmlFor="tpl-desc" className="text-[11px] text-zinc-500">
                Description
              </label>
              <textarea
                id="tpl-desc"
                rows={2}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="Concise summary of what users get when they copy this template."
                className="w-full p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="tpl-schematic" className="text-[11px] text-zinc-500">
                Fallback wireframe
              </label>
              <select
                id="tpl-schematic"
                value={draft.schematic}
                onChange={(e) =>
                  setDraft({ ...draft, schematic: e.target.value as TemplateItem['schematic'] })
                }
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-xs"
              >
                {TEMPLATE_SCHEMATICS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs self-end h-9 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.published}
                onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
                className="rounded border-zinc-400"
              />
              Publish directly to public Gallery
            </label>
          </div>

          {/* Template source files */}
          <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold">Template files ({draft.files.length})</p>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newFilePath}
                  onChange={(e) => setNewFilePath(e.target.value)}
                  placeholder="styles.css"
                  className="h-8 w-36 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0d0d10] text-[11px] font-mono"
                />
                <button
                  type="button"
                  onClick={handleAddFile}
                  className="h-8 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium inline-flex items-center gap-1"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Add file
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {draft.files.map((f, idx) => (
                <div
                  key={f.path}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[11px] font-mono ${
                    idx === activeFileIdx
                      ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] border-transparent'
                      : 'border-zinc-300 dark:border-zinc-700 text-zinc-500'
                  }`}
                >
                  <button type="button" onClick={() => setActiveFileIdx(idx)}>
                    {f.path}
                  </button>
                  {draft.files.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(idx)}
                      aria-label={`Remove ${f.path}`}
                      className="opacity-70 hover:opacity-100"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {currentFile && (
              <textarea
                rows={10}
                value={currentFile.content}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraft({
                    ...draft,
                    files: draft.files.map((f, i) =>
                      i === activeFileIdx ? { ...f, content: val } : f
                    ),
                  });
                }}
                aria-label={`Source code for ${currentFile.path}`}
                className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono leading-relaxed"
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {draft.id ? 'Save changes' : 'Create template'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs text-zinc-500">Loading templates…</div>
      ) : templates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center space-y-2">
          <p className="text-sm font-semibold">No templates created yet</p>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            The Gallery stays intentionally empty until you create and publish your own templates here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden flex flex-col"
            >
              <TemplateVisual template={tpl} className="w-full aspect-[16/10]" />
              <div className="p-4 flex-1 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                  <span className="truncate">{tpl.category}</span>
                  <span className="font-mono uppercase px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-[10px]">
                    {tpl.published ? 'Published' : 'Draft'}
                  </span>
                </div>
                <h3 className="font-display text-sm font-semibold truncate">{tpl.name}</h3>
                {tpl.description && (
                  <p className="text-xs text-zinc-500 line-clamp-2 flex-1">{tpl.description}</p>
                )}
                <div className="pt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === tpl.id}
                    onClick={() => void handleTogglePublish(tpl)}
                    className="h-8 px-2.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    {tpl.published ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {tpl.published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTarget(tpl)}
                    className="h-8 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Eye className="w-3 h-3" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(tpl)}
                    aria-label={`Edit ${tpl.name}`}
                    className="h-8 w-8 rounded-lg border border-zinc-300 dark:border-zinc-700 inline-flex items-center justify-center"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(tpl)}
                    aria-label={`Delete ${tpl.name}`}
                    className="h-8 w-8 rounded-lg border border-zinc-300 dark:border-zinc-700 inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete template"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold">Remove template?</h3>
              <p className="text-xs text-zinc-500">
                Permanently delete “{deleteTarget.name}” from the template catalog. Existing user copies remain untouched.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={() => void handleConfirmDelete()}
                className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {previewTarget && (
        <TemplatePreviewModal
          template={previewTarget}
          onUse={() => setPreviewTarget(null)}
          onClose={() => setPreviewTarget(null)}
        />
      )}
    </div>
  );
}
