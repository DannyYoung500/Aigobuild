import { useRef, useState, type KeyboardEvent } from 'react';
import { Check, Copy, Download, Save } from 'lucide-react';
import type { ProjectFile } from '../types';

export function CodeEditor({
  file,
  isDirty,
  onChange,
  onSave,
}: {
  file: ProjectFile | null;
  isDirty: boolean;
  onChange: (content: string) => void;
  onSave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  if (!file) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center text-sm text-zinc-500">
        Select a file from the explorer to inspect or edit source code.
      </div>
    );
  }

  const lines = file.content.split('\n');
  const lineCount = Math.max(1, lines.length);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownload = () => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.path.split('/').pop() || 'file.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onSave();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${file.content.slice(0, start)}  ${file.content.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        el.selectionStart = start + 2;
        el.selectionEnd = start + 2;
      });
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0b0b0d]">
      <div className="h-10 px-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0 bg-zinc-50 dark:bg-[#111113]">
        <div className="flex items-center gap-2 min-w-0 text-xs">
          <span className="font-mono font-medium truncate text-[#09090b] dark:text-[#fafafa]">
            {file.path}
          </span>
          <span className="text-zinc-400" aria-hidden="true">·</span>
          <span className="text-zinc-500 capitalize shrink-0">{file.language}</span>
          {isDirty && (
            <>
              <span className="text-zinc-400" aria-hidden="true">·</span>
              <span className="text-zinc-700 dark:text-zinc-300 font-medium shrink-0">Unsaved</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onSave}
            aria-label="Save file"
            className={`h-7 px-2.5 rounded-md inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              isDirty
                ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                : 'text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy file content"
            className="h-7 px-2 rounded-md text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors inline-flex items-center gap-1 text-xs"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            aria-label={`Download ${file.path}`}
            className="h-7 px-2 rounded-md text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors inline-flex items-center gap-1 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-12 py-4 pr-3 text-right select-none overflow-hidden font-mono text-xs leading-6 text-zinc-400 dark:text-zinc-600 bg-zinc-50/70 dark:bg-[#0d0d10] border-r border-zinc-200 dark:border-zinc-800/80 tabular-nums shrink-0"
        >
          {Array.from({ length: lineCount }).map((_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>
        <textarea
          ref={textareaRef}
          value={file.content}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={(e) => {
            if (gutterRef.current) {
              gutterRef.current.scrollTop = e.currentTarget.scrollTop;
            }
          }}
          spellCheck={false}
          aria-label={`Source code editor for ${file.path}`}
          className="code-input flex-1 w-full h-full p-4 bg-transparent text-[#09090b] dark:text-zinc-100 text-xs leading-6 resize-none outline-none whitespace-pre overflow-auto"
        />
      </div>
    </div>
  );
}
