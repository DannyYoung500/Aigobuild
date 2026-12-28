import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Keyboard, X } from 'lucide-react';

const SHORTCUT_GROUPS = [
  {
    title: 'Navigation & Search',
    items: [
      { keys: ['⌘ / Ctrl', 'K'], label: 'Open Command Palette' },
      { keys: ['?'], label: 'Open Keyboard Shortcuts' },
      { keys: ['Esc'], label: 'Close menu, drawer, or dialog' },
    ],
  },
  {
    title: 'AI Composer',
    items: [
      { keys: ['/'], label: 'Open Slash Commands menu' },
      { keys: ['↑', '↓'], label: 'Navigate slash commands' },
      { keys: ['Enter'], label: 'Launch prompt or apply command' },
      { keys: ['Shift', 'Enter'], label: 'Insert newline in composer' },
    ],
  },
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4 aigo-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] shadow-2xl overflow-hidden aigo-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-14 px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-zinc-500" />
            <h2 className="font-display text-sm font-semibold">Keyboard shortcuts</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                {group.title}
              </p>
              <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                {group.items.map((item) => (
                  <li
                    key={item.label}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs bg-zinc-50/50 dark:bg-[#111113]"
                  >
                    <span className="text-zinc-700 dark:text-zinc-300">{item.label}</span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#09090b] text-zinc-600 dark:text-zinc-300"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
