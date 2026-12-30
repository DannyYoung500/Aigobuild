import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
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
import type { AiMode, PromptAttachment } from '../types';
import {
  ALLOWED_IMAGE_TYPES,
  formatFileSize,
  HERO_ROTATING_PROMPTS,
  PROMPT_CATEGORY_SUGGESTIONS,
  stepTypewriter,
  validateAttachmentFile,
  type PromptCategorySuggestion,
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

interface HeroPromptComposerProps {
  id?: string;
  initialMode?: AiMode;
  prompts?: string[];
  suggestions?: PromptCategorySuggestion[];
  focusedPlaceholder?: string;
  theme?: 'dark' | 'adaptive';
  showScreenshotControl?: boolean;
  submitting?: boolean;
  externalError?: string | null;
  headerSlot?: ReactNode;
  modelSelector?: ReactNode;
  footerMeta?: ReactNode;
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

export function HeroPromptComposer({
  id = 'hero-prompt-composer',
  initialMode = 'build',
  prompts = HERO_ROTATING_PROMPTS,
  suggestions = PROMPT_CATEGORY_SUGGESTIONS,
  focusedPlaceholder = 'Describe what you want to build...',
  theme = 'dark',
  showScreenshotControl = false,
  submitting = false,
  externalError = null,
  headerSlot,
  modelSelector,
  footerMeta,
  onSubmit,
}: HeroPromptComposerProps) {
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

  const animationPaused = isFocused || prompt.length > 0 || listening;
  const adaptive = theme === 'adaptive';

  // Typewriter animation — pauses immediately on focus, user text, or voice capture
  useEffect(() => {
    if (animationPaused) return;
    const step = stepTypewriter(twState, prompts);
    const timer = window.setTimeout(() => {
      setTypedText(step.text);
      setTwState(step.next);
    }, step.delayMs);
    return () => window.clearTimeout(timer);
  }, [animationPaused, prompts, twState]);

  // Auto-grow textarea cleanly from compact height up to 200px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(200, Math.max(58, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
  }, [prompt]);

  // Close menus on outside click / Escape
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

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
    };
  }, []);

  const toggleVoiceInput = () => {
    if (!speechSupported) {
      setError('Voice input is not supported in this browser. Try Chrome, Edge, or Safari.');
      return;
    }
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setListening(false);
      return;
    }

    setError(null);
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
          if (item.isFinal && item[0]?.transcript) {
            chunks.push(item[0].transcript.trim());
          }
        }
        const spoken = chunks.join(' ').trim();
        if (spoken) {
          setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
        }
      };
      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed') {
          setError('Microphone permission was denied. Allow microphone access to dictate prompts.');
        } else if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
          setError('Could not capture voice input. Please try again or type your prompt.');
        }
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      setError('Could not start voice dictation.');
    }
  };

  const handleFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    setAttachMenuOpen(false);
    if (selected.length === 0) return;

    setError(null);
    const next: PromptAttachment[] = [];
    for (const file of selected) {
      const validationErr = validateAttachmentFile(file, attachments.length + next.length);
      if (validationErr) {
        setError(validationErr);
        break;
      }
      try {
        const parsed = await readFileAsAttachment(file);
        next.push(parsed);
      } catch (readErr) {
        setError(readErr instanceof Error ? readErr.message : 'Failed to attach file.');
        break;
      }
    }
    if (next.length > 0) {
      setAttachments((prev) => [...prev, ...next]);
    }
  };

  const removeAttachment = (attId: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== attId));
    setError(null);
  };

  const clearPrompt = () => {
    setPrompt('');
    setAttachments([]);
    setError(null);
    textareaRef.current?.focus();
  };

  const insertCategoryPrompt = (text: string) => {
    setPrompt(text);
    setError(null);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.selectionStart = text.length;
        el.selectionEnd = text.length;
      }
    });
  };

  const triggerSubmit = async () => {
    if (submitting) return;
    const validationErr = validatePrompt(prompt);
    if (validationErr) {
      setError(validationErr);
      textareaRef.current?.focus();
      return;
    }
    setError(null);
    setAttachMenuOpen(false);
    setModeMenuOpen(false);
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

  const slashQuery = !slashDismissed ? extractSlashQuery(prompt) : null;
  const slashMatches = slashQuery !== null ? filterSlashCommands(slashQuery) : [];
  const slashOpen = slashQuery !== null && slashMatches.length > 0 && isFocused;

  const chooseSlashCommand = (cmd: SlashCommand) => {
    setPrompt((prev) => applySlashCommand(prev, cmd));
    if (cmd.mode) setMode(cmd.mode);
    setSlashDismissed(true);
    setSlashIndex(0);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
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
      void triggerSubmit();
    }
  };

  const displayedError = error ?? externalError;
  const showAnimatedPlaceholder = prompt.length === 0 && !isFocused && !listening;

  const surfaceClass = adaptive
    ? isFocused
      ? 'bg-white/95 dark:bg-[#141417]/95 border-zinc-400 dark:border-zinc-500/70 shadow-[0_0_0_1px_rgba(9,9,11,0.06),0_20px_50px_-24px_rgba(0,0,0,0.22)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_24px_60px_-24px_rgba(0,0,0,0.9)]'
      : 'bg-white/90 dark:bg-[#141417]/88 border-zinc-200 dark:border-white/[0.1] hover:border-zinc-300 dark:hover:border-white/[0.18] shadow-[0_12px_36px_-20px_rgba(0,0,0,0.14)] dark:shadow-[0_20px_48px_-24px_rgba(0,0,0,0.85)]'
    : isFocused
      ? 'bg-[#141417]/95 border-zinc-500/70 shadow-[0_0_0_1px_rgba(255,255,255,0.09),0_28px_72px_-24px_rgba(0,0,0,0.92)]'
      : 'bg-[#141417]/88 border-white/[0.1] hover:border-white/[0.18] shadow-[0_22px_56px_-24px_rgba(0,0,0,0.88)]';

  const iconBtnClass = adaptive
    ? 'text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
    : 'text-zinc-400 hover:text-[#fafafa] hover:bg-white/[0.08]';

  const menuClass = adaptive
    ? 'bg-white dark:bg-[#16161a] border-zinc-200 dark:border-zinc-700/80 text-[#09090b] dark:text-[#fafafa] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.28)] dark:shadow-[0_20px_50px_-16px_rgba(0,0,0,0.9)]'
    : 'bg-[#16161a] border-zinc-700/80 text-[#fafafa] shadow-[0_20px_50px_-16px_rgba(0,0,0,0.9)]';

  return (
    <div className={`w-full ${adaptive ? 'max-w-[780px] mx-auto' : 'max-w-[760px] mx-auto'} space-y-4`}>
      {headerSlot && <div className="flex items-center justify-center">{headerSlot}</div>}

      <div className="relative z-30">
        <form
          data-composer-root
          onSubmit={handleFormSubmit}
          className={`relative rounded-[26px] border backdrop-blur-xl transition-all duration-200 ${surfaceClass}`}
        >
        {/* Hidden real file inputs */}
        <input
          ref={generalInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.md,.json,.csv,.html,.css,.js,.jsx,.ts,.tsx,.xml"
          onChange={(e) => void handleFilesSelected(e)}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />
        <input
          ref={imageInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={(e) => void handleFilesSelected(e)}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />
        <input
          ref={screenshotInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => void handleFilesSelected(e)}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />
        <input
          ref={docInputRef}
          type="file"
          multiple
          accept=".pdf,.txt,.md,.json,.csv,.html,.css,.js,.jsx,.ts,.tsx,.xml"
          onChange={(e) => void handleFilesSelected(e)}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />

        {/* Attachment previews */}
        {attachments.length > 0 && (
          <div className="px-4 pt-3.5 flex flex-wrap gap-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className={`inline-flex items-center gap-2 rounded-xl border pl-2 pr-1.5 py-1 text-xs max-w-[230px] ${
                  adaptive
                    ? 'border-zinc-200 dark:border-zinc-700/80 bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200'
                    : 'border-zinc-700/80 bg-zinc-900/90 text-zinc-200'
                }`}
              >
                {att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="w-5 h-5 rounded-md object-cover shrink-0 border border-zinc-300 dark:border-zinc-700"
                  />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                )}
                <span className="truncate font-medium">{att.name}</span>
                <span className="text-zinc-500 tabular-nums shrink-0 text-[11px]">
                  {formatFileSize(att.size)}
                </span>
                <button
                  type="button"
                  onClick={() => removeAttachment(att.id)}
                  aria-label={`Remove attachment ${att.name}`}
                  className="p-0.5 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 hover:text-[#09090b] dark:hover:text-zinc-100 shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Compact Prompt Input + Animated Placeholder */}
        <div className="relative px-5 pt-4 pb-1.5">
          <label htmlFor={id} className="sr-only">
            Describe the application you want to build
          </label>

          {showAnimatedPlaceholder && (
            <div
              aria-hidden="true"
              className={`pointer-events-none select-none absolute inset-x-5 top-4 text-[15px] sm:text-base leading-relaxed flex items-center overflow-hidden ${
                adaptive ? 'text-zinc-400 dark:text-zinc-500' : 'text-zinc-500'
              }`}
            >
              <span className="truncate">{typedText}</span>
              <span
                className={`aigo-cursor shrink-0 ${
                  adaptive ? 'text-zinc-500 dark:text-zinc-300' : 'text-zinc-300'
                }`}
              />
            </div>
          )}

          <textarea
            ref={textareaRef}
            id={id}
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              setSlashDismissed(false);
              setSlashIndex(0);
              if (error) setError(null);
            }}
            onFocus={() => setIsFocused(true)}
            onBlur={() => window.setTimeout(() => setIsFocused(false), 120)}
            onKeyDown={handleKeyDown}
            disabled={submitting}
            rows={2}
            placeholder={
              listening
                ? 'Listening… speak your app idea clearly.'
                : isFocused
                  ? focusedPlaceholder
                  : ''
            }
            className={`relative z-10 w-full min-h-[56px] max-h-[200px] bg-transparent text-[15px] sm:text-base leading-relaxed resize-none outline-none disabled:opacity-60 ${
              adaptive
                ? 'text-[#09090b] dark:text-[#fafafa] placeholder:text-zinc-400 dark:placeholder:text-zinc-500'
                : 'text-[#fafafa] placeholder:text-zinc-500'
            }`}
          />
        </div>

        {/* Inline error feedback */}
        {displayedError && (
          <div
            role="alert"
            className={`mx-4 mb-2 px-3 py-2 rounded-xl border flex items-center gap-2 text-xs ${
              adaptive
                ? 'border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200'
                : 'border-zinc-700 bg-zinc-900 text-zinc-200'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{displayedError}</span>
          </div>
        )}

        {/* Sleek Bottom Toolbar */}
        <div className="px-3 pb-3 pt-1 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 min-w-0">
            {/* + Attachment Popover */}
            <div ref={attachMenuRef} className="relative">
              <button
                type="button"
                disabled={submitting}
                aria-label="Add attachment"
                aria-expanded={attachMenuOpen}
                onClick={() => {
                  setAttachMenuOpen((v) => !v);
                  setModeMenuOpen(false);
                }}
                className={`h-9 w-9 rounded-full inline-flex items-center justify-center transition-colors disabled:opacity-40 ${iconBtnClass}`}
              >
                <Plus
                  className={`w-4.5 h-4.5 transition-transform duration-150 ${
                    attachMenuOpen ? 'rotate-45' : ''
                  }`}
                />
              </button>

              {attachMenuOpen && (
                <div
                  role="menu"
                  className={`absolute left-0 bottom-11 z-40 w-52 rounded-2xl border p-1.5 ${menuClass}`}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => generalInputRef.current?.click()}
                    className="w-full h-9 px-3 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-zinc-400" />
                    Attach file
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => imageInputRef.current?.click()}
                    className="w-full h-9 px-3 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-zinc-400" />
                    Upload image
                  </button>
                  {showScreenshotControl && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => screenshotInputRef.current?.click()}
                      className="w-full h-9 px-3 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors"
                    >
                      <Monitor className="w-3.5 h-3.5 text-zinc-400" />
                      Reference screenshot
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => docInputRef.current?.click()}
                    className="w-full h-9 px-3 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-zinc-400" />
                    Upload document
                  </button>
                </div>
              )}
            </div>

            {/* Clean Mode Selector Dropdown */}
            <div ref={modeMenuRef} className="relative">
              <button
                type="button"
                disabled={submitting}
                aria-label="Select builder mode"
                aria-expanded={modeMenuOpen}
                onClick={() => {
                  setModeMenuOpen((v) => !v);
                  setAttachMenuOpen(false);
                }}
                className={`h-8 px-2.5 rounded-full text-xs font-medium inline-flex items-center gap-1 transition-colors disabled:opacity-40 whitespace-nowrap ${
                  adaptive
                    ? 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.08]'
                    : 'text-zinc-200 hover:bg-white/[0.08]'
                }`}
              >
                <span className="capitalize">{mode}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-60" />
              </button>

              {modeMenuOpen && (
                <div
                  role="menu"
                  className={`absolute left-0 bottom-11 z-40 w-60 rounded-2xl border p-1.5 ${menuClass}`}
                >
                  {(
                    [
                      {
                        id: 'plan',
                        label: 'Plan',
                        desc: 'Clarify scope & architecture before coding',
                      },
                      {
                        id: 'build',
                        label: 'Build',
                        desc: 'Generate working project source files',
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
                        <p className="text-xs font-semibold">{opt.label}</p>
                        <p className="text-[11px] text-zinc-500 leading-snug mt-0.5">{opt.desc}</p>
                      </div>
                      {mode === opt.id && <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {modelSelector && (
              <div className="inline-flex items-center ml-0.5">{modelSelector}</div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={() => setLibraryOpen(true)}
              aria-label="Open prompt library"
              className={`h-8 px-2.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap ${iconBtnClass}`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Prompts</span>
            </button>

            {(prompt.length > 0 || attachments.length > 0) && (
              <button
                type="button"
                disabled={submitting}
                onClick={clearPrompt}
                aria-label="Clear prompt"
                className={`h-8 px-2 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors disabled:opacity-40 ${iconBtnClass}`}
              >
                <X className="w-3 h-3" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={toggleVoiceInput}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              title={
                speechSupported
                  ? listening
                    ? 'Stop voice input'
                    : 'Voice input'
                  : 'Voice input not supported in this browser'
              }
              className={`h-9 w-9 rounded-full inline-flex items-center justify-center transition-colors disabled:opacity-40 ${
                listening
                  ? 'bg-[#fafafa] text-[#09090b]'
                  : iconBtnClass
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              type="submit"
              disabled={submitting || !prompt.trim()}
              aria-label={mode === 'plan' ? 'Start planning prompt' : 'Send prompt to build'}
              className={`h-9 w-9 rounded-full inline-flex items-center justify-center transition-all disabled:opacity-30 disabled:cursor-not-allowed shrink-0 ${
                adaptive
                  ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] hover:opacity-90'
                  : 'bg-[#fafafa] text-[#09090b] hover:bg-zinc-200'
              }`}
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowUp className="w-4 h-4 stroke-[2.4]" />
              )}
            </button>
          </div>
        </div>

        </form>

        {slashOpen && (
          <div
            role="listbox"
            aria-label="Slash commands"
            className={`absolute left-0 right-0 sm:right-auto sm:w-80 top-full mt-2 z-50 rounded-2xl border p-1.5 max-h-64 overflow-y-auto aigo-pop-in ${menuClass}`}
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
      </div>

      {/* Suggestion Chips + Subtle Keyboard Hint */}
      <div className="space-y-2.5">
        <div
          role="group"
          aria-label="Suggested prompt categories"
          className="flex flex-wrap items-center justify-center gap-1.5"
        >
          {suggestions.map((cat) => (
            <button
              key={cat.label}
              type="button"
              onClick={() => insertCategoryPrompt(cat.prompt)}
              className={`h-8 px-3 rounded-full border text-xs font-medium transition-colors whitespace-nowrap ${
                adaptive
                  ? 'border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-[#141417]/80 text-zinc-700 dark:text-zinc-300 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:border-zinc-400 dark:hover:border-zinc-600'
                  : 'border-white/[0.1] bg-[#141417]/75 text-zinc-300 hover:text-[#fafafa] hover:border-white/[0.25] hover:bg-white/[0.08]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 text-center">
          <span>
            Type <kbd className="font-mono text-[10px] px-1 py-0.5 rounded border border-zinc-300 dark:border-zinc-800">/</kbd> for commands · Enter to launch in {mode === 'plan' ? 'Plan' : 'Build'} mode
          </span>
          {footerMeta}
        </div>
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
