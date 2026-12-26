import { useMemo, useState } from 'react';
import { ArrowRight, Code2, Eye, Layers, Monitor, Smartphone, Sparkles, Tablet, X } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { HeroPromptComposer } from '../components/HeroPromptComposer';
import { SiteFooter } from '../components/SiteFooter';
import { TemplateVisual } from '../components/TemplateVisual';
import { useApp } from '../context/AppContext';
import type { AiMode, PromptAttachment, TemplateItem } from '../types';
import { encodeFileId } from '../utils/fileParser';
import { buildPreviewDocument } from '../utils/previewBuilder';
import { TEMPLATES } from '../utils/templates';

const HERO_IMAGE = '/src/assets/images/hero_studio_monochrome_1798229343318.jpg';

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
  const [heroFailed, setHeroFailed] = useState(false);
  const [heroSubmitting, setHeroSubmitting] = useState(false);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [previewTpl, setPreviewTpl] = useState<TemplateItem | null>(null);
  const [previewVp, setPreviewVp] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  const featured = TEMPLATES.slice(0, 3);
  const previewHtml = useMemo(() => {
    if (!previewTpl) return '';
    return buildPreviewDocument(
      previewTpl.files.map((f) => ({
        id: encodeFileId(f.path),
        path: f.path,
        language: f.path.endsWith('.css') ? 'css' : f.path.endsWith('.js') ? 'javascript' : 'html',
        content: f.content,
        updatedAt: Date.now(),
      }))
    ).html;
  }, [previewTpl]);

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

  const handleUseTemplate = async (templateId: string) => {
    const found = TEMPLATES.find((t) => t.id === templateId);
    if (!found) return;
    const project = await createFromTemplate(found);
    navigate('/workspace', { projectId: project.id });
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-[#fafafa] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 px-6 lg:px-10 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2.5 font-display text-base font-semibold tracking-tight whitespace-nowrap shrink-0"
        >
          <BrandMark size={19} />
          <span>AigoBuild</span>
        </button>

        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-7 text-sm text-zinc-400">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="hover:text-[#fafafa] transition-colors whitespace-nowrap shrink-0"
          >
            Dashboard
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
            onClick={() => navigate('/projects')}
            className="hover:text-[#fafafa] transition-colors whitespace-nowrap shrink-0"
          >
            Projects
          </button>
          <button
            type="button"
            onClick={() => navigate('/templates')}
            className="hover:text-[#fafafa] transition-colors whitespace-nowrap shrink-0"
          >
            Templates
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

      {/* Hero Section — Centered Compact AI Prompt Composer */}
      <section className="relative px-5 sm:px-8 lg:px-10 pt-16 pb-16 lg:pt-24 lg:pb-24 max-w-[1200px] mx-auto w-full overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-8 h-[460px] bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.08),transparent_65%)]"
        />

        <div className="relative z-10 flex flex-col items-center text-center max-w-3xl mx-auto space-y-4 mb-9 lg:mb-10">
          <h1 className="font-display text-[clamp(2.35rem,5.2vw,4.25rem)] font-semibold leading-[1.05] tracking-[-0.04em] text-balance">
            Your ideas. Built with AI.
          </h1>
          <p className="text-sm sm:text-base lg:text-[17px] text-zinc-400 leading-relaxed max-w-xl text-balance">
            Turn your ideas into powerful websites and applications with an intelligent AI development platform.
          </p>
        </div>

        <div className="relative z-10">
          <HeroPromptComposer
            initialMode="build"
            submitting={heroSubmitting}
            externalError={heroError}
            onSubmit={handleHeroSubmit}
          />
        </div>

        <div className="relative z-10 mt-14 lg:mt-20 max-w-5xl mx-auto">
          <div className="rounded-2xl overflow-hidden border border-zinc-800/90 bg-zinc-950 aspect-[16/9]">
            {!heroFailed ? (
              <img
                src={HERO_IMAGE}
                alt="AigoBuild monochrome workstation architecture"
                referrerPolicy="no-referrer"
                onError={() => setHeroFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-zinc-900 via-zinc-950 to-black flex items-center justify-center p-10 text-zinc-500 text-sm">
                AigoBuild Studio Environment
              </div>
            )}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-zinc-500">
            <span>Gemini, OpenAI &amp; Claude</span>
            <span aria-hidden="true">·</span>
            <span>Diff review &amp; plan checklists</span>
            <span aria-hidden="true">·</span>
            <span>Live preview &amp; console fixes</span>
            <span aria-hidden="true">·</span>
            <span>ZIP export &amp; GitHub sync</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => navigate('/templates')}
              className="text-zinc-300 hover:text-[#fafafa] underline underline-offset-4 transition-colors"
            >
              Browse templates
            </button>
          </div>
        </div>
      </section>

      {/* Capabilities — Asymmetric numbered list */}
      <section id="features" className="border-t border-zinc-800/80 px-6 lg:px-10 py-20 max-w-[1280px] mx-auto w-full">
        <div className="max-w-xl mb-14">
          <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight text-balance">
            Designed for developers who want visibility into every file.
          </h2>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
          {[
            {
              num: '01.',
              icon: Sparkles,
              title: 'Clarify before building',
              body: 'Plan mode asks focused questions when specs are open-ended and writes a reviewable architecture plan before generating files.',
            },
            {
              num: '02.',
              icon: Code2,
              title: 'Real source output',
              body: 'Build mode streams complete, runnable files into your project tree instead of burying snippets inside chat bubbles.',
            },
            {
              num: '03.',
              icon: Eye,
              title: 'Sandboxed live preview',
              body: 'Test desktop, tablet, and mobile viewports immediately with real syntax checks and runtime error reporting.',
            },
            {
              num: '04.',
              icon: Layers,
              title: 'Full project workspace',
              body: 'Edit code directly, manage folders, switch templates, download source files, and sync workspaces to your account.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.num} className="border-t border-zinc-800 pt-6 space-y-3">
                <div className="flex items-center justify-between text-zinc-500">
                  <span className="font-mono text-xs tabular-nums">{item.num}</span>
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="font-display text-base font-semibold tracking-tight">{item.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{item.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Featured Templates */}
      <section className="border-t border-zinc-800/80 px-6 lg:px-10 py-20 max-w-[1280px] mx-auto w-full">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight">
              Starter templates
            </h2>
            <p className="text-sm text-zinc-400 mt-2">
              Open a complete monochrome foundation in the workspace and customize it with Gemini, OpenAI, or Claude.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/templates')}
            className="text-sm text-zinc-300 hover:text-[#fafafa] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            View all templates
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {featured.map((tpl) => (
            <article
              key={tpl.id}
              className="group border border-zinc-800 rounded-xl overflow-hidden bg-[#111113] flex flex-col hover:border-zinc-700 transition-colors"
            >
              <TemplateVisual template={tpl} />
              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-center gap-2 text-xs text-zinc-500 mb-2">
                  <span>{tpl.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{tpl.files.length} files</span>
                </div>
                <h3 className="font-display text-base font-semibold tracking-tight mb-1.5">
                  {tpl.name}
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed mb-5 flex-1">
                  {tpl.description}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleUseTemplate(tpl.id)}
                    className="h-9 px-4 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-medium hover:bg-zinc-200 transition-colors whitespace-nowrap"
                  >
                    Use template
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewVp('desktop');
                      setPreviewTpl(tpl);
                    }}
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
      </section>

      {/* How it works */}
      <section className="border-t border-zinc-800/80 px-6 lg:px-10 py-20 max-w-[1280px] mx-auto w-full">
        <div className="max-w-xl mb-12">
          <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight">
            From idea to inspectable software in three steps.
          </h2>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              title: 'Describe & clarify',
              body: 'Start in Plan mode or use guided step-by-step questions so AigoBuild captures the right layout, data model, and flows before generating code.',
            },
            {
              step: '02',
              title: 'Build, inspect & annotate',
              body: 'Generate complete multi-file source code, test it inside the live responsive preview, capture real screenshots, and highlight UI areas to refine visually.',
            },
            {
              step: '03',
              title: 'Verify, checkpoint & ship',
              body: 'Run automated build and security checks, keep recoverable checkpoints, export runnable ZIP archives, or sync via connected GitHub and Vercel integrations.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-zinc-800 bg-[#111113] p-6 space-y-3"
            >
              <span className="font-mono text-xs text-zinc-500">{item.step}</span>
              <h3 className="font-display text-base font-semibold">{item.title}</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing (Honest, no fake billing) */}
      <section id="pricing" className="border-t border-zinc-800/80 px-6 lg:px-10 py-20 max-w-[1280px] mx-auto w-full">
        <div className="max-w-xl mb-12">
          <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight">
            Transparent pricing
          </h2>
          <p className="text-sm text-zinc-400 mt-2">
            Start building free with no card required. Paid billing activates only after explicit checkout.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              name: 'Starter',
              price: '$0',
              note: 'Free studio access',
              items: [
                'AI Workspace (Plan & Build modes)',
                'Live preview & screenshot capture',
                'Visual annotation editing',
                'Templates, Design Systems & ZIP export',
              ],
              cta: 'Start free',
              path: '/signup' as const,
            },
            {
              name: 'Pro Studio',
              price: 'BYOK',
              note: 'Connect your own keys',
              items: [
                'Gemini, OpenAI & Claude provider switching',
                'GitHub & Vercel deployment workflows',
                'Supabase Database Manager & RLS SQL',
                'Security Inspector & Preview Testing',
              ],
              cta: 'Open Integrations',
              path: '/integrations' as const,
            },
            {
              name: 'Team',
              price: 'Custom',
              note: 'Shared workspaces',
              items: [
                'Workspace roles & member invitations',
                'Project access controls & activity log',
                'Dedicated environment configuration',
                'Priority engineering support',
              ],
              cta: 'Explore Team',
              path: '/team' as const,
            },
          ].map((plan) => (
            <div
              key={plan.name}
              className="rounded-xl border border-zinc-800 bg-[#111113] p-6 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div>
                  <h3 className="font-display text-base font-semibold">{plan.name}</h3>
                  <p className="font-display text-3xl font-semibold tracking-tight mt-2">{plan.price}</p>
                  <p className="text-xs text-zinc-500 mt-1">{plan.note}</p>
                </div>
                <ul className="space-y-2 text-xs text-zinc-400">
                  {plan.items.map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <span className="text-zinc-500">·</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigate(plan.path)}
                className="h-9 w-full rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
              >
                {plan.cta}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-zinc-800/80 px-6 lg:px-10 py-20 max-w-[1280px] mx-auto w-full">
        <div className="max-w-xl mb-10">
          <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight">
            Frequently asked questions
          </h2>
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          {[
            {
              q: 'Does AigoBuild generate real runnable code?',
              a: 'Yes. Build mode writes complete source files (HTML, CSS, JavaScript, SQL) directly into your project tree, renders them in a sandboxed preview, and exports runnable ZIP archives.',
            },
            {
              q: 'Are screenshots and previews genuine?',
              a: 'Yes. Preview screenshots capture your actual rendered app DOM via html2canvas inside the browser and can be annotated and sent back to the AI for targeted edits.',
            },
            {
              q: 'How are secrets and API keys protected?',
              a: 'Server-side AI and provider keys remain in environment variables on the server. The Security Inspector reports only boolean configuration checks and scans code for accidental secret leaks.',
            },
            {
              q: 'Can I roll back an AI edit?',
              a: 'Yes. AigoBuild keeps automatic snapshots before major AI Build modifications, provides a diff review before overwriting existing files, and includes a full Checkpoints page.',
            },
          ].map((faq) => (
            <div key={faq.q} className="border-t border-zinc-800 pt-5 space-y-2">
              <h3 className="font-display text-sm font-semibold">{faq.q}</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Conversion band */}
      <section className="border-t border-zinc-800/80 px-6 lg:px-10 py-20 max-w-[1280px] mx-auto w-full text-center">
        <h2 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight mb-4 text-balance">
          Ready to build your next project?
        </h2>
        <p className="text-sm text-zinc-400 mb-8 max-w-md mx-auto">
          Launch directly into the dashboard or create an account to keep your projects synced.
        </p>
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/signup')}
            className="h-11 px-6 rounded-lg bg-[#fafafa] text-[#09090b] text-sm font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
          >
            Create account
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="h-11 px-6 rounded-lg border border-zinc-700 text-zinc-200 text-sm font-medium hover:bg-zinc-900 transition-colors whitespace-nowrap"
          >
            Open dashboard
          </button>
        </div>
      </section>

      <SiteFooter />

      {previewTpl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewTpl.name}`}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div className="w-full max-w-6xl h-[86vh] rounded-2xl border border-zinc-800 bg-[#0d0d10] overflow-hidden flex flex-col shadow-2xl">
            <div className="h-14 px-4 sm:px-5 border-b border-zinc-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-semibold truncate">{previewTpl.name}</h3>
                <p className="text-[11px] text-zinc-500">
                  {previewTpl.category} · {previewTpl.files.length} files
                </p>
              </div>
              <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-lg bg-zinc-900 border border-zinc-800">
                {([
                  { id: 'desktop', icon: Monitor, label: 'Desktop preview' },
                  { id: 'tablet', icon: Tablet, label: 'Tablet preview' },
                  { id: 'mobile', icon: Smartphone, label: 'Mobile preview' },
                ] as const).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPreviewVp(item.id)}
                      aria-label={item.label}
                      aria-pressed={previewVp === item.id}
                      className={`h-7 w-8 rounded-md inline-flex items-center justify-center transition-colors ${
                        previewVp === item.id
                          ? 'bg-[#fafafa] text-[#09090b]'
                          : 'text-zinc-500 hover:text-[#fafafa]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleUseTemplate(previewTpl.id)}
                  className="h-9 px-4 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-medium whitespace-nowrap"
                >
                  Use template
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTpl(null)}
                  aria-label="Close preview"
                  className="h-9 w-9 rounded-lg border border-zinc-700 inline-flex items-center justify-center hover:bg-zinc-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 flex justify-center overflow-auto bg-[#09090b]">
              <iframe
                title={`Template preview for ${previewTpl.name}`}
                sandbox="allow-scripts allow-forms"
                srcDoc={previewHtml}
                className={`h-full bg-white transition-all duration-200 ${
                  previewVp === 'mobile'
                    ? 'w-[390px] max-w-full border-x border-zinc-800'
                    : previewVp === 'tablet'
                    ? 'w-[768px] max-w-full border-x border-zinc-800'
                    : 'w-full'
                }`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
