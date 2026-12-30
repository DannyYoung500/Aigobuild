import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Code2,
  Eye,
  FolderKanban,
  LayoutGrid,
  MonitorSmartphone,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  X,
  Menu,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { HeroPromptComposer } from '../components/HeroPromptComposer';
import { ProviderLogo } from '../components/ProviderLogo';
import {
  InteractiveWorkflowSection,
  LandingFaqSection,
} from '../components/LandingInteractiveSections';
import { ScrollReveal } from '../components/ScrollReveal';
import { SiteFooter } from '../components/SiteFooter';
import { PageMediaBanner, StudioCardCover } from '../components/PageMediaBanner';
import { GroqProductionModelsPanel } from '../components/StandardsCard';
import { TemplatePreviewModal } from '../components/TemplatePreviewModal';
import { TemplateVisual } from '../components/TemplateVisual';
import { useApp } from '../context/AppContext';
import { listPublishedTemplates } from '../services/templatesService';
import type { AiMode, PromptAttachment, RoutePath, TemplateItem } from '../types';
import { APP_BLUEPRINTS, PLATFORM_BRAND_ECOSYSTEM } from '../utils/appBlueprints';
import aiRouterImg from '../assets/images/ai_router_monolith_1798626020667.jpg';
import buildBusinessImg from '../assets/images/build_business_mono_1798392392048.jpg';
import buildPortalsImg from '../assets/images/build_portals_mono_1798392392623.jpg';
import buildProductivityImg from '../assets/images/build_productivity_mono_1798392393637.jpg';
import buildWebappsImg from '../assets/images/build_webapps_mono_1798392393060.jpg';
import buildWebsitesImg from '../assets/images/build_websites_mono_1798392391236.jpg';
import heroMonolithImg from '../assets/images/landing_hero_monolith_1798392391317.jpg';
import studioShowcaseImg from '../assets/images/hero_studio_monochrome_1798229343318.jpg';
import templateAnalyticsImg from '../assets/images/template_analytics_mono_1798229342857.jpg';
import templateCommerceImg from '../assets/images/template_commerce_mono_1798229343221.jpg';
import templateSaasImg from '../assets/images/template_saas_mono_1798229344716.jpg';

const HERO_MONOLITH_IMAGE = heroMonolithImg;
const STUDIO_SHOWCASE_IMAGE = studioShowcaseImg;

const BUILD_CATEGORIES = [
  {
    title: 'Professional websites',
    description: 'Editorial marketing sites, product launches, portfolios, and company homepages built with clean responsive layouts.',
    image: buildWebsitesImg,
    alt: 'Layered monochrome architectural plates representing professional websites',
  },
  {
    title: 'Web applications',
    description: 'Interactive client-side and full-stack interfaces with multi-file structure, real code editing, and live previews.',
    image: buildWebappsImg,
    alt: 'Modular anodized graphite blocks representing web applications',
  },
  {
    title: 'Business management systems',
    description: 'Internal workflows, operational trackers, client records, and structured administrative consoles tailored to your team.',
    image: buildBusinessImg,
    alt: 'Stacked matte graphite plates representing business management systems',
  },
  {
    title: 'Analytics dashboards',
    description: 'Clear reporting views, structured KPI tables, interactive filters, and tabular data displays built for fast decisions.',
    image: templateAnalyticsImg,
    alt: 'Brushed monochrome architectural fins representing analytics dashboards',
  },
  {
    title: 'Customer portals',
    description: 'Dedicated self-service spaces for accounts, documentation, project visibility, and authenticated client workflows.',
    image: buildPortalsImg,
    alt: 'Concentric brushed silver and smoked glass arches representing customer portals',
  },
  {
    title: 'SaaS platforms',
    description: 'Multi-page software foundations with workspace navigation, onboarding flows, settings panels, and clean pricing pages.',
    image: templateSaasImg,
    alt: 'Minimalist monochrome software architecture visual representing SaaS platforms',
  },
  {
    title: 'Online stores',
    description: 'Product catalogues, collection browsing, detailed item views, and responsive storefront layouts designed for clarity.',
    image: templateCommerceImg,
    alt: 'Refined monochrome retail visual representing online stores',
  },
  {
    title: 'Productivity tools',
    description: 'Focused planners, content workspaces, calculators, note systems, and daily utilities that run cleanly in the browser.',
    image: buildProductivityImg,
    alt: 'Aligned matte black ceramic blocks and titanium sliders representing productivity tools',
  },
] as const;

