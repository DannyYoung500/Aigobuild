import { useMemo, useState } from 'react';
import { Check, Copy, Palette, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import { listProjectFiles, saveProjectFiles, updateProjectMeta } from '../services/storage';
import {
  applyDesignSystemToFiles,
  BUILTIN_DESIGN_SYSTEMS,
  generateDesignTokensCss,
  listDesignSystems,
  saveDesignSystems,
  type DesignSystemRecord,
} from '../utils/designSystem';

export function DesignSystemsPage() {
  const { user, projects, navigate, patchProjectLocal } = useApp();
  const [systems, setSystems] = useState<DesignSystemRecord[]>(() => listDesignSystems());
  const [selectedId, setSelectedId] = useState<string>(systems[0]?.id ?? BUILTIN_DESIGN_SYSTEMS[0].id);
  const [targetProjectId, setTargetProjectId] = useState<string>('');
  const [previewMode, setPreviewMode] = useState<'dark' | 'light'>('dark');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedCss, setCopiedCss] = useState(false);

  const selected = useMemo(
    () => systems.find((s) => s.id === selectedId) ?? systems[0],
    [systems, selectedId]
  );

  const activeProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const chosenProjectId = targetProjectId || activeProjects[0]?.id || '';

  const updateSelected = (updater: (prev: DesignSystemRecord) => DesignSystemRecord) => {
    setSystems((prev) => {
      const next = prev.map((s) => (s.id === selected.id ? { ...updater(s), updatedAt: Date.now() } : s));
      saveDesignSystems(next);
      return next;
    });
  };

  const handleDuplicate = () => {
    const now = Date.now();
    const copy: DesignSystemRecord = {
      ...selected,
      id: `ds_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${selected.name} Copy`,
      isDefault: false,
      tokens: JSON.parse(JSON.stringify(selected.tokens)),
      createdAt: now,
      updatedAt: now,
    };
    const next = [...systems, copy];
    setSystems(next);
    saveDesignSystems(next);
    setSelectedId(copy.id);
    setStatusMsg(`Created "${copy.name}".`);
  };

  const handleDelete = (id: string) => {
    if (systems.length <= 1) return;
    const next = systems.filter((s) => s.id !== id);
    setSystems(next);
    saveDesignSystems(next);
    if (selectedId === id) setSelectedId(next[0].id);
  };

  const handleApplyToProject = async () => {
    if (!chosenProjectId) {
      setStatusMsg('Create or select a project first.');
      return;
    }
    try {
      const currentFiles = await listProjectFiles(user?.uid ?? null, chosenProjectId);
      const updated = applyDesignSystemToFiles(currentFiles, selected);
      await saveProjectFiles(user?.uid ?? null, chosenProjectId, updated);
      await updateProjectMeta(user?.uid ?? null, chosenProjectId, { fileCount: updated.length });
      patchProjectLocal(chosenProjectId, { fileCount: updated.length });
      const projName = activeProjects.find((p) => p.id === chosenProjectId)?.name ?? 'project';
      setStatusMsg(`Applied "${selected.name}" (design-tokens.css) to ${projName}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to apply design system.');
    }
  };

  const tokenCss = useMemo(() => generateDesignTokensCss(selected), [selected]);
  const c = selected.tokens.colors;
  const r = selected.tokens.radii;
  const isDarkPreview = previewMode === 'dark';

  return (
    <AppShell
      title="Design Systems"
      subtitle="Manage reusable monochrome tokens—colors, typography, spacing, border radius, and light/dark surfaces—and write design-tokens.css directly into any project."
      actions={
        <button
          type="button"
          onClick={handleDuplicate}
          className="h-9 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          New System
        </button>
      }
    >
      {statusMsg && (
        <div
          role="status"
          className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs flex items-center justify-between gap-3"
        >
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => navigate('/workspace', { projectId: chosenProjectId })}
            className="underline underline-offset-4 font-medium whitespace-nowrap"
          >
            Open workspace
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-[260px_1fr] gap-6">
        {/* Library List */}
        <aside className="space-y-2">
          <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 px-1">
            Systems ({systems.length})
          </p>
          {systems.map((sys) => {
            const active = sys.id === selected.id;
            return (
              <div
                key={sys.id}
                className={`rounded-xl border p-3 transition-colors ${
                  active
                    ? 'border-[#09090b] dark:border-[#fafafa] bg-zinc-100 dark:bg-[#141417]'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(sys.id)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <p className="text-sm font-semibold truncate flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="truncate">{sys.name}</span>
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-1 line-clamp-2">{sys.description}</p>
                  </button>
                  {systems.length > 1 && !sys.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleDelete(sys.id)}
                      aria-label={`Delete ${sys.name}`}
                      className="p-1 text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </aside>

        {/* Token Editor & Live Component Preview */}
        <div className="space-y-6 min-w-0">
          {/* Apply bar */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <input
                type="text"
                value={selected.name}
                onChange={(e) => updateSelected((s) => ({ ...s, name: e.target.value }))}
                aria-label="Design system name"
                className="font-display text-base font-semibold bg-transparent outline-none border-b border-transparent focus:border-zinc-500 w-full"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <select
                aria-label="Select target project"
                value={chosenProjectId}
                onChange={(e) => setTargetProjectId(e.target.value)}
                className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] text-xs"
              >
                {activeProjects.length === 0 ? (
                  <option value="">No projects yet</option>
                ) : (
                  activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                disabled={!chosenProjectId}
                onClick={() => void handleApplyToProject()}
                className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
              >
                Apply to Project
              </button>
            </div>
          </div>

          {/* Live Component Preview */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-xs font-medium">Component Preview</span>
              <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                {(['dark', 'light'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPreviewMode(m)}
                    className={`h-6 px-2.5 rounded-md text-[11px] font-medium capitalize ${
                      previewMode === m
                        ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                        : 'text-zinc-500'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div
              className="p-6 sm:p-8 space-y-5 transition-colors"
              style={{
                backgroundColor: isDarkPreview ? c.backgroundDark : c.backgroundLight,
                color: isDarkPreview ? c.textDark : c.textLight,
                fontFamily: selected.tokens.typography.bodyFont,
              }}
            >
              <div
                className="space-y-3"
                style={{
                  backgroundColor: isDarkPreview ? c.surfaceDark : c.surfaceLight,
                  border: `1px solid ${isDarkPreview ? c.borderDark : c.borderLight}`,
                  borderRadius: `${r.cardPx}px`,
                  padding: `${selected.tokens.spacing.cardPaddingPx}px`,
                }}
              >
                <p className="text-xs uppercase tracking-wider" style={{ color: isDarkPreview ? c.mutedDark : c.mutedLight }}>
                  Surface Card · {selected.tokens.components.navStyle} nav
                </p>
                <h3
                  className="text-xl font-semibold tracking-tight"
                  style={{ fontFamily: selected.tokens.typography.displayFont }}
                >
                  Built with {selected.name}
                </h3>
                <p className="text-sm" style={{ color: isDarkPreview ? c.mutedDark : c.mutedLight }}>
                  Consistent monochrome hierarchy across headings, inputs, cards, and interactive actions.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    className="h-9 px-4 text-xs font-semibold"
                    style={{
                      backgroundColor: isDarkPreview ? c.accent : '#09090b',
                      color: isDarkPreview ? c.accentText : '#fafafa',
                      borderRadius: `${r.buttonPx}px`,
                    }}
                  >
                    Primary action
                  </button>
                  <button
                    type="button"
                    className="h-9 px-4 text-xs font-medium"
                    style={{
                      border: `1px solid ${isDarkPreview ? c.borderDark : c.borderLight}`,
                      borderRadius: `${r.buttonPx}px`,
                    }}
                  >
                    Secondary
                  </button>
                  <input
                    type="text"
                    readOnly
                    value="Input preview"
                    aria-label="Preview input"
                    className="h-9 px-3 text-xs bg-transparent"
                    style={{
                      border: `1px solid ${isDarkPreview ? c.borderDark : c.borderLight}`,
                      borderRadius: `${r.inputPx}px`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Token Controls */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 font-mono">
                Dark &amp; Light Colors
              </h3>
              {(
                [
                  ['backgroundDark', 'Dark background'],
                  ['surfaceDark', 'Dark surface'],
                  ['borderDark', 'Dark border'],
                  ['backgroundLight', 'Light background'],
                  ['surfaceLight', 'Light surface'],
                  ['accent', 'Primary accent'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between text-xs gap-3">
                  <span className="text-zinc-600 dark:text-zinc-400">{label}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-zinc-500">{c[key]}</span>
                    <input
                      type="color"
                      value={c[key]}
                      onChange={(e) =>
                        updateSelected((s) => ({
                          ...s,
                          tokens: {
                            ...s.tokens,
                            colors: { ...s.tokens.colors, [key]: e.target.value },
                          },
                        }))
                      }
                      className="w-7 h-7 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent cursor-pointer"
                    />
                  </div>
                </label>
              ))}
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 font-mono">
                Typography, Radius &amp; Spacing
              </h3>
              {(
                [
                  ['buttonPx', 'Button radius', 0, 999],
                  ['cardPx', 'Card radius', 0, 28],
                  ['inputPx', 'Input radius', 0, 24],
                ] as const
              ).map(([key, label, min, max]) => (
                <label key={key} className="flex items-center justify-between text-xs gap-3">
                  <span className="text-zinc-600 dark:text-zinc-400">{label}</span>
                  <input
                    type="number"
                    min={min}
                    max={max}
                    value={r[key]}
                    onChange={(e) =>
                      updateSelected((s) => ({
                        ...s,
                        tokens: {
                          ...s.tokens,
                          radii: { ...s.tokens.radii, [key]: Number(e.target.value) || 0 },
                        },
                      }))
                    }
                    className="w-20 h-8 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono text-right"
                  />
                </label>
              ))}
              <label className="flex items-center justify-between text-xs gap-3">
                <span className="text-zinc-600 dark:text-zinc-400">Card padding (px)</span>
                <input
                  type="number"
                  min={8}
                  max={48}
                  value={selected.tokens.spacing.cardPaddingPx}
                  onChange={(e) =>
                    updateSelected((s) => ({
                      ...s,
                      tokens: {
                        ...s.tokens,
                        spacing: {
                          ...s.tokens.spacing,
                          cardPaddingPx: Number(e.target.value) || 16,
                        },
                      },
                    }))
                  }
                  className="w-20 h-8 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono text-right"
                />
              </label>
              <label className="flex items-center justify-between text-xs gap-3">
                <span className="text-zinc-600 dark:text-zinc-400">Base font size (px)</span>
                <input
                  type="number"
                  min={12}
                  max={20}
                  value={selected.tokens.typography.baseSizePx}
                  onChange={(e) =>
                    updateSelected((s) => ({
                      ...s,
                      tokens: {
                        ...s.tokens,
                        typography: {
                          ...s.tokens.typography,
                          baseSizePx: Number(e.target.value) || 14,
                        },
                      },
                    }))
                  }
                  className="w-20 h-8 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-mono text-right"
                />
              </label>
            </div>
          </div>

          {/* Generated CSS Token Output */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-xs font-mono text-zinc-500">design-tokens.css</span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(tokenCss);
                  setCopiedCss(true);
                  window.setTimeout(() => setCopiedCss(false), 1800);
                }}
                className="h-7 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] inline-flex items-center gap-1.5"
              >
                {copiedCss ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedCss ? 'Copied' : 'Copy CSS'}
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono overflow-x-auto max-h-64 text-zinc-700 dark:text-zinc-300 bg-zinc-50 dark:bg-[#09090b]">
              {tokenCss}
            </pre>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
