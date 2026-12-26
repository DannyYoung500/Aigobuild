import { useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Cpu,
  Globe,
  Layers,
  ShoppingBag,
  Store,
  Wrench,
} from 'lucide-react';
import templateAnalyticsImg from '../assets/images/template_analytics_mono_1798229342857.jpg';
import templateCommerceImg from '../assets/images/template_commerce_mono_1798229343221.jpg';
import templateSaasImg from '../assets/images/template_saas_mono_1798229344716.jpg';
import type { Project, ProjectType } from '../types';
import {
  inferProjectType,
  isValidProjectIconUrl,
} from '../utils/projectIdentity';

const TEMPLATE_PREVIEW_MAP: Record<string, string> = {
  'monolith-saas': templateSaasImg,
  'ledger-analytics': templateAnalyticsImg,
  'kanso-store': templateCommerceImg,
};

const TYPE_ICON: Record<ProjectType, typeof Globe> = {
  web: Globe,
  saas: Layers,
  dashboard: BarChart3,
  commerce: ShoppingBag,
  marketplace: Store,
  ai: Cpu,
  tool: Wrench,
  portfolio: Briefcase,
};

const TYPE_GLYPH_STYLE: Record<ProjectType, string> = {
  web: 'bg-zinc-900 dark:bg-zinc-800/90 text-zinc-100',
  saas: 'bg-zinc-800 dark:bg-zinc-900 text-zinc-100',
  dashboard: 'bg-zinc-950 dark:bg-zinc-800 text-zinc-200',
  commerce: 'bg-zinc-900 dark:bg-zinc-900 text-zinc-100',
  marketplace: 'bg-zinc-800 dark:bg-zinc-800/80 text-zinc-100',
  ai: 'bg-[#09090b] dark:bg-zinc-900 text-white',
  tool: 'bg-zinc-900 dark:bg-zinc-800 text-zinc-200',
  portfolio: 'bg-zinc-800 dark:bg-zinc-900 text-zinc-200',
};

export function ProjectThumbnail({
  project,
  size = 'md',
  className = '',
}: {
  project: Pick<Project, 'name' | 'description' | 'templateId' | 'iconUrl' | 'latestScreenshotUrl' | 'projectType'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [shotFailed, setShotFailed] = useState(false);
  const [customFailed, setCustomFailed] = useState(false);
  const [tplFailed, setTplFailed] = useState(false);

  const dims =
    size === 'xs'
      ? 'w-7 h-7 rounded-lg'
      : size === 'sm'
        ? 'w-10 h-10 rounded-xl'
        : size === 'lg'
          ? 'w-16 h-16 rounded-2xl'
          : 'w-14 h-14 rounded-2xl';

  const iconSize =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
        ? 'w-4 h-4'
        : size === 'lg'
          ? 'w-7 h-7'
          : 'w-5 h-5';

  // Priority 1: Real captured app screenshot thumbnail
  const safeShot =
    !shotFailed && project.latestScreenshotUrl && /^(https?:\/\/|data:image\/(?:png|jpeg|webp);base64,)/i.test(project.latestScreenshotUrl)
      ? project.latestScreenshotUrl
      : null;
  if (safeShot) {
    return (
      <div
        className={`${dims} overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950 shrink-0 ${className}`}
      >
        <img
          src={safeShot}
          alt={`${project.name} live preview thumbnail`}
          referrerPolicy="no-referrer"
          onError={() => setShotFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  // Priority 2: Project custom logo / generated app icon / favicon
  const safeCustomIcon = !customFailed && isValidProjectIconUrl(project.iconUrl) ? project.iconUrl! : null;
  if (safeCustomIcon) {
    return (
      <div
        className={`${dims} overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 shrink-0 ${className}`}
      >
        <img
          src={safeCustomIcon}
          alt={`${project.name} icon`}
          onError={() => setCustomFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // Priority 3: Project template / preview screenshot thumbnail
  const tplImg = !tplFailed && project.templateId ? TEMPLATE_PREVIEW_MAP[project.templateId] ?? null : null;
  if (tplImg) {
    return (
      <div
        className={`${dims} overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950 shrink-0 ${className}`}
      >
        <img
          src={tplImg}
          alt={`${project.name} preview`}
          onError={() => setTplFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // Priority 4: Typed monochrome icon badge (never generic folder icon)
  const pType = inferProjectType(project);
  const Icon = TYPE_ICON[pType];
  return (
    <div
      aria-label={`${pType} project`}
      className={`${dims} border border-zinc-300/70 dark:border-zinc-700/80 ${TYPE_GLYPH_STYLE[pType]} flex items-center justify-center shrink-0 relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(255,255,255,0.12),transparent_65%)]"
      />
      <Icon className={`${iconSize} relative z-10`} strokeWidth={1.65} />
    </div>
  );
}
