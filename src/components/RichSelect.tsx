import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  Search,
  SlidersHorizontal,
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
  const wrapRef = useRef<HTMLDivElement | null>(null);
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

  useEffect(() => {
    if (!open) return;
    if (searchable) {
      window.requestAnimationFrame(() => searchRef.current?.focus());
    }
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, searchable]);

  const heightCls =
    size === 'xs'
      ? 'h-8 px-2.5 text-[11px] rounded-lg gap-1.5'
      : size === 'md'
      ? 'h-10 px-3 text-xs rounded-xl gap-2'
      : 'h-9 px-3 text-xs rounded-lg gap-2';

  const posCls = `${align === 'right' ? 'right-0' : 'left-0'} ${
    direction === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
  }`;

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
    <div ref={wrapRef} className="relative min-w-0">
      <button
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

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute ${posCls} z-50 min-w-[230px] w-full max-w-[340px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141418] text-[#09090b] dark:text-[#fafafa] shadow-2xl p-1.5 space-y-1 ${menuClassName}`}
        >
          {searchable && (
            <div className="relative px-1 pb-1">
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

          <div className="max-h-64 overflow-y-auto space-y-0.5">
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
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug line-clamp-1">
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
        </div>
      )}
    </div>
  );
}

const PROVIDER_META: Record<
  AiProvider,
  { label: string; tagline: string }
> = {
  gemini: {
    label: 'Google Gemini',
    tagline: 'Fast multimodal builds & previews',
  },
  openai: {
    label: 'OpenAI GPT',
    tagline: 'Structured code & full-stack apps',
  },
  anthropic: {
    label: 'Anthropic Claude',
    tagline: 'Complex refactors & UI precision',
  },
};

export function ProviderModelSelector({
  value,
  onChange,
  providers = [],
  size = 'xs',
  direction = 'up',
  align = 'left',
  compactLabel = true,
  ariaLabel = 'AI model provider',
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
  id?: string;
}) {
  const options: RichSelectOption<AiProvider>[] = (
    ['gemini', 'openai', 'anthropic'] as AiProvider[]
  ).map((pid) => {
    const info = providers.find((p) => p.id === pid);
    const meta = PROVIDER_META[pid];
    const configured = info ? info.configured : undefined;
    return {
      value: pid,
      label: compactLabel
        ? pid === 'gemini'
          ? 'Gemini'
          : pid === 'openai'
          ? 'OpenAI'
          : 'Claude'
        : meta.label,
      description: meta.tagline,
      logoId: pid,
      badge: configured === false ? 'Key req.' : configured === true ? 'Ready' : undefined,
      statusDot: configured === true ? 'online' : configured === false ? 'offline' : undefined,
    };
  });

  return (
    <div className="inline-block shrink-0">
      <RichSelect
        id={id}
        value={value}
        onChange={onChange}
        options={options}
        ariaLabel={ariaLabel}
        size={size}
        direction={direction}
        align={align}
        menuClassName="w-64"
      />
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
  const initials = name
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
