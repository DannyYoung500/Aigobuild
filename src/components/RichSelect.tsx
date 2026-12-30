import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Brain,
  Check,
  ChevronDown,
  Lock,
  Search,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { AiProvider, ReasoningLevel } from '../types';
import type { AiProviderStatus } from '../services/aiClient';
import { BrandMark } from './BrandMark';
import { ProviderLogo } from './ProviderLogo';

export interface RichSelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  logoId?: string;
  icon?: ReactNode;
  badge?: string;
  statusDot?: 'online' | 'offline' | 'muted';
  disabled?: boolean;
}

interface RichSelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: RichSelectOption<T>[];
  placeholder?: string;
  ariaLabel: string;
  id?: string;
  searchable?: boolean;
  disabled?: boolean;
  align?: 'left' | 'right';
  direction?: 'up' | 'down';
  size?: 'xs' | 'sm' | 'md';
  triggerClassName?: string;
  menuClassName?: string;
  fallbackLogo?: ReactNode;
}

const VIEWPORT_PAD = 12;
const MENU_GAP = 8;

function computeSmartMenuStyle(input: {
  trigger: HTMLElement | null;
  preferredDirection: 'up' | 'down';
  align: 'left' | 'right';
  desiredWidth: number;
  minWidth?: number;
  anchorComposer?: boolean;
}): CSSProperties {
  if (typeof window === 'undefined' || !input.trigger) {
    return { position: 'fixed', top: 16, left: 16, width: input.desiredWidth, maxHeight: 360, zIndex: 9999 };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const tRect = input.trigger.getBoundingClientRect();
  const composerEl = input.anchorComposer
    ? (input.trigger.closest('[data-composer-root]') as HTMLElement | null) ??
      (input.trigger.closest('form') as HTMLElement | null)
    : null;
  const cRect = composerEl ? composerEl.getBoundingClientRect() : null;

  const isNarrow = vw < 640;
  const width = Math.max(
    Math.min(input.minWidth ?? 220, vw - VIEWPORT_PAD * 2),
    Math.min(isNarrow ? vw - VIEWPORT_PAD * 2 : input.desiredWidth, vw - VIEWPORT_PAD * 2)
  );

  // Measure space above/below. When inside a composer, anchor outside the composer edge so textarea never gets covered.
  const topAnchorEdge = cRect ? cRect.top : tRect.top;
  const bottomAnchorEdge = cRect ? cRect.bottom : tRect.bottom;
  const spaceAbove = topAnchorEdge - VIEWPORT_PAD - MENU_GAP;
  const spaceBelow = vh - bottomAnchorEdge - VIEWPORT_PAD - MENU_GAP;

  let openUp: boolean;
  if (input.preferredDirection === 'up') {
    openUp = spaceAbove >= 220 || spaceAbove >= spaceBelow;
  } else {
    openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
  }

  let left: number;
  if (isNarrow && composerEl && cRect) {
    left = Math.max(VIEWPORT_PAD, Math.min(vw - width - VIEWPORT_PAD, cRect.left));
  } else if (input.align === 'right') {
    left = tRect.right - width;
  } else {
    left = cRect && input.anchorComposer && vw < 768 ? cRect.left : tRect.left;
  }
  left = Math.max(VIEWPORT_PAD, Math.min(vw - width - VIEWPORT_PAD, Math.round(left)));

  const availHeight = Math.max(180, Math.min(440, Math.floor(openUp ? spaceAbove : spaceBelow)));

  if (openUp) {
    return {
      position: 'fixed',
      left,
      bottom: Math.max(VIEWPORT_PAD, Math.round(vh - topAnchorEdge + MENU_GAP)),
      width: Math.round(width),
      maxHeight: availHeight,
      zIndex: 9999,
    };
  }
  return {
    position: 'fixed',
    left,
    top: Math.max(VIEWPORT_PAD, Math.round(bottomAnchorEdge + MENU_GAP)),
    width: Math.round(width),
    maxHeight: availHeight,
    zIndex: 9999,
  };
}

export function RichSelect<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = 'Select option',
  ariaLabel,
  id,
  searchable = false,
  disabled = false,
  align = 'left',
  direction = 'down',
  size = 'sm',
  triggerClassName = '',
  menuClassName = '',
  fallbackLogo,
}: RichSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.description?.toLowerCase().includes(q) ?? false) ||
        (o.badge?.toLowerCase().includes(q) ?? false)
    );
  }, [options, query]);

  const reposition = useCallback(() => {
    if (!triggerRef.current) return;
    const tWidth = Math.round(triggerRef.current.getBoundingClientRect().width);
    const inComposer = Boolean(triggerRef.current.closest('[data-composer-root]'));
    setMenuStyle(
      computeSmartMenuStyle({
        trigger: triggerRef.current,
        preferredDirection: direction,
        align,
        desiredWidth: Math.max(240, Math.min(340, tWidth)),
        minWidth: 220,
        anchorComposer: inComposer && direction === 'up',
      })
    );
  }, [align, direction]);

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
  }, [open, reposition]);

  useEffect(() => {
    if (!open) return;
    if (searchable) {
      window.requestAnimationFrame(() => searchRef.current?.focus());
    }
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
      setQuery('');
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    const onReposition = () => reposition();

    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, searchable, reposition]);

  const heightCls =
    size === 'xs'
      ? 'h-8 px-2.5 text-[11px] rounded-lg gap-1.5'
      : size === 'md'
      ? 'h-10 px-3 text-xs rounded-xl gap-2'
      : 'h-9 px-3 text-xs rounded-lg gap-2';

  const renderLead = (opt: RichSelectOption<T> | null, iconSize = 14) => {
    if (opt?.icon) return <span className="shrink-0 inline-flex items-center">{opt.icon}</span>;
    if (opt?.logoId) {
      return (
        <span className="relative shrink-0 inline-flex items-center">
          <ProviderLogo providerId={opt.logoId} size={iconSize} bare />
          {opt.statusDot && (
            <span
              className={`w-1.5 h-1.5 rounded-full ring-1 ring-white dark:ring-[#141418] absolute -top-0.5 -right-0.5 ${
                opt.statusDot === 'online'
                  ? 'bg-emerald-500'
                  : opt.statusDot === 'offline'
                  ? 'bg-zinc-400'
                  : 'bg-zinc-500/60'
              }`}
            />
          )}
        </span>
      );
    }
    if (fallbackLogo) return <span className="shrink-0 inline-flex items-center">{fallbackLogo}</span>;
    return null;
  };

  return (
    <div className="relative min-w-0">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => !prev);
          setQuery('');
        }}
        className={`w-full inline-flex items-center justify-between border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] text-[#09090b] dark:text-[#fafafa] font-medium hover:border-zinc-400 dark:hover:border-zinc-600 focus:outline-none focus:border-zinc-500 dark:focus:border-zinc-400 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${heightCls} ${triggerClassName}`}
      >
        <span className="inline-flex items-center gap-2 min-w-0 truncate">
          {renderLead(selected, size === 'xs' ? 13 : 15)}
          <span className={`truncate ${selected ? '' : 'text-zinc-500'}`}>
            {selected?.label ?? placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={menuStyle}
            className={`flex flex-col rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] text-[#09090b] dark:text-[#fafafa] shadow-2xl p-1.5 space-y-1 ${menuClassName}`}
          >
            {searchable && (
              <div className="relative px-1 pb-1 shrink-0">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter..."
                  className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] text-xs outline-none focus:border-zinc-400 dark:focus:border-zinc-600 placeholder:text-zinc-400"
                />
              </div>
            )}

            <div className="overflow-y-auto space-y-0.5 min-h-0 flex-1">
              {filtered.length === 0 ? (
                <p className="px-3 py-4 text-center text-[11px] text-zinc-500">No matches</p>
              ) : (
                filtered.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-zinc-100 dark:bg-white/[0.1] text-[#09090b] dark:text-[#fafafa]'
                          : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="inline-flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 shrink-0">{renderLead(opt, 16)}</span>
                        <span className="min-w-0 flex flex-col">
                          <span className="text-xs font-medium inline-flex items-center gap-1.5 truncate">
                            <span className="truncate">{opt.label}</span>
                            {opt.badge && (
                              <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 shrink-0">
                                {opt.badge}
                              </span>
                            )}
                          </span>
                          {opt.description && (
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug line-clamp-2">
                              {opt.description}
                            </span>
                          )}
                        </span>
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#09090b] dark:text-[#fafafa] shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

const DEFAULT_PAID_MODELS: Array<{
  id: Exclude<AiProvider, 'auto'>;
  label: string;
  fullLabel: string;
  tagline: string;
  tier: 'standard' | 'advanced';
  creditHint: number;
}> = [
  {
    id: 'gemini',
    label: 'Gemini',
    fullLabel: 'Google Gemini',
    tagline: 'Fast multimodal builds & live previews',
    tier: 'standard',
    creditHint: 1,
  },
  {
    id: 'openai',
    label: 'GPT-4o mini',
    fullLabel: 'OpenAI GPT-4o mini',
    tagline: 'Structured code & full-stack edits',
    tier: 'standard',
    creditHint: 1,
  },
  {
    id: 'anthropic',
    label: 'Claude 3.5 Sonnet',
    fullLabel: 'Anthropic Claude 3.5 Sonnet',
    tagline: 'Complex refactors & polished UI craft',
    tier: 'advanced',
    creditHint: 2,
  },
];

/**
 * Shared two-category AI model selector rendered via viewport-safe portal.
 * - Anchors outside [data-composer-root] when opening above so it NEVER overlaps the textarea.
 * - Category 1: FREE — Auto (server-side Groq free-model router, zero paid fallback).
 * - Category 2: PAID — Individual premium models with plan lock/upgrade states and credit costs.
 */
export function ProviderModelSelector({
  value,
  onChange,
  providers = [],
  size = 'xs',
  direction = 'up',
  align = 'left',
  compactLabel = true,
  ariaLabel = 'AI model selector',
  mode = 'chat',
  onUpgradeClick,
  id,
}: {
  value: AiProvider;
  onChange: (provider: AiProvider) => void;
  providers?: AiProviderStatus[];
  size?: 'xs' | 'sm' | 'md';
  direction?: 'up' | 'down';
  align?: 'left' | 'right';
  compactLabel?: boolean;
  ariaLabel?: string;
  mode?: 'chat' | 'plan' | 'build';
  onUpgradeClick?: () => void;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const autoInfo = providers.find((p) => p.id === 'auto');
  const paidItems = DEFAULT_PAID_MODELS.map((spec) => {
    const info = providers.find((p) => p.id === spec.id);
    const configured = info ? info.configured : undefined;
    const allowed = info?.allowed ?? true;
    const credits =
      mode === 'build'
        ? info?.creditsPerBuild ?? spec.creditHint
        : info?.creditsPerChat ?? spec.creditHint;
    return {
      ...spec,
      modelId: info?.model,
      fullLabel: info?.name || spec.fullLabel,
      description: info?.description || spec.tagline,
      configured,
      allowed,
      lockReason: info?.lockReason ?? null,
      credits,
    };
  });

  const activePaid = paidItems.find((p) => p.id === value);
  const triggerLabel =
    value === 'auto'
      ? 'Auto'
      : compactLabel
      ? activePaid?.label || (value === 'anthropic' ? 'Claude' : value === 'openai' ? 'OpenAI' : 'Gemini')
      : activePaid?.fullLabel || value;

  const triggerLogoId = value === 'auto' ? 'auto' : value;
  const triggerOnline =
    value === 'auto' ? autoInfo?.configured : activePaid?.configured;

  const reposition = useCallback(() => {
    if (!triggerRef.current) return;
    setMenuStyle(
      computeSmartMenuStyle({
        trigger: triggerRef.current,
        preferredDirection: direction,
        align,
        desiredWidth: 348,
        minWidth: 260,
        anchorComposer: true,
      })
    );
  }, [align, direction]);

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
  }, [open, reposition]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReposition = () => reposition();

    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, reposition]);

  const heightCls =
    size === 'xs'
      ? 'h-8 px-2.5 text-[11px] rounded-lg gap-1.5'
      : size === 'md'
      ? 'h-10 px-3 text-xs rounded-xl gap-2'
      : 'h-9 px-3 text-xs rounded-lg gap-2';

  const autoReady = autoInfo?.configured;
  const poolCount = autoInfo?.availablePoolCount ?? 0;

  return (
    <div className="inline-block shrink-0">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center justify-between border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111115] text-[#09090b] dark:text-[#fafafa] font-medium hover:border-zinc-400 dark:hover:border-zinc-600 focus:outline-none focus:border-violet-500 transition-colors ${heightCls}`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <span className="relative shrink-0 inline-flex items-center">
            <ProviderLogo providerId={triggerLogoId} size={size === 'xs' ? 14 : 15} bare />
            {triggerOnline !== undefined && (
              <span
                className={`w-1.5 h-1.5 rounded-full ring-1 ring-white dark:ring-[#111115] absolute -top-0.5 -right-0.5 ${
                  triggerOnline ? 'bg-emerald-500' : 'bg-zinc-400'
                }`}
              />
            )}
          </span>
          <span className="truncate">{triggerLabel}</span>
          {value === 'auto' && (
            <span className="hidden sm:inline text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
              Free
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={menuStyle}
            className="flex flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] text-[#09090b] dark:text-[#fafafa] shadow-[0_24px_64px_-12px_rgba(0,0,0,0.45)] dark:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.92)] overflow-hidden"
          >
            <div className="overflow-y-auto p-2 space-y-2.5 flex-1 min-h-0">
              {/* SECTION 1: FREE — AUTO */}
              <div className="space-y-1">
                <div className="flex items-center justify-between px-2 pt-0.5">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-semibold">
                    Free
                  </span>
                  <span className="text-[10px] text-zinc-500">No paid fallback</span>
                </div>

                <button
                  type="button"
                  role="option"
                  aria-selected={value === 'auto'}
                  onClick={() => {
                    onChange('auto');
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2.5 rounded-xl text-left flex items-start justify-between gap-3 transition-colors border ${
                    value === 'auto'
                      ? 'bg-zinc-100 dark:bg-white/[0.08] border-zinc-300 dark:border-zinc-700'
                      : 'border-transparent hover:bg-zinc-100/80 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="inline-flex items-start gap-2.5 min-w-0">
                    <span className="mt-0.5 shrink-0 inline-flex items-center gap-1">
                      <ProviderLogo providerId="auto" size={18} bare />
                    </span>
                    <span className="min-w-0 flex flex-col gap-0.5">
                      <span className="text-xs font-semibold flex flex-wrap items-center gap-1.5">
                        <span>Auto</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                          0 cr
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                          <ProviderLogo providerId="groq" size={12} bare />
                          Groq
                        </span>
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                        {autoReady === true
                          ? `Automatically routes across ${poolCount || 4} free Groq models.`
                          : autoReady === false
                          ? 'Groq key required on server. Never routes to paid models.'
                          : 'Automatically picks the best available free model.'}
                      </span>
                    </span>
                  </span>
                  <span className="mt-0.5 shrink-0 inline-flex items-center gap-1.5">
                    {value === 'auto' && <Check className="w-4 h-4 text-[#09090b] dark:text-[#fafafa]" />}
                  </span>
                </button>
              </div>

              <div className="border-t border-zinc-200 dark:border-zinc-800/80" />

              {/* SECTION 2: PAID — INDIVIDUAL MODELS */}
              <div className="space-y-1">
                <div className="flex items-center justify-between px-2 pt-0.5">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-violet-600 dark:text-violet-400 font-semibold">
                    Paid · Individual models
                  </span>
                  <span className="text-[10px] text-zinc-500">
                    {mode === 'build' ? 'Per build' : 'Per response'}
                  </span>
                </div>

                {paidItems.map((item) => {
                  const isSelected = value === item.id;
                  const isLocked = !item.allowed;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        if (isLocked) {
                          setOpen(false);
                          onUpgradeClick?.();
                          return;
                        }
                        onChange(item.id);
                        setOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl text-left flex items-start justify-between gap-3 transition-colors border ${
                        isSelected
                          ? 'bg-zinc-100 dark:bg-white/[0.08] border-zinc-300 dark:border-zinc-700'
                          : isLocked
                          ? 'border-transparent hover:bg-violet-500/[0.06] opacity-80'
                          : 'border-transparent hover:bg-zinc-100/80 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="inline-flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 relative shrink-0">
                          <ProviderLogo providerId={item.id} size={18} bare />
                          {item.configured !== undefined && !isLocked && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ring-1 ring-white dark:ring-[#141418] absolute -top-0.5 -right-0.5 ${
                                item.configured ? 'bg-emerald-500' : 'bg-zinc-400'
                              }`}
                            />
                          )}
                        </span>
                        <span className="min-w-0 flex flex-col gap-0.5">
                          <span className="text-xs font-semibold flex flex-wrap items-center gap-1.5">
                            <span className="truncate">{item.fullLabel}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                              {item.credits} cr
                            </span>
                            {isLocked ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-violet-600 dark:text-violet-400">
                                <Lock className="w-2.5 h-2.5" />
                                Upgrade
                              </span>
                            ) : item.configured === false ? (
                              <span className="text-[10px] font-mono text-zinc-400">Key req.</span>
                            ) : item.tier === 'advanced' ? (
                              <span className="text-[10px] font-mono text-violet-600 dark:text-violet-300">Pro</span>
                            ) : null}
                          </span>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                            {isLocked && item.lockReason ? item.lockReason : item.description}
                          </span>
                        </span>
                      </span>
                      <span className="mt-0.5 shrink-0">
                        {isLocked ? (
                          <Lock className="w-3.5 h-3.5 text-violet-500" />
                        ) : isSelected ? (
                          <Check className="w-4 h-4 text-[#09090b] dark:text-[#fafafa]" />
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {onUpgradeClick && (
              <div className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#0f0f13] px-3 py-2 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] text-zinc-500 inline-flex items-center gap-1.5 truncate">
                  <Sparkles className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                  <span className="truncate">Compare model access &amp; credits</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onUpgradeClick();
                  }}
                  className="text-[11px] font-semibold text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap shrink-0"
                >
                  View plans
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

const REASONING_OPTIONS: RichSelectOption<ReasoningLevel>[] = [
  {
    value: 'low',
    label: 'Fast',
    description: 'Rapid edits & quick replies',
    icon: <Zap className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-300" />,
  },
  {
    value: 'medium',
    label: 'Balanced',
    description: 'Default quality & speed',
    icon: <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-300" />,
  },
  {
    value: 'high',
    label: 'Deep',
    description: 'Thorough planning & complex logic',
    icon: <Brain className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-300" />,
  },
];

export function ReasoningDepthSelector({
  value,
  onChange,
  size = 'xs',
  direction = 'up',
  align = 'left',
  ariaLabel = 'Reasoning depth',
  id,
}: {
  value: ReasoningLevel;
  onChange: (level: ReasoningLevel) => void;
  size?: 'xs' | 'sm' | 'md';
  direction?: 'up' | 'down';
  align?: 'left' | 'right';
  ariaLabel?: string;
  id?: string;
}) {
  return (
    <div className="inline-block shrink-0">
      <RichSelect
        id={id}
        value={value}
        onChange={onChange}
        options={REASONING_OPTIONS}
        ariaLabel={ariaLabel}
        size={size}
        direction={direction}
        align={align}
        menuClassName="w-60"
      />
    </div>
  );
}

export function ProjectBrandIcon({
  iconUrl,
  name,
  size = 16,
}: {
  iconUrl?: string | null;
  name?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  if (iconUrl && /^https?:\/\//i.test(iconUrl) && !failed) {
    return (
      <img
        src={iconUrl}
        alt=""
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className="rounded-[4px] object-cover shrink-0 border border-zinc-200 dark:border-zinc-700"
        style={{ width: size, height: size }}
      />
    );
  }
  if (!name) return <BrandMark size={Math.max(12, size - 2)} />;
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'AB';
  return (
    <span
      className="rounded-[4px] bg-zinc-200 dark:bg-zinc-800 text-[#09090b] dark:text-[#fafafa] font-mono text-[9px] font-semibold inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      {initials}
    </span>
  );
}
