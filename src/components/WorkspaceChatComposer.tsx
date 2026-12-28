import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowUp,
  BookOpen,
  Mic,
  MicOff,
  Plus,
  Square,
  X,
} from 'lucide-react';
import type { AiProviderStatus, ToolContextItem } from '../services/aiClient';
import type { AiMode, AiProvider, PromptAttachment, ReasoningLevel } from '../types';
import { readFileAsAttachment } from '../utils/attachmentReader';
import { validateAttachmentFile } from '../utils/heroPrompts';
import {
  applySlashCommand,
  extractSlashQuery,
  filterSlashCommands,
  type SlashCommand,
} from '../utils/slashCommands';
import { PromptLibraryModal } from './PromptLibraryModal';
import { ProviderLogo } from './ProviderLogo';
import { WorkspaceConnectorSelector } from './WorkspaceConnectorSelector';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type WindowWithSpeech = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

export function WorkspaceChatComposer({
  mode,
  onChangeMode,
  value,
  onChangeValue,
  streaming,
  aiError,
  aiProvider,
  aiProviders,
  onChangeProvider,
  reasoning,
  onChangeReasoning,
  workspaceId,
  projectId,
  selectedConnectorIds,
  onChangeSelectedConnectorIds,
  queuedAttachments,
  onChangeQueuedAttachments,
  queuedToolContext,
  onChangeQueuedToolContext,
  onOpenDrivePicker,
  onOpenFigmaImport,
  onOpenIntegrations,
  onSubmit,
  onStop,
}: {
  mode: AiMode;
  onChangeMode: (next: AiMode) => void;
  value: string;
  onChangeValue: (next: string) => void;
  streaming: boolean;
  aiError: string | null;
  aiProvider: AiProvider;
  aiProviders: AiProviderStatus[];
  onChangeProvider: (next: AiProvider) => void;
  reasoning: ReasoningLevel;
  onChangeReasoning: (next: ReasoningLevel) => void;
  workspaceId: string | null;
  projectId: string | null;
  selectedConnectorIds: string[];
  onChangeSelectedConnectorIds: (ids: string[]) => void;
  queuedAttachments: PromptAttachment[];
  onChangeQueuedAttachments: (next: PromptAttachment[]) => void;
  queuedToolContext: ToolContextItem[];
  onChangeQueuedToolContext: (next: ToolContextItem[]) => void;
  onOpenDrivePicker: () => void;
  onOpenFigmaImport: () => void;
  onOpenIntegrations: () => void;
  onSubmit: () => void;
  onStop: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as WindowWithSpeech;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const next = Math.min(180, Math.max(48, el.scrollHeight));
    el.style.height = `${next}px`;
  }, [value]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // noop
      }
    };
  }, []);

  const slashQuery = !slashDismissed ? extractSlashQuery(value) : null;
  const slashMatches = slashQuery !== null ? filterSlashCommands(slashQuery) : [];
  const slashOpen = slashQuery !== null && slashMatches.length > 0 && focused;

  const chooseSlashCommand = (cmd: SlashCommand) => {
    onChangeValue(applySlashCommand(value, cmd));
    if (cmd.mode) onChangeMode(cmd.mode);
    setSlashDismissed(true);
    setSlashIndex(0);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;

    setLocalError(null);
    const next: PromptAttachment[] = [];
    for (const file of selected) {
      const err = validateAttachmentFile(file, queuedAttachments.length + next.length);
      if (err) {
        setLocalError(err);
        break;
      }
      try {
        const parsed = await readFileAsAttachment(file);
        next.push(parsed);
      } catch (readErr) {
        setLocalError(readErr instanceof Error ? readErr.message : 'Failed to attach file.');
        break;
      }
    }
    if (next.length > 0) {
      onChangeQueuedAttachments([...queuedAttachments, ...next]);
    }
  };

  const toggleVoice = () => {
    if (!speechSupported) {
      setLocalError('Voice input is not supported in this browser.');
      return;
    }
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // noop
      }
      setListening(false);
      return;
    }
    setLocalError(null);
    const w = window as WindowWithSpeech;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = navigator.language || 'en-US';
      rec.onresult = (ev) => {
        const chunks: string[] = [];
        for (let i = 0; i < ev.results.length; i += 1) {
          const item = ev.results[i];
          if (item.isFinal && item[0]?.transcript) chunks.push(item[0].transcript.trim());
        }
        const spoken = chunks.join(' ').trim();
        if (spoken) {
          onChangeValue(value.trim() ? `${value.trim()} ${spoken}` : spoken);
        }
      };
      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed') {
          setLocalError('Allow microphone access to dictate prompts.');
        }
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim() || streaming) return;
    setSlashDismissed(true);
    setLocalError(null);
    onSubmit();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % slashMatches.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + slashMatches.length) % slashMatches.length);
        return;
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault();
        const picked = slashMatches[slashIndex] ?? slashMatches[0];
        if (picked) chooseSlashCommand(picked);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashDismissed(true);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!value.trim() || streaming) return;
      setSlashDismissed(true);
      onSubmit();
    }
  };

  const displayError = localError || aiError;

  return (
    <form
      data-composer-root
      onSubmit={handleFormSubmit}
      className="relative p-3 sm:p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d0d10] shrink-0 space-y-2"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.md,.json,.csv,.html,.css,.js,.jsx,.ts,.tsx,.xml"
        onChange={(e) => void handleFilesSelected(e)}
        className="sr-only"
        tabIndex={-1}
      />

      {displayError && (
        <p role="alert" className="text-xs text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{displayError}</span>
        </p>
      )}

      {/* Slash Commands Popover Above Composer */}
      {slashOpen && (
        <div
          role="listbox"
          aria-label="Slash commands"
          className="absolute left-3 right-3 bottom-full mb-2 z-40 rounded-2xl border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-[#141417] p-1.5 max-h-60 overflow-y-auto shadow-[0_18px_48px_-14px_rgba(0,0,0,0.45)] dark:shadow-[0_20px_50px_-14px_rgba(0,0,0,0.9)] aigo-pop-in"
        >
          <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Slash commands
          </p>
          {slashMatches.map((cmd, idx) => (
            <button
              key={cmd.command}
              type="button"
              role="option"
              aria-selected={idx === slashIndex}
              onMouseDown={(e) => {
                e.preventDefault();
                chooseSlashCommand(cmd);
              }}
              className={`w-full text-left px-2.5 py-2 rounded-xl flex items-start justify-between gap-2 transition-colors ${
                idx === slashIndex
                  ? 'bg-zinc-200/80 dark:bg-white/[0.1]'
                  : 'hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold">{cmd.command}</span>
                  <span className="text-[11px] text-zinc-500 truncate">{cmd.label}</span>
                </div>
                <p className="text-[10px] text-zinc-500 truncate mt-0.5">{cmd.description}</p>
              </div>
              {cmd.mode && (
                <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-zinc-500 shrink-0">
                  {cmd.mode}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <div
        className={`rounded-2xl border p-2.5 flex flex-col gap-2 transition-all bg-zinc-50 dark:bg-[#121215] ${
          focused
            ? 'border-zinc-500 dark:border-zinc-500 shadow-[0_0_0_1px_rgba(9,9,11,0.06)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08)]'
            : 'border-zinc-300/90 dark:border-zinc-800'
        }`}
      >
        {/* Queued Attachments & Tool Context */}
        {(queuedAttachments.length > 0 || queuedToolContext.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {queuedAttachments.map((att) => (
              <span
                key={att.id}
                className="inline-flex items-center gap-1.5 text-[11px] pl-1.5 pr-2 py-0.5 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 max-w-[200px]"
              >
                {att.previewUrl && (
                  <img
                    src={att.previewUrl}
                    alt=""
                    className="w-4 h-4 rounded-full object-cover shrink-0"
                  />
                )}
                <span className="truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeQueuedAttachments(queuedAttachments.filter((a) => a.id !== att.id))
                  }
                  aria-label={`Remove ${att.name}`}
                  className="text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {queuedToolContext.map((item, idx) => (
              <span
                key={`${item.provider}-${idx}`}
                className="inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 max-w-[220px]"
                title={item.summary}
              >
                <span className="truncate">{item.label}</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeQueuedToolContext(queuedToolContext.filter((_, i) => i !== idx))
                  }
                  aria-label={`Remove ${item.label}`}
                  className="text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <label htmlFor="workspace-prompt" className="sr-only">
          Message AigoBuild
        </label>
        <textarea
          ref={textareaRef}
          id="workspace-prompt"
          value={value}
          onChange={(e) => {
            onChangeValue(e.target.value);
            setSlashDismissed(false);
            setSlashIndex(0);
            if (localError) setLocalError(null);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 120)}
          onKeyDown={handleKeyDown}
          rows={2}
          placeholder={
            mode === 'plan'
              ? 'Ask questions, type / for commands, or describe what to plan...'
              : 'Ask Aigo to build or change anything... (type / for commands)'
          }
          className="w-full bg-transparent text-sm leading-relaxed resize-none outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-600 px-1"
        />

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1 flex-wrap min-w-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach image or file"
              aria-label="Attach image or file"
              className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 inline-flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLibraryOpen(true)}
              title="Open Prompt Library"
              aria-label="Open Prompt Library"
              className="h-8 px-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Prompts</span>
            </button>
            <div className="h-8 pl-2 pr-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 inline-flex items-center gap-1.5">
              <ProviderLogo providerId={aiProvider} size={14} bare />
              <select
                aria-label="AI provider"
                value={aiProvider}
                onChange={(e) => onChangeProvider(e.target.value as AiProvider)}
                className="h-full bg-transparent text-[11px] text-zinc-700 dark:text-zinc-300 focus:outline-none cursor-pointer"
              >
                {(['gemini', 'openai', 'anthropic'] as AiProvider[]).map((pid) => {
                  const info = aiProviders.find((p) => p.id === pid);
                  const label =
                    pid === 'gemini' ? 'Gemini' : pid === 'openai' ? 'OpenAI' : 'Claude';
                  const suffix = info && !info.configured ? ' *' : '';
                  return (
                    <option key={pid} value={pid} className="bg-white dark:bg-zinc-900">
                      {label}{suffix}
                    </option>
                  );
                })}
              </select>
            </div>
            <select
              aria-label="Reasoning depth"
              value={reasoning}
              onChange={(e) => onChangeReasoning(e.target.value as ReasoningLevel)}
              className="hidden sm:block h-8 px-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-[11px] text-zinc-700 dark:text-zinc-300"
            >
              <option value="low" className="bg-white dark:bg-zinc-900">Fast</option>
              <option value="medium" className="bg-white dark:bg-zinc-900">Balanced</option>
              <option value="high" className="bg-white dark:bg-zinc-900">Deep</option>
            </select>
            <WorkspaceConnectorSelector
              workspaceId={workspaceId}
              projectId={projectId}
              selectedConnectorIds={selectedConnectorIds}
              onChangeSelectedIds={onChangeSelectedConnectorIds}
              onAttachToolContext={(item) => onChangeQueuedToolContext([...queuedToolContext, item])}
              onOpenDrivePicker={onOpenDrivePicker}
              onOpenIntegrations={onOpenIntegrations}
            />
            <button
              type="button"
              onClick={onOpenDrivePicker}
              title="Attach from Google Drive"
              aria-label="Attach from Google Drive"
              className="hidden sm:inline-flex h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ProviderLogo providerId="gdrive" size={15} bare />
            </button>
            <button
              type="button"
              onClick={onOpenFigmaImport}
              title="Import Figma reference"
              aria-label="Import Figma reference"
              className="hidden sm:inline-flex h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ProviderLogo providerId="figma" size={15} bare />
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={listening ? 'Stop voice input' : 'Voice input'}
              title={speechSupported ? (listening ? 'Stop voice input' : 'Voice dictation') : 'Voice input unavailable'}
              className={`h-8 w-8 rounded-full inline-flex items-center justify-center transition-colors ${
                listening
                  ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b]'
                  : 'text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            {streaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generation"
                className="h-8 px-3 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!value.trim()}
                aria-label="Send message"
                className="h-8 w-8 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] inline-flex items-center justify-center disabled:opacity-35 transition-opacity"
              >
                <ArrowUp className="w-4 h-4 stroke-[2.3]" />
              </button>
            )}
          </div>
        </div>
      </div>

      <PromptLibraryModal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onSelectPrompt={({ prompt: nextPrompt, mode: nextMode }) => {
          onChangeValue(nextPrompt);
          onChangeMode(nextMode);
          window.requestAnimationFrame(() => textareaRef.current?.focus());
        }}
      />
    </form>
  );
}
