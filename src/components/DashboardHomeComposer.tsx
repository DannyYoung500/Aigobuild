import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  Paperclip,
  Plus,
  X,
} from 'lucide-react';
import type { AiMode, Project, PromptAttachment } from '../types';
import {
  ALLOWED_IMAGE_TYPES,
  DASHBOARD_ROTATING_PROMPTS,
  formatFileSize,
  stepTypewriter,
  validateAttachmentFile,
  type TypewriterState,
} from '../utils/heroPrompts';
import {
  applySlashCommand,
  extractSlashQuery,
  filterSlashCommands,
  type SlashCommand,
} from '../utils/slashCommands';
import { validatePrompt } from '../utils/validation';
import { PromptLibraryModal } from './PromptLibraryModal';

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: SpeechRecognitionResultItem;
  }>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface WindowWithSpeech extends Window {
  SpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
}

interface DashboardHomeComposerProps {
  id?: string;
  initialMode?: AiMode;
  targetProject: Project | null;
  onClearTarget: () => void;
  submitting?: boolean;
  externalError?: string | null;
  onSubmit: (payload: {
    prompt: string;
    mode: AiMode;
    attachments: PromptAttachment[];
  }) => Promise<void> | void;
}

function readFileAsAttachment(file: File): Promise<PromptAttachment> {
  return new Promise((resolve, reject) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const isImage =
      ALLOWED_IMAGE_TYPES.has(file.type) || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
    const isPdf = file.type === 'application/pdf' || ext === 'pdf';
    const reader = new FileReader();

    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));

    if (isImage || isPdf) {
      reader.onload = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
        resolve({
          id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: file.type || (isPdf ? 'application/pdf' : `image/${ext === 'jpg' ? 'jpeg' : ext}`),
          size: file.size,
          kind: isImage ? 'image' : 'document',
          data: base64,
          previewUrl: isImage ? result : undefined,
        });
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = () => {
        resolve({
          id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          kind: 'document',
          data: String(reader.result || '').slice(0, 60000),
        });
      };
      reader.readAsText(file);
    }
  });
}

