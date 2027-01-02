import { useMemo, useState } from 'react';
import { ExternalLink, Globe2 } from 'lucide-react';
import type { WebSearchSource } from '../services/aiClient';

interface WebSearchSourcesProps {
  sources: WebSearchSource[];
}

function SourceFavicon({ source }: { source: WebSearchSource }) {
  const [failed, setFailed] = useState(false);
  const origin = useMemo(() => {
    try { return new URL(source.url).origin; } catch { return ''; }
  }, [source.url]);
  const faviconUrl = origin
    ? `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(origin)}&sz=64`
    : '';

  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
      {faviconUrl && !failed ? (
        <img
          src={faviconUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-6 w-6 object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-100 text-[11px] font-semibold uppercase text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
          {source.domain.slice(0, 1) || <Globe2 className="h-3.5 w-3.5" />}
        </span>
      )}
    </span>
  );
}

export function WebSearchSources({ sources }: WebSearchSourcesProps) {
  if (sources.length === 0) return null;

  return (
    <section className="mt-3 space-y-2" aria-label="Web search sources">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
          <Globe2 className="h-3.5 w-3.5 text-violet-500" />
          Sources
        </div>
        <span className="text-[10px] text-zinc-400 dark:text-zinc-500">{sources.length} {sources.length === 1 ? 'website' : 'websites'}</span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {sources.map((source) => (
          <a
            key={source.url}
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex min-w-0 items-start gap-3 rounded-xl border border-zinc-200 bg-white/80 p-3 transition-colors hover:border-violet-300 hover:bg-violet-50/50 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-violet-500/40 dark:hover:bg-violet-500/5"
          >
            <SourceFavicon source={source} />
            <span className="min-w-0 flex-1">
              <span className="mb-1 flex min-w-0 items-center gap-1.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                <span className="truncate">{source.domain}</span>
                <ExternalLink className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
              </span>
              <span className="block line-clamp-2 text-xs font-semibold leading-4 text-zinc-800 dark:text-zinc-100">{source.title}</span>
              {source.snippet && <span className="mt-1.5 line-clamp-2 block text-[11px] leading-4 text-zinc-500 dark:text-zinc-400">{source.snippet}</span>}
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}
