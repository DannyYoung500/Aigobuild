import { useState, type ReactNode } from 'react';
import { BrandMark } from './BrandMark';
import { displayBrandLabel, ProviderLogo } from './ProviderLogo';

interface PageMediaBannerProps {
  imageSrc: string;
  imageAlt: string;
  eyebrow: string;
  title: string;
  description: string;
  logos?: readonly string[];
  actions?: ReactNode;
  compact?: boolean;
  tone?: 'auto' | 'dark';
}

/**
 * Reusable editorial card banner with a real architectural photo,
 * safe CSS fallback if media fails to load, and real provider/stack logos.
 */
export function PageMediaBanner({
  imageSrc,
  imageAlt,
  eyebrow,
  title,
  description,
  logos = [],
  actions,
  compact = false,
  tone = 'auto',
}: PageMediaBannerProps) {
  const [failed, setFailed] = useState(false);
  const isDark = tone === 'dark';

  return (
    <section
      className={`relative overflow-hidden rounded-2xl border grid md:grid-cols-12 items-stretch ${
        isDark
          ? 'border-zinc-800 bg-[#0f0f12]'
          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0f0f12]'
      }`}
    >
      <div
        className={`md:col-span-7 lg:col-span-8 flex flex-col justify-between gap-4 ${
          compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
        }`}
      >
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <BrandMark size={14} />
            <span>{eyebrow}</span>
          </div>
          <h2
            className={`font-display font-semibold tracking-[-0.03em] leading-[1.12] text-balance ${
              isDark ? 'text-[#fafafa]' : 'text-[#09090b] dark:text-[#fafafa]'
            } ${compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'}`}
          >
            {title}
          </h2>
          <p className={`text-sm leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600 dark:text-zinc-400'}`}>
            {description}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          {logos.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
              {logos.map((logoId) => (
                <span
                  key={logoId}
                  title={displayBrandLabel(logoId)}
                  className={`inline-flex items-center gap-1.5 text-[11px] ${
                    isDark ? 'text-zinc-400' : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  <ProviderLogo providerId={logoId} size={14} bare />
                  <span className="hidden sm:inline">{displayBrandLabel(logoId)}</span>
                </span>
              ))}
            </div>
          )}
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      </div>

      <div
        className={`md:col-span-5 lg:col-span-4 relative overflow-hidden border-t md:border-t-0 md:border-l ${
          isDark
            ? 'border-zinc-800 bg-[#141418]'
            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#141418]'
        } ${compact ? 'min-h-[140px] md:min-h-[160px]' : 'min-h-[180px] md:min-h-[220px]'}`}
      >
        {!failed ? (
          <>
            <img
              src={imageSrc}
              alt={imageAlt}
              referrerPolicy="no-referrer"
              loading="eager"
              onError={() => setFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500"
            />
            <div
              aria-hidden="true"
              className={`absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r ${
                isDark
                  ? 'from-[#0f0f12]/70 via-[#0f0f12]/15 to-transparent'
                  : 'from-white/55 via-transparent to-transparent dark:from-[#0f0f12]/70 dark:via-[#0f0f12]/15 dark:to-transparent'
              }`}
            />
          </>
        ) : (
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br text-zinc-400 ${
              isDark
                ? 'from-[#1b1b22] to-[#0f0f12]'
                : 'from-zinc-200 to-zinc-100 dark:from-[#1b1b22] dark:to-[#0f0f12]'
            }`}
          >
            <BrandMark size={26} />
            <span className="text-[11px] font-medium">{eyebrow}</span>
          </div>
        )}
      </div>
    </section>
  );
}

interface StudioCardCoverProps {
  imageSrc: string;
  imageAlt: string;
  logos?: readonly string[];
  aspectClass?: string;
}

/**
 * Clean card photo header with subtle contrast scrim and bottom-aligned real logos.
 */
export function StudioCardCover({
  imageSrc,
  imageAlt,
  logos = [],
  aspectClass = 'aspect-[16/10]',
}: StudioCardCoverProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative w-full overflow-hidden border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#141418] ${aspectClass}`}
    >
      {!failed ? (
        <img
          src={imageSrc}
          alt={imageAlt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-200 to-zinc-100 dark:from-[#1b1b22] dark:to-[#0f0f12]">
          <BrandMark size={24} />
        </div>
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent"
      />
      {logos.length > 0 && (
        <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
          {logos.map((logoId) => (
            <span
              key={logoId}
              title={displayBrandLabel(logoId)}
              className="w-7 h-7 rounded-lg border border-white/15 bg-black/55 backdrop-blur-md inline-flex items-center justify-center"
            >
              <ProviderLogo providerId={logoId} size={14} bare />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
