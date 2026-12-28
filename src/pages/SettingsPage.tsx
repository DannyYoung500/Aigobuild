import { Download, Moon, Sun } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useApp } from '../context/AppContext';
import type { AiMode, ReasoningLevel } from '../types';

export function SettingsPage() {
  const { preferences, updatePreferences, projects } = useApp();

  const handleExportAll = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), projects }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aigobuild-projects-summary.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell title="Settings">
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-10 space-y-10">
        <section className="space-y-4">
          <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3">
            <h2 className="font-display text-lg font-semibold tracking-tight">Appearance</h2>
            <p className="text-xs text-zinc-500 mt-1">Choose between obsidian dark and gallery light surfaces.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {([
              { id: 'dark', label: 'Obsidian Dark', desc: 'Black, charcoal, and silver workspace', icon: Moon },
              { id: 'light', label: 'Gallery Light', desc: 'Crisp white, silver, and ink contrast', icon: Sun },
            ] as const).map((item) => {
              const Icon = item.icon;
              const active = preferences.theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void updatePreferences({ theme: item.id })}
                  aria-pressed={active}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    active
                      ? 'border-[#09090b] dark:border-[#fafafa] bg-white dark:bg-[#111113]'
                      : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">{item.label}</span>
                    <Icon className="w-4 h-4 text-zinc-500" />
                  </div>
                  <p className="text-xs text-zinc-500">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-5">
          <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3">
            <h2 className="font-display text-lg font-semibold tracking-tight">AI Workspace Defaults</h2>
            <p className="text-xs text-zinc-500 mt-1">Applied automatically when you open a new project.</p>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Default mode</p>
              <p className="text-xs text-zinc-500">Choose whether new chats start in Plan or Build mode.</p>
            </div>
            <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              {(['plan', 'build'] as AiMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => void updatePreferences({ defaultMode: m })}
                  aria-pressed={preferences.defaultMode === m}
                  className={`h-8 px-3 rounded-md text-xs font-medium capitalize ${
                    preferences.defaultMode === m
                      ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                      : 'text-zinc-500'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <label htmlFor="pref-reasoning" className="text-sm font-medium block">
                Reasoning depth
              </label>
              <p className="text-xs text-zinc-500">Controls Gemini thinking depth on chat and code generation.</p>
            </div>
            <select
              id="pref-reasoning"
              value={preferences.defaultReasoning}
              onChange={(e) => void updatePreferences({ defaultReasoning: e.target.value as ReasoningLevel })}
              className="h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111113] text-xs font-medium"
            >
              <option value="low">Fast</option>
              <option value="medium">Balanced</option>
              <option value="high">Deep</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Automatic live preview refresh</p>
              <p className="text-xs text-zinc-500">Switch to Preview after Build mode writes updated files.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.autoPreview}
              onClick={() => void updatePreferences({ autoPreview: !preferences.autoPreview })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                preferences.autoPreview ? 'bg-[#09090b] dark:bg-[#fafafa]' : 'bg-zinc-300 dark:bg-zinc-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full transition-transform ${
                  preferences.autoPreview
                    ? 'translate-x-5 bg-[#fafafa] dark:bg-[#09090b]'
                    : 'translate-x-0 bg-white dark:bg-zinc-300'
                }`}
              />
            </button>
          </div>
        </section>

        <section className="space-y-4">
          <div className="border-b border-zinc-200 dark:border-zinc-800 pb-3">
            <h2 className="font-display text-lg font-semibold tracking-tight">Data &amp; Shortcuts</h2>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Export project metadata</p>
              <p className="text-xs text-zinc-500 tabular-nums">{projects.length} projects currently available.</p>
            </div>
            <button
              type="button"
              onClick={handleExportAll}
              className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>
          <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
            <div className="px-4 py-2.5 flex justify-between">
              <span className="text-zinc-500">Command Palette</span>
              <span className="font-mono">Ctrl / Cmd + K</span>
            </div>
            <div className="px-4 py-2.5 flex justify-between">
              <span className="text-zinc-500">Slash Commands in composer</span>
              <span className="font-mono">/</span>
            </div>
            <div className="px-4 py-2.5 flex justify-between">
              <span className="text-zinc-500">Keyboard Shortcuts guide</span>
              <span className="font-mono">?</span>
            </div>
            <div className="px-4 py-2.5 flex justify-between">
              <span className="text-zinc-500">Save active file</span>
              <span className="font-mono">Ctrl / Cmd + S</span>
            </div>
            <div className="px-4 py-2.5 flex justify-between">
              <span className="text-zinc-500">Send prompt</span>
              <span className="font-mono">Enter</span>
            </div>
            <div className="px-4 py-2.5 flex justify-between">
              <span className="text-zinc-500">Insert newline in prompt</span>
              <span className="font-mono">Shift + Enter</span>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
