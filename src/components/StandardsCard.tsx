import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { ProviderLogo } from './ProviderLogo';

export interface EngineeringStandardsResponse {
  updatedYear: number;
  coreWebVitals: Array<{
    metric: string;
    name: string;
    good: string;
    needsWork: string;
    poor: string;
    tip: string;
  }>;
  owaspTop10: Array<{
    code: string;
    title: string;
    check: string;
  }>;
  openApi31: Array<{
    rule: string;
    detail: string;
  }>;
  pwaChecklist: Array<{
    platform: string;
    logo: string;
    detail: string;
  }>;
  groqProductionModels: Array<{
    id: string;
    label: string;
    modelFamily: string;
    contextWindow: number;
    maxCompletionTokens: number | null;
    speedLabel: string | null;
  }>;
  sources: Array<{ label: string; url: string }>;
}

let cachedStandards: EngineeringStandardsResponse | null = null;
let inflightStandards: Promise<EngineeringStandardsResponse | null> | null = null;

function loadStandards(): Promise<EngineeringStandardsResponse | null> {
  if (cachedStandards) return Promise.resolve(cachedStandards);
  if (!inflightStandards) {
    inflightStandards = fetch('/api/standards')
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as EngineeringStandardsResponse;
        cachedStandards = data;
        return data;
      })
      .catch(() => null)
      .finally(() => {
        inflightStandards = null;
      });
  }
  return inflightStandards;
}

export function useEngineeringStandards() {
  const [data, setData] = useState<EngineeringStandardsResponse | null>(cachedStandards);
  useEffect(() => {
    let active = true;
    if (!cachedStandards) {
      void loadStandards().then((res) => {
        if (active && res) setData(res);
      });
    }
    return () => {
      active = false;
    };
  }, []);
  return data;
}

export function StandardsSourceFooter({
  sources,
}: {
  sources: Array<{ label: string; url: string }>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 border-t border-zinc-200 dark:border-zinc-800/80 text-[11px] text-zinc-500">
      <span className="font-medium text-zinc-600 dark:text-zinc-400">Verified references:</span>
      {sources.map((src) => (
        <a
          key={src.url}
          href={src.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
        >
          <span>{src.label}</span>
          <ExternalLink className="w-2.5 h-2.5" />
        </a>
      ))}
    </div>
  );
}

export function WebVitalsReferencePanel() {
  const data = useEngineeringStandards();
  if (!data) return null;
  return (
    <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ProviderLogo providerId="lighthouse" size={28} />
          <div>
            <h2 className="text-sm font-semibold">Core Web Vitals {data.updatedYear} thresholds</h2>
            <p className="text-[11px] text-zinc-500">
              Measured at the 75th percentile (p75) for real users across mobile and desktop.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5">
          <ProviderLogo providerId="vite" size={16} bare />
          <ProviderLogo providerId="vercel" size={16} bare />
          <ProviderLogo providerId="cloudflare" size={16} bare />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {data.coreWebVitals.map((cwv) => (
          <div
            key={cwv.metric}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0d0d10] p-3.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#09090b] dark:text-[#fafafa]">
                {cwv.metric}
              </span>
              <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                Good {cwv.good}
              </span>
            </div>
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{cwv.name}</p>
            <p className="text-[11px] text-zinc-500 leading-relaxed">{cwv.tip}</p>
            <p className="text-[10px] font-mono text-zinc-400">
              Needs work: {cwv.needsWork} · Poor: {cwv.poor}
            </p>
          </div>
        ))}
      </div>
      <StandardsSourceFooter sources={data.sources.filter((s) => s.label.includes('Web Vitals'))} />
    </section>
  );
}

