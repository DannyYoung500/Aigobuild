import { useState } from 'react';
import { ArrowRight, Code2, Eye, Layers, Sparkles } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { HeroPromptComposer } from '../components/HeroPromptComposer';
import { TemplateVisual } from '../components/TemplateVisual';
import { useApp } from '../context/AppContext';
import type { AiMode, PromptAttachment } from '../types';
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

  const featured = TEMPLATES.slice(0, 3);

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
            <span>Plan and Build modes</span>
            <span aria-hidden="true">·</span>
            <span>Live preview sandbox</span>
            <span aria-hidden="true">·</span>
            <span>Cloud project sync</span>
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
      <section className="border-t border-zinc-800/80 px-6 lg:px-10 py-20 max-w-[1280px] mx-auto w-full">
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
              Open a complete monochrome foundation in the workspace and tailor it with Gemini.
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
              className="group border border-zinc-800 rounded-xl overflow-hidden bg-[#111113] flex flex-col"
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
                <button
                  type="button"
                  onClick={() => void handleUseTemplate(tpl.id)}
                  className="h-9 px-4 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors self-start whitespace-nowrap"
                >
                  Use template
                </button>
              </div>
            </article>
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

      <footer className="mt-auto border-t border-zinc-800/80 px-6 lg:px-10 py-8">
        <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="inline-flex items-center gap-2 text-zinc-300 font-medium">
            <BrandMark size={15} />
            <span>AigoBuild</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => navigate('/dashboard')} className="hover:text-zinc-300">
              Dashboard
            </button>
            <button type="button" onClick={() => navigate('/templates')} className="hover:text-zinc-300">
              Templates
            </button>
            <button type="button" onClick={() => navigate('/projects')} className="hover:text-zinc-300">
              Projects
            </button>
            <button type="button" onClick={() => navigate('/login')} className="hover:text-zinc-300">
              Sign in
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