const PLATFORM_FEATURES = [
  {
    icon: Sparkles,
    title: 'AI-powered application generation',
    body: 'Move from a written brief to a structured, multi-file application with Plan mode for clarifying architecture and Build mode for generating complete files.',
    availability: 'Auto (Groq) & Paid models',
    brandLogos: ['groq', 'gemini', 'openai', 'anthropic'] as const,
  },
  {
    icon: Code2,
    title: 'Intelligent code generation and editing',
    body: 'Inspect generated source files directly, review diffs before applying changes, and edit HTML, CSS, JavaScript, and SQL inside the built-in editor.',
    availability: 'Available now',
    brandLogos: ['react', 'typescript', 'tailwind'] as const,
  },
  {
    icon: SlidersHorizontal,
    title: 'Visual design and editing tools',
    body: 'Select elements directly inside the live preview to refine copy, colours, typography, and layout, or capture and annotate screenshots for targeted AI updates.',
    availability: 'Available now',
    brandLogos: ['figma', 'vite'] as const,
  },
  {
    icon: Eye,
    title: 'Live application previews',
    body: 'Run generated projects immediately inside a sandboxed preview pane with runtime error capture and quick prompts to refine what you see.',
    availability: 'Available now',
  },
  {
    icon: MonitorSmartphone,
    title: 'Responsive design capabilities',
    body: 'Switch seamlessly between desktop, tablet, and mobile viewports to confirm layout integrity and touch ergonomics before launch.',
    availability: 'Available now',
  },
  {
    icon: FolderKanban,
    title: 'Project and file management',
    body: 'Organise project files, save recovery checkpoints, restore earlier versions, rename or duplicate apps, and export runnable ZIP archives.',
    availability: 'Available now',
  },
  {
    icon: Stethoscope,
    title: 'Application testing and debugging',
    body: 'Scan projects with App Doctor and Preview Testing to identify broken references, mobile issues, accessibility gaps, and runtime errors with checkpoint-backed fixes.',
    availability: 'Available now',
  },
  {
    icon: FolderKanban,
    title: 'Database integration',
    body: 'Inspect live Supabase PostgreSQL tables, manage rows, generate validated table SQL, and apply Row Level Security guidance once connected.',
    availability: 'Connect Supabase',
    brandLogos: ['supabase', 'postgresql'] as const,
  },
  {
    icon: FolderKanban,
    title: 'Deployment management',
    body: 'Review production readiness checklists, sync repositories to GitHub, deploy previews or production builds via Vercel, and inspect filtered build logs.',
    availability: 'Connect Vercel or GitHub',
    brandLogos: ['vercel', 'github'] as const,
  },
];

const AUDIENCE_SEGMENTS = [
  {
    label: 'Entrepreneurs',
    headline: 'Validate products before raising or hiring.',
    body: 'Turn an idea into a working prototype, landing page, or customer-facing application in a fraction of the usual engineering cycle.',
  },
  {
    label: 'Creators',
    headline: 'Publish interactive websites without friction.',
    body: 'Build portfolios, showcases, digital storefronts, and custom tools while retaining full control over typography, layout, and branding.',
  },
  {
    label: 'Businesses',
    headline: 'Replace scattered spreadsheets with focused software.',
    body: 'Create internal management systems, reporting dashboards, and client portals shaped around your exact workflows.',
  },
  {
    label: 'Developers',
    headline: 'Accelerate boilerplate while inspecting every file.',
    body: 'Work with real, readable source code, diff reviews, checkpoints, GitHub sync, and automated diagnostic checks inside one workspace.',
  },
  {
    label: 'Independent Builders',
    headline: 'Go from concept to deployment on your own schedule.',
    body: 'Whether you are building your first web app or refining a production tool, AigoBuild adapts from a clean Simple view to full code controls.',
  },
] as const;