export function OwaspReferencePanel() {
  const data = useEngineeringStandards();
  if (!data) return null;
  return (
    <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ProviderLogo providerId="owasp" size={28} />
          <div>
            <h2 className="text-sm font-semibold">OWASP Top 10 production checklist</h2>
            <p className="text-[11px] text-zinc-500">
              Baseline guardrails built into AigoBuild generation prompts and static audits.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5">
          <ProviderLogo providerId="supabase" size={16} bare />
          <ProviderLogo providerId="cloudflare" size={16} bare />
          <ProviderLogo providerId="sentry" size={16} bare />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {data.owaspTop10.map((item) => (
          <div
            key={item.code}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0d0d10] px-3.5 py-2.5 flex items-start gap-2.5"
          >
            <span className="font-mono text-[10px] font-semibold text-zinc-500 mt-0.5 shrink-0">
              {item.code}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#09090b] dark:text-[#fafafa]">{item.title}</p>
              <p className="text-[11px] text-zinc-500 mt-0.5">{item.check}</p>
            </div>
          </div>
        ))}
      </div>
      <StandardsSourceFooter sources={data.sources.filter((s) => s.label.includes('OWASP'))} />
    </section>
  );
}

export function OpenApiReferencePanel() {
  const data = useEngineeringStandards();
  if (!data) return null;
  return (
    <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ProviderLogo providerId="openapi" size={28} />
          <div>
            <h2 className="text-sm font-semibold">OpenAPI 3.1 &amp; RFC 9457 standards</h2>
            <p className="text-[11px] text-zinc-500">
              Modern REST conventions aligned with JSON Schema 2020-12 and mobile retry safety.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5">
          <ProviderLogo providerId="nodejs" size={16} bare />
          <ProviderLogo providerId="typescript" size={16} bare />
          <ProviderLogo providerId="postgresql" size={16} bare />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {data.openApi31.map((item) => (
          <div
            key={item.rule}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0d0d10] p-3"
          >
            <p className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa]">{item.rule}</p>
            <p className="text-[11px] text-zinc-500 mt-1">{item.detail}</p>
          </div>
        ))}
      </div>
      <StandardsSourceFooter sources={data.sources.filter((s) => s.label.includes('OpenAPI'))} />
    </section>
  );
}

export function PwaPlatformReferencePanel() {
  const data = useEngineeringStandards();
  if (!data) return null;
  return (
    <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 space-y-3">
      <h2 className="text-sm font-semibold">iOS &amp; Android install requirements</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {data.pwaChecklist.map((item) => (
          <div
            key={item.platform}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0d0d10] p-3.5 flex items-start gap-3"
          >
            <ProviderLogo providerId={item.logo} size={28} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa]">{item.platform}</p>
              <p className="text-[11px] text-zinc-500 mt-0.5 leading-relaxed">{item.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function GroqProductionModelsPanel() {
  const data = useEngineeringStandards();
  if (!data || data.groqProductionModels.length === 0) return null;
  return (
    <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <ProviderLogo providerId="groq" size={28} />
          <div>
            <h2 className="text-sm font-semibold">Auto router production models (Groq)</h2>
            <p className="text-[11px] text-zinc-500">
              Published context windows, max completions, and throughput from Groq docs.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5">
          <ProviderLogo providerId="llama" size={16} bare />
          <ProviderLogo providerId="openai" size={16} bare />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {data.groqProductionModels.map((m) => (
          <div
            key={m.id}
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0d0d10] p-3.5 space-y-2"
          >
            <div className="flex items-center gap-2">
              <ProviderLogo providerId={m.modelFamily} size={18} bare />
              <span className="text-xs font-semibold truncate text-[#09090b] dark:text-[#fafafa]">
                {m.label}
              </span>
            </div>
            <p className="font-mono text-[10px] text-zinc-500 truncate">{m.id}</p>
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-1 border-t border-zinc-200/70 dark:border-zinc-800">
              <span className="text-zinc-500">{Math.round(m.contextWindow / 1024)}k ctx</span>
              {m.speedLabel && (
                <span className="text-zinc-700 dark:text-zinc-300">{m.speedLabel}</span>
              )}
            </div>
          </div>
        ))}
      </div>
      <StandardsSourceFooter sources={data.sources.filter((s) => s.label.includes('Groq'))} />
    </section>
  );
}