export function DashboardHomeComposer({
  id = 'dashboard-prompt-composer',
  initialMode = 'build',
  targetProject,
  onClearTarget,
  submitting = false,
  externalError = null,
  onSubmit,
}: DashboardHomeComposerProps) {
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<AiMode>(initialMode);
  const [attachments, setAttachments] = useState<PromptAttachment[]>([]);
  const [isFocused, setIsFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typedText, setTypedText] = useState('');
  const [twState, setTwState] = useState<TypewriterState>({
    promptIndex: 0,
    charIndex: 0,
    phase: 'typing',
  });

  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [listening, setListening] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const generalInputRef = useRef<HTMLInputElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const modeMenuRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as WindowWithSpeech).SpeechRecognition ||
        (window as WindowWithSpeech).webkitSpeechRecognition
    );

  const animationPaused = isFocused || prompt.length > 0 || listening || Boolean(targetProject);

  useEffect(() => {
    if (animationPaused) return;
    const step = stepTypewriter(twState, DASHBOARD_ROTATING_PROMPTS);
    const timer = window.setTimeout(() => {
      setTypedText(step.text);
      setTwState(step.next);
    }, step.delayMs);
    return () => window.clearTimeout(timer);
  }, [animationPaused, twState]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(180, Math.max(60, el.scrollHeight))}px`;
  }, [prompt]);

  useEffect(() => {
    if (!attachMenuOpen && !modeMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (attachMenuOpen && attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
      if (modeMenuOpen && modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAttachMenuOpen(false);
        setModeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [attachMenuOpen, modeMenuOpen]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const slashQuery = extractSlashQuery(prompt);
  const slashMatches = slashQuery !== null ? filterSlashCommands(slashQuery) : [];
  const slashOpen = slashQuery !== null && slashMatches.length > 0 && !slashDismissed;

  const chooseSlashCommand = (cmd: SlashCommand) => {
    setPrompt(applySlashCommand(prompt, cmd));
    if (cmd.mode) setMode(cmd.mode);
    setSlashDismissed(true);
    setSlashIndex(0);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = '';
    setAttachMenuOpen(false);
    if (list.length === 0) return;

    setError(null);
    const added: PromptAttachment[] = [];
    for (const file of list) {
      const checkError = validateAttachmentFile(file, attachments.length + added.length);
      if (checkError) {
        setError(checkError);
        break;
      }
      try {
        added.push(await readFileAsAttachment(file));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to read file.');
      }
    }
    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added]);
    }
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    if (!speechSupported) {
      setError('Voice input is not supported in this browser.');
      return;
    }
    const Ctor =
      (window as WindowWithSpeech).SpeechRecognition ||
      (window as WindowWithSpeech).webkitSpeechRecognition;
    if (!Ctor) return;
    setError(null);
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    const basePrompt = prompt.trim();
    rec.onresult = (ev) => {
      const transcript = Array.from(ev.results)
        .map((r) => r[0]?.transcript ?? '')
        .join(' ')
        .trim();
      setPrompt(basePrompt ? `${basePrompt} ${transcript}` : transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const triggerSubmit = async () => {
    if (submitting) return;
    const validationError = validatePrompt(prompt);
    if (validationError) {
      setError(validationError);
      textareaRef.current?.focus();
      return;
    }
    setError(null);
    await onSubmit({
      prompt: prompt.trim(),
      mode,
      attachments,
    });
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void triggerSubmit();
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
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = slashMatches[slashIndex];
        if (chosen) chooseSlashCommand(chosen);
        return;
      }
      if (e.key === 'Escape') {
        setSlashDismissed(true);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void triggerSubmit();
    }
  };

  const shownError = externalError || error;
  const placeholderText = animationPaused
    ? targetProject
      ? `Describe updates to add to "${targetProject.name}"...`
      : 'Ask AigoBuild to build your idea...'
    : typedText || 'Ask AigoBuild to build your idea...';

  const modeLabel = mode === 'plan' ? 'Plan' : 'Chat';

  return (
    <div id={id} className="w-full max-w-[680px] mx-auto space-y-2.5">
      {/* Hidden File Pickers */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        className="hidden"
        onChange={handleFilesSelected}
      />
      <input
        ref={screenshotInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        capture="environment"
        className="hidden"
        onChange={handleFilesSelected}
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.txt,.md,.json,.csv,.html,.css,.js,.ts,.tsx"
        multiple
        className="hidden"
        onChange={handleFilesSelected}
      />
      <input
        ref={generalInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFilesSelected}
      />

      {shownError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{shownError}</span>
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="text-rose-200/70 hover:text-rose-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="relative">
        <form
          onSubmit={handleFormSubmit}
          className={`relative rounded-[26px] border backdrop-blur-xl transition-all ${
            isFocused
              ? 'border-violet-400/50 bg-white dark:bg-[#1a1a22]/92 shadow-[0_0_0_3px_rgba(139,92,246,0.16),0_24px_60px_-20px_rgba(0,0,0,0.65)]'
              : 'border-zinc-200 dark:border-white/[0.12] bg-white/95 dark:bg-[#191920]/82 shadow-[0_20px_50px_-22px_rgba(0,0,0,0.55)]'
          }`}
        >
          {/* Compact inline target chip only when user selected an existing app */}
          {targetProject && (
            <div className="px-4 pt-3 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/35 bg-violet-500/12 pl-2.5 pr-1.5 py-0.5 text-[11px] font-medium text-violet-200 max-w-full">
                <span className="truncate">Continuing: {targetProject.name}</span>
                <button
                  type="button"
                  onClick={onClearTarget}
                  aria-label="Switch back to new app"
                  className="h-4 w-4 rounded-full inline-flex items-center justify-center hover:bg-white/10"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="px-4 pt-3 flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-[11px] text-zinc-200"
                >
                  {att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="w-6 h-6 rounded-md object-cover shrink-0"
                    />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  )}
                  <span className="truncate max-w-[140px]">{att.name}</span>
                  <span className="text-[10px] text-zinc-500 tabular-nums">
                    {formatFileSize(att.size)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                    aria-label={`Remove ${att.name}`}
                    className="text-zinc-400 hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={2}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              setSlashDismissed(false);
              if (error) setError(null);
            }}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onKeyDown={handleKeyDown}
            placeholder={placeholderText}
            aria-label="Prompt input"
            className="w-full resize-none bg-transparent px-5 pt-4 pb-2 text-[15px] leading-relaxed text-[#09090b] dark:text-[#fafafa] placeholder:text-zinc-400 dark:placeholder:text-zinc-400/80 focus:outline-none min-h-[60px]"
          />

          {/* Bottom Control Row — mirrors the clean Lovable phone composer */}
          <div className="px-3 pb-3 pt-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {/* + Attach */}
              <div ref={attachMenuRef} className="relative">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setAttachMenuOpen((v) => !v)}
                  aria-label="Add attachment"
                  aria-expanded={attachMenuOpen}
                  className="h-9 w-9 rounded-full inline-flex items-center justify-center text-zinc-600 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors disabled:opacity-40"
                >
                  <Plus className="w-5 h-5 stroke-[1.75]" />
                </button>
                {attachMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 bottom-11 z-40 w-52 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] shadow-2xl p-1.5 text-xs"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => imageInputRef.current?.click()}
                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-left hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                    >
                      <ImageIcon className="w-4 h-4 text-zinc-400" />
                      Upload image
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => screenshotInputRef.current?.click()}
                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-left hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                    >
                      <Monitor className="w-4 h-4 text-zinc-400" />
                      Add screenshot
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => docInputRef.current?.click()}
                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-left hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                    >
                      <Paperclip className="w-4 h-4 text-zinc-400" />
                      Upload file
                    </button>
                    <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setLibraryOpen(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-left hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
                    >
                      <BookOpen className="w-4 h-4 text-violet-400" />
                      Prompt library
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Center Mode Selector ("Chat v" / "Plan v") just like the reference */}
            <div ref={modeMenuRef} className="relative">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModeMenuOpen((v) => !v)}
                aria-label="Select mode"
                aria-expanded={modeMenuOpen}
                className="h-8 px-2.5 rounded-full inline-flex items-center gap-1 text-[13px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 transition-colors disabled:opacity-40"
              >
                <span>{modeLabel}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </button>
              {modeMenuOpen && (
                <div
                  role="menu"
                  className="absolute left-1/2 -translate-x-1/2 bottom-11 z-40 w-60 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] shadow-2xl p-1.5"
                >
                  {(
                    [
                      {
                        id: 'build',
                        label: 'Chat & Build',
                        desc: 'Describe your app and generate working files immediately',
                      },
                      {
                        id: 'plan',
                        label: 'Plan first',
                        desc: 'Outline architecture & clarify details before building',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMode(opt.id);
                        setModeMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa]">{opt.label}</p>
                        <p className="text-[11px] text-zinc-500 leading-snug mt-0.5">{opt.desc}</p>
                      </div>
                      {mode === opt.id && <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-blue-400" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Controls: Mic + Send Arrow */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={submitting}
                onClick={toggleVoiceInput}
                aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                className={`h-9 w-9 rounded-full inline-flex items-center justify-center transition-colors disabled:opacity-40 ${
                  listening
                    ? 'bg-violet-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
                }`}
              >
                {listening ? <MicOff className="w-[18px] h-[18px]" /> : <Mic className="w-[18px] h-[18px] stroke-[1.75]" />}
              </button>

              <button
                type="submit"
                disabled={submitting || !prompt.trim()}
                aria-label={mode === 'plan' ? 'Start planning prompt' : 'Send prompt to build'}
                className="h-9 w-9 rounded-full bg-blue-600/90 hover:bg-blue-500 dark:bg-blue-600/85 dark:hover:bg-blue-500 text-white inline-flex items-center justify-center transition-all disabled:opacity-35 disabled:cursor-not-allowed shrink-0 shadow-sm"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowUp className="w-4 h-4 stroke-[2.25]" />
                )}
              </button>
            </div>
          </div>
        </form>

        {slashOpen && (
          <div
            role="listbox"
            aria-label="Slash commands"
            className="absolute left-0 right-0 sm:right-auto sm:w-80 top-full mt-2 z-50 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] shadow-2xl p-1.5 max-h-64 overflow-y-auto"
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
              </button>
            ))}
          </div>
        )}
      </div>

      <PromptLibraryModal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onSelectPrompt={({ prompt: nextPrompt, mode: nextMode }) => {
          setPrompt(nextPrompt);
          setMode(nextMode);
          window.requestAnimationFrame(() => textareaRef.current?.focus());
        }}
      />
    </div>
  );
}