const SHOWCASE_PANELS: Array<{
  eyebrow: string;
  title: string;
  description: string;
  route: RoutePath;
  actionLabel: string;
}> = [
  {
    eyebrow: 'Workspace',
    title: 'Plan, build, and preview side by side',
    description: 'Draft requirements in Plan mode, generate complete source files in Build mode, and switch between Simple and Full workspace layouts.',
    route: '/workspace',
    actionLabel: 'Open workspace',
  },
  {
    eyebrow: 'Quality Assurance',
    title: 'Diagnose and fix issues before launch',
    description: 'Run static and sandboxed runtime checks across mobile responsiveness, links, accessibility, and code security with one-tap rollback checkpoints.',
    route: '/doctor',
    actionLabel: 'Explore App Doctor',
  },
  {
    eyebrow: 'Publishing',
    title: 'Prepare projects for production',
    description: 'Review launch readiness across build integrity, security checks, Supabase setup, and Vercel or GitHub deployment connections.',
    route: '/deployments',
    actionLabel: 'View deployments',
  },
];

function MonochromeMedia({
  src,
  alt,
  fallbackTitle,
  className = '',
}: {
  src: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-zinc-900 via-[#111113] to-black flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <div className="w-8 h-8 rounded-lg border border-zinc-800 bg-zinc-950/80 mb-3 flex items-center justify-center">
          <LayoutGrid className="w-4 h-4 text-zinc-500" />
        </div>
        <span className="text-xs font-medium text-zinc-400">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}

function deriveProjectName(prompt: string): string {
  const cleaned = prompt
    .replace(/^(build|create|design|make|develop|launch|plan)\s+(a|an|the)\s+/i, '')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean).slice(0, 4);
  if (words.length === 0) return 'Untitled Project';
  const raw = words.join(' ').replace(/[.,;:!?]+$/, '');
  return raw.charAt(0).toUpperCase() + raw.slice(1).slice(0, 48);
}

export function LandingPage() {
  const { navigate, user, createNewProject, createFromTemplate } = useApp();
  const [heroSubmitting, setHeroSubmitting] = useState(false);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [publishedTemplates, setPublishedTemplates] = useState<TemplateItem[]>([]);
  const [previewTpl, setPreviewTpl] = useState<TemplateItem | null>(null);
  const [forkingId, setForkingId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void listPublishedTemplates()
      .then((res) => {
        if (active) setPublishedTemplates(res.templates.slice(0, 3));
      })
      .catch(() => {
        if (active) setPublishedTemplates([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleHeroSubmit = async (payload: {
    prompt: string;
    mode: AiMode;
    attachments: PromptAttachment[];
  }) => {
    setHeroSubmitting(true);
    setHeroError(null);
    try {
      const { project } = await createNewProject({
        name: deriveProjectName(payload.prompt),
        description: payload.prompt.slice(0, 180),
        mode: payload.mode,
      });
      navigate('/workspace', {
        projectId: project.id,
        pendingPrompt: payload.prompt,
        pendingMode: payload.mode,
        pendingAttachments: payload.attachments,
      });
    } catch (err) {
      setHeroError(
        err instanceof Error ? err.message : 'Could not create workspace. Please try again.'
      );
      setHeroSubmitting(false);
    }
  };

  const handleUseTemplate = async (tpl: TemplateItem) => {
    setForkingId(tpl.id);
    try {
      const project = await createFromTemplate(tpl);
      setPreviewTpl(null);
      navigate('/workspace', { projectId: project.id });
    } finally {
      setForkingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-[#fafafa] flex flex-col">
      {/* Clean 3-zone Top Bar with Mobile Menu Drawer (no app list) */}
      <header className="sticky top-0 z-40 h-16 px-4 sm:px-6 lg:px-10 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md flex items-center justify-between gap-4 sm:gap-8">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="md:hidden h-9 w-9 -ml-1.5 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-[#fafafa] hover:bg-zinc-900 transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2.5 font-display text-base font-semibold tracking-tight whitespace-nowrap shrink-0"
          >
            <BrandMark size={19} />
            <span>AigoBuild</span>
          </button>
        </div>

        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-7 text-sm text-zinc-400">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="hover:text-[#fafafa] transition-colors whitespace-nowrap shrink-0"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => navigate('/workspace')}
            className="hover:text-[#fafafa] transition-colors whitespace-nowrap shrink-0"
          >
            Workspace
          </button>
          <button
            type="button"
            onClick={() => navigate('/templates')}
            className="hover:text-[#fafafa] transition-colors whitespace-nowrap shrink-0"
          >
            Gallery
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate(user ? '/dashboard' : '/login')}
            className="h-9 px-4 rounded-lg bg-[#fafafa] text-[#09090b] text-sm font-medium hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            {user ? 'Open studio' : 'Sign in'}
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <div
          data-mobile-drawer
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-50 md:hidden flex"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-[2px] aigo-fade-in"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[82vw] h-full bg-[#0d0d10] border-r border-zinc-800 p-4 flex flex-col gap-5 aigo-drawer-in">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
              <span className="inline-flex items-center gap-2.5 font-display text-sm font-semibold">
                <BrandMark size={18} />
                AigoBuild
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:bg-zinc-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav aria-label="Mobile menu" className="flex flex-col gap-1 text-sm">
              {(
                [
                  { label: 'Home', path: '/dashboard' },
                  { label: 'Workspace', path: '/workspace' },
                  { label: 'Gallery', path: '/templates' },
                  { label: 'Documentation', path: '/docs' },
                ] as const
              ).map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate(item.path);
                  }}
                  className="h-10 px-3 rounded-lg text-left text-zinc-300 hover:text-[#fafafa] hover:bg-zinc-900 transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </nav>
            <div className="mt-auto pt-3 border-t border-zinc-800/80">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate(user ? '/dashboard' : '/login');
                }}
                className="w-full h-10 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-semibold"
              >
                {user ? 'Open studio' : 'Sign in'}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Hero Section — Oversized Editorial Typography + Protected AI Prompt Composer + 3D Monolith */}
      <section className="relative px-5 sm:px-8 lg:px-10 pt-16 pb-20 lg:pt-24 lg:pb-28 max-w-[1280px] mx-auto w-full overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-10 h-[520px] bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.075),transparent_62%)]"
        />

        <div className="relative z-10 flex flex-col items-center text-center max-w-4xl mx-auto space-y-5 mb-10 lg:mb-12">
          <h1 className="font-display text-[clamp(2.35rem,5.2vw,4.35rem)] font-semibold leading-[1.04] tracking-[-0.04em] text-balance text-[#fafafa]">
            Turn Your Ideas Into Powerful Digital Products.
          </h1>
          <p className="text-[15px] sm:text-base lg:text-[17px] text-zinc-400 leading-[1.65] max-w-2xl text-balance">
            AigoBuild transforms your ideas into functional websites and applications through AI. Describe what you want to create, customise your project and bring your vision to life without complicated development processes.
          </p>
        </div>

        {/* Protected AI Prompt Composer — Exact existing component, dimensions, placement, and behavior */}
        <div className="relative z-20">
          <HeroPromptComposer
            initialMode="build"
            submitting={heroSubmitting}
            externalError={heroError}
            onSubmit={handleHeroSubmit}
          />
        </div>

        {/* Flagship Monochrome 3D Sculpture */}
        <div className="relative z-10 mt-14 lg:mt-20 max-w-6xl mx-auto">
          <div className="relative rounded-2xl overflow-hidden border border-zinc-800/90 bg-black aspect-[16/9]">
            <MonochromeMedia
              src={HERO_MONOLITH_IMAGE}
              alt="Sculptural black obsidian, brushed graphite aluminum, and smoked glass planes representing structured digital products built with AigoBuild"
              fallbackTitle="AigoBuild Digital Architecture"
              className="transition-transform duration-700 hover:scale-[1.015]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/30 to-transparent"
            />
          </div>

          <div className="mt-7 pt-6 border-t border-zinc-800/70 flex flex-col items-center gap-4">
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5">
              {PLATFORM_BRAND_ECOSYSTEM.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
                >
                  <ProviderLogo providerId={item.id} size={14} bare />
                  <span>{item.label}</span>
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs text-zinc-500">
              <span>Auto router (Groq)</span>
              <span aria-hidden="true" className="text-zinc-700">·</span>
              <span>Real multi-file code</span>
              <span aria-hidden="true" className="text-zinc-700">·</span>
              <span>Live sandbox preview</span>
              <span aria-hidden="true" className="text-zinc-700">·</span>
              <button
                type="button"
                onClick={() => navigate('/templates')}
                className="text-zinc-200 hover:text-[#fafafa] underline underline-offset-4 transition-colors"
              >
                Explore Gallery
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* What You Can Build — 8 Digital Product Categories with Original Monochrome 3D Visuals */}
      <ScrollReveal>
        <section
          id="what-you-build"
          className="border-t border-zinc-800/80 px-5 sm:px-8 lg:px-10 py-20 lg:py-28 max-w-[1280px] mx-auto w-full"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-14">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-medium text-zinc-500">What You Can Build</p>
              <h2 className="font-display text-[clamp(1.85rem,3.4vw,2.75rem)] font-semibold tracking-[-0.03em] leading-[1.1] text-balance">
                From company websites to full-scale digital platforms.
              </h2>
            </div>
            <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
              Describe the product you need in plain English. AigoBuild generates clean, inspectable interfaces and workflows ready to refine and publish.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
            {BUILD_CATEGORIES.map((category, idx) => (
              <button
                key={category.title}
                type="button"
                onClick={() => navigate('/workspace')}
                className="group aigo-surface-hover text-left rounded-2xl border border-zinc-800/90 bg-[#111113] overflow-hidden flex flex-col hover:border-zinc-500 hover:bg-[#141417] focus-visible:outline-zinc-200"
              >
                <div className="aspect-[4/3] w-full bg-zinc-950 overflow-hidden border-b border-zinc-800/80">
                  <MonochromeMedia
                    src={category.image}
                    alt={category.alt}
                    fallbackTitle={category.title}
                    className="transition-transform duration-500 group-hover:scale-[1.035]"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                    <span className="font-mono tabular-nums">0{idx + 1}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-200 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 shrink-0" />
                  </div>
                  <h3 className="font-display text-[15px] font-semibold tracking-tight text-[#fafafa]">
                    {category.title}
                  </h3>
                  <p className="text-[13px] text-zinc-400 leading-relaxed">
                    {category.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      </ScrollReveal>

      {/* How AigoBuild Works — Interactive 4-Stage Studio Walkthrough */}
      <ScrollReveal>
        <InteractiveWorkflowSection onNavigate={navigate} />
      </ScrollReveal>

      {/* Powerful Features — Honest Capability Matrix */}
      <ScrollReveal>
        <section
          id="features"
          className="border-t border-zinc-800/80 px-5 sm:px-8 lg:px-10 py-20 lg:py-28 max-w-[1280px] mx-auto w-full"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-14">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-medium text-zinc-500">Powerful Features</p>
              <h2 className="font-display text-[clamp(1.85rem,3.4vw,2.75rem)] font-semibold tracking-[-0.03em] leading-[1.1] text-balance">
                Everything required to design, inspect, and refine real software.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/docs')}
              className="text-sm text-zinc-300 hover:text-[#fafafa] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap self-start lg:self-auto"
            >
              Read documentation
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-l border-zinc-800/80">
            {PLATFORM_FEATURES.map((feature) => {
              const Icon = feature.icon;
              const brandLogos = 'brandLogos' in feature ? feature.brandLogos : undefined;
              return (
                <div
                  key={feature.title}
                  className="border-r border-b border-zinc-800/80 p-6 lg:p-8 bg-[#09090b] hover:bg-[#0d0d10] transition-colors flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    {brandLogos ? (
                      <span className="inline-flex items-center gap-2 shrink-0">
                        {brandLogos.map((logoId) => (
                          <ProviderLogo key={logoId} providerId={logoId} size={16} bare />
                        ))}
                      </span>
                    ) : (
                      <Icon className="w-4 h-4 text-zinc-300 shrink-0" />
                    )}
                    <span className="text-xs text-zinc-500">{feature.availability}</span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-display text-base font-semibold tracking-tight text-[#fafafa]">
                      {feature.title}
                    </h3>
                    <p className="text-sm text-zinc-400 leading-relaxed">{feature.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </ScrollReveal>

      {/* Built for Your Ideas — Asymmetric Split Editorial Band */}
      <ScrollReveal>
        <section
          id="built-for"
          className="border-t border-zinc-800/80 px-5 sm:px-8 lg:px-10 py-20 lg:py-28 max-w-[1280px] mx-auto w-full"
        >
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
              <p className="text-xs font-medium text-zinc-500">Built for Your Ideas</p>
              <h2 className="font-display text-[clamp(1.85rem,3.4vw,2.75rem)] font-semibold tracking-[-0.03em] leading-[1.1] text-balance">
                Made for people who turn concepts into working products.
              </h2>
              <p className="text-sm sm:text-[15px] text-zinc-400 leading-relaxed">
                AigoBuild removes repetitive setup while keeping every generated file transparent, editable, and under your control.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigate(user ? '/dashboard' : '/signup')}
                  className="h-10 px-5 rounded-lg bg-[#fafafa] text-[#09090b] text-sm font-semibold hover:bg-zinc-200 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  Start Building
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 divide-y divide-zinc-800/90 border-t border-b border-zinc-800/90">
              {AUDIENCE_SEGMENTS.map((segment) => (
                <div
                  key={segment.label}
                  className="py-6 sm:py-7 grid sm:grid-cols-[160px_1fr] gap-3 sm:gap-8 items-baseline"
                >
                  <p className="text-xs font-medium text-zinc-500">{segment.label}</p>
                  <div className="space-y-1.5">
                    <h3 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#fafafa]">
                      {segment.headline}
                    </h3>
                    <p className="text-sm text-zinc-400 leading-relaxed">{segment.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* Product Showcase — Real Platform Architecture + Live Published Templates */}
      <ScrollReveal>
        <section
          id="showcase"
          className="border-t border-zinc-800/80 px-5 sm:px-8 lg:px-10 py-20 lg:py-28 max-w-[1280px] mx-auto w-full"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-medium text-zinc-500">Product Showcase</p>
              <h2 className="font-display text-[clamp(1.85rem,3.4vw,2.75rem)] font-semibold tracking-[-0.03em] leading-[1.1] text-balance">
                Inside the AigoBuild development environment.
              </h2>
            </div>
            <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
              Real workspace tools, live AI model routing, and inspectable multi-file builds—from first prompt to production.
            </p>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-stretch mb-10">
            <div className="lg:col-span-8 rounded-2xl overflow-hidden border border-zinc-800/90 bg-zinc-950 min-h-[280px]">
              <MonochromeMedia
                src={STUDIO_SHOWCASE_IMAGE}
                alt="Monochrome AigoBuild studio workstation environment"
                fallbackTitle="AigoBuild Studio Environment"
              />
            </div>
            <div className="lg:col-span-4 rounded-2xl border border-zinc-800/90 bg-[#111113] divide-y divide-zinc-800/90 flex flex-col justify-between">
              {SHOWCASE_PANELS.map((panel) => (
                <div key={panel.title} className="p-6 flex flex-col gap-2">
                  <span className="text-xs text-zinc-500">{panel.eyebrow}</span>
                  <h3 className="font-display text-base font-semibold tracking-tight text-[#fafafa]">
                    {panel.title}
                  </h3>
                  <p className="text-[13px] text-zinc-400 leading-relaxed">{panel.description}</p>
                  <button
                    type="button"
                    onClick={() => navigate(panel.route)}
                    className="mt-1 self-start text-xs font-medium text-zinc-200 hover:text-[#fafafa] inline-flex items-center gap-1 underline underline-offset-4 transition-colors"
                  >
                    {panel.actionLabel}
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Transparent AI Model Routing Showcase */}
          <div className="mb-16">
            <PageMediaBanner
              compact
              tone="dark"
              eyebrow="AI Model Routing"
              title="Auto (Groq) routing & individual paid models"
              description="Auto routes through fast Groq models using standard credits with zero silent paid fallback. Eligible plans can pick Gemini, OpenAI, or Claude individually with clear credit costs."
              imageSrc={aiRouterImg}
              imageAlt="Anodized aluminum routing prism representing AigoBuild AI model selection"
              logos={['auto', 'groq', 'llama', 'gemini', 'openai', 'anthropic']}
              actions={
                <button
                  type="button"
                  onClick={() => navigate('/pricing')}
                  className="h-9 px-4 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-semibold hover:bg-zinc-200 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  Compare model access
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              }
            />
            <div className="mt-5">
              <GroqProductionModelsPanel />
            </div>
            <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { logo: 'lighthouse', title: 'Core Web Vitals', detail: 'LCP ≤ 2.5s · INP ≤ 200ms · CLS ≤ 0.1', route: '/performance' as RoutePath },
                { logo: 'owasp', title: 'OWASP Top 10', detail: 'Access control, XSS & secret checks', route: '/security' as RoutePath },
                { logo: 'openapi', title: 'OpenAPI 3.1', detail: 'RFC 9457 errors & idempotent REST', route: '/api-builder' as RoutePath },
                { logo: 'playwright', title: 'Automated QA', detail: '390px probes & mobile checks', route: '/testing' as RoutePath },
              ].map((std) => (
                <button
                  key={std.title}
                  type="button"
                  onClick={() => navigate(std.route)}
                  className="text-left rounded-xl border border-zinc-800 bg-[#111113] hover:border-zinc-600 p-3.5 transition-colors flex items-start gap-2.5"
                >
                  <ProviderLogo providerId={std.logo} size={26} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#fafafa] truncate">{std.title}</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">{std.detail}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Live Published Templates or Ready-to-Build App Blueprints */}
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-t border-zinc-800/80 pt-10">
              <div>
                <h3 className="font-display text-xl lg:text-2xl font-semibold tracking-tight">
                  {publishedTemplates.length > 0
                    ? 'Published Template Gallery'
                    : 'Start with an App Blueprint'}
                </h3>
                <p className="text-sm text-zinc-400 mt-1.5">
                  {publishedTemplates.length > 0
                    ? 'Starter foundations published directly inside AigoBuild. Preview live or create your own independent copy.'
                    : 'Open a real, structured brief straight inside AI Workspace to generate your own private application.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/templates')}
                className="text-sm text-zinc-300 hover:text-[#fafafa] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                Open Gallery
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {publishedTemplates.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {APP_BLUEPRINTS.slice(0, 6).map((bp) => (
                  <article
                    key={bp.id}
                    className="group aigo-surface-hover border border-zinc-800 rounded-2xl overflow-hidden bg-[#111113] flex flex-col hover:border-zinc-500"
                  >
                    <StudioCardCover
                      imageSrc={bp.imageSrc}
                      imageAlt={bp.imageAlt}
                      logos={bp.logos}
                    />
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-center gap-2 text-xs text-zinc-500 mb-2">
                        <span>{bp.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{bp.stackLabel}</span>
                      </div>
                      <h4 className="font-display text-base font-semibold tracking-tight mb-1.5 text-[#fafafa]">
                        {bp.title}
                      </h4>
                      <p className="text-sm text-zinc-400 leading-relaxed mb-5 flex-1">
                        {bp.description}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          navigate('/workspace', {
                            pendingPrompt: bp.prompt,
                            pendingMode: 'build',
                          })
                        }
                        className="self-start h-9 px-4 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-semibold hover:bg-zinc-200 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        Build this
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="grid md:grid-cols-3 gap-6">
                {publishedTemplates.map((tpl) => (
                  <article
                    key={tpl.id}
                    className="group aigo-surface-hover border border-zinc-800 rounded-2xl overflow-hidden bg-[#111113] flex flex-col hover:border-zinc-500"
                  >
                    <TemplateVisual template={tpl} />
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-center gap-2 text-xs text-zinc-500 mb-2">
                        <span>{tpl.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {tpl.files.length} {tpl.files.length === 1 ? 'file' : 'files'}
                        </span>
                      </div>
                      <h4 className="font-display text-base font-semibold tracking-tight mb-1.5">
                        {tpl.name}
                      </h4>
                      <p className="text-sm text-zinc-400 leading-relaxed mb-5 flex-1">
                        {tpl.description}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={forkingId === tpl.id}
                          onClick={() => void handleUseTemplate(tpl)}
                          className="h-9 px-4 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap disabled:opacity-50"
                        >
                          {forkingId === tpl.id ? 'Copying…' : 'Use template'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewTpl(tpl)}
                          className="h-9 px-3.5 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Preview
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </ScrollReveal>

      {/* Honest FAQ Accordion */}
      <ScrollReveal>
        <LandingFaqSection onNavigate={navigate} />
      </ScrollReveal>

      {/* Final Call to Action */}
      <ScrollReveal>
        <section className="relative border-t border-zinc-800/80 px-5 sm:px-8 lg:px-10 py-24 lg:py-32 max-w-[1280px] mx-auto w-full text-center overflow-x-clip">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[320px] bg-[radial-gradient(ellipse_at_bottom,rgba(255,255,255,0.065),transparent_68%)]"
          />
          <div className="relative z-10 max-w-2xl mx-auto space-y-5">
            <h2 className="font-display text-[clamp(2rem,4vw,3.5rem)] font-semibold tracking-[-0.035em] leading-[1.06] text-balance text-[#fafafa]">
              Your Next Big Idea Starts Here.
            </h2>
            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-lg mx-auto text-balance">
              Start building with AigoBuild and transform your vision into a working digital product.
            </p>
            <div className="pt-3 flex items-center justify-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => navigate(user ? '/dashboard' : '/signup')}
                className="h-12 px-7 rounded-lg bg-[#fafafa] text-[#09090b] text-sm font-semibold hover:bg-zinc-200 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                Start Building
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate(user ? '/workspace' : '/login')}
                className="h-12 px-6 rounded-lg border border-zinc-700 text-zinc-200 text-sm font-medium hover:bg-zinc-900 transition-colors whitespace-nowrap"
              >
                {user ? 'Open Workspace' : 'Sign in'}
              </button>
            </div>
          </div>
        </section>
      </ScrollReveal>

      <SiteFooter />

      {previewTpl && (
        <TemplatePreviewModal
          template={previewTpl}
          forking={forkingId === previewTpl.id}
          onUse={() => void handleUseTemplate(previewTpl)}
          onClose={() => setPreviewTpl(null)}
        />
      )}
    </div>
  );
}

