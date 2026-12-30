import { useState } from 'react';
import { ArrowRight, ChevronDown, LayoutGrid } from 'lucide-react';
import type { RoutePath } from '../types';
import buildPortalsImg from '../assets/images/build_portals_mono_1798392392623.jpg';
import buildProductivityImg from '../assets/images/build_productivity_mono_1798392393637.jpg';
import buildWebappsImg from '../assets/images/build_webapps_mono_1798392393060.jpg';
import buildWebsitesImg from '../assets/images/build_websites_mono_1798392391236.jpg';

export interface WorkflowStep {
  num: string;
  title: string;
  body: string;
  detail: string;
  image: string;
  imageAlt: string;
  capabilities: readonly string[];
  actionLabel: string;
  route: RoutePath;
}

const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    num: '01',
    title: 'Describe Your Idea',
    body: 'Explain your project in natural language. AigoBuild understands your requirements and helps turn your concept into a structured project.',
    detail:
      'Start in Plan mode to clarify goals, page structure, and data requirements before generating code. Attach screenshots, PDF briefs, or reference files up to 4 MB each.',
    image: buildWebsitesImg,
    imageAlt: 'Layered monochrome architectural plates representing structured project planning',
    capabilities: [
      'Natural-language brief & Plan mode',
      'Image, PDF & source file attachments',
      'Structured file architecture outline',
    ],
    actionLabel: 'Open documentation',
    route: '/docs',
  },
  {
    num: '02',
    title: 'Build With AI',
    body: 'Generate application interfaces, functionality and project components using AI.',
    detail:
      'Switch to Build mode to generate clean, multi-file HTML, CSS, JavaScript, or SQL directly into your workspace with readable diffs and inline post-build summary cards.',
    image: buildWebappsImg,
    imageAlt: 'Modular anodized graphite blocks representing AI-generated web application modules',
    capabilities: [
      'Multi-file source code generation',
      'Reviewable diffs before applying changes',
      'One-tap Undo & checkpoint snapshots',
    ],
    actionLabel: 'Open workspace',
    route: '/workspace',
  },
  {
    num: '03',
    title: 'Customise and Refine',
    body: 'Edit your application, inspect changes, customise its appearance and improve its functionality.',
    detail:
      'Toggle between Simple and Full workspace views, click directly on elements in Live Preview to adjust copy or layout, and check responsiveness across desktop, tablet, and mobile.',
    image: buildProductivityImg,
    imageAlt: 'Aligned matte black ceramic blocks and titanium sliders representing precision visual editing',
    capabilities: [
      'Visual element selection in Live Preview',
      'Simple & Full workspace view toggle',
      'Desktop, tablet & mobile viewport switch',
    ],
    actionLabel: 'Explore Gallery',
    route: '/templates',
  },
  {
    num: '04',
    title: 'Test and Publish',
    body: 'Test your application, resolve issues and prepare it for production deployment.',
    detail:
      'Run App Doctor and Preview Testing to catch broken references, mobile overflows, and runtime errors with checkpoint-backed auto-fixes, then review launch readiness for Supabase, GitHub, or Vercel.',
    image: buildPortalsImg,
    imageAlt: 'Concentric brushed silver and smoked glass arches representing testing and production launch',
    capabilities: [
      'App Doctor & Preview Testing diagnostics',
      'Production readiness checklist',
      'Optional Supabase, GitHub & Vercel setup',
    ],
    actionLabel: 'Inspect deployments',
    route: '/deployments',
  },
];

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'real-code',
    question: 'Does AigoBuild generate real, editable source code?',
    answer:
      'Yes. Every project produces standard, readable files you can inspect, edit directly in the built-in code editor, review as diffs, restore from checkpoints, or export as a runnable ZIP archive.',
  },
  {
    id: 'plan-vs-build',
    question: 'What is the difference between Plan mode and Build mode?',
    answer:
      'Plan mode lets you clarify requirements and review a proposed structure before any files change. Build mode generates or updates actual project source files directly inside your workspace and shows a summary card with Undo and Preview actions.',
  },
  {
    id: 'app-doctor',
    question: 'How do App Doctor and Preview Testing work?',
    answer:
      'App Doctor scans your project for broken references, mobile layout issues, accessibility gaps, and common security pitfalls. Preview Testing runs checks inside a sandboxed preview pane. Both support checkpoint-backed auto-fix loops so you can revert safely at any point.',
  },
  {
    id: 'database-deploy',
    question: 'Do I need to connect Supabase, GitHub, or Vercel to start building?',
    answer:
      'No. You can design, build, preview, test, and export applications immediately without external services. Connecting Supabase enables live PostgreSQL management and RLS guidance, while GitHub and Vercel unlock repository sync and deployment workflows.',
  },
  {
    id: 'security-keys',
    question: 'How are API keys and private project files protected?',
    answer:
      'Server-side AI keys remain strictly inside server environment variables and are never exposed in client bundles or public UI. Your projects, source files, and preview screenshots stay private to your account unless you intentionally publish a template to the Gallery.',
  },
  {
    id: 'beginners-developers',
    question: 'Is AigoBuild designed for beginners or experienced developers?',
    answer:
      'Both. Use the Simple workspace view for a distraction-free chat and live preview experience, or switch to the Full view to inspect file trees, code editors, console diagnostics, diffs, and deployment checklists.',
  },
];

function StepMedia({ src, alt, title }: { src: string; alt: string; title: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-full h-full bg-zinc-950 flex flex-col items-center justify-center p-6 text-center">
        <LayoutGrid className="w-5 h-5 text-zinc-500 mb-2" />
        <span className="text-xs text-zinc-400">{title}</span>
      </div>
    );
  }

  return (
    <img
      key={src}
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover aigo-fade-in"
    />
  );
}

export function InteractiveWorkflowSection({
  onNavigate,
}: {
  onNavigate: (path: RoutePath) => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeStep = WORKFLOW_STEPS[activeIndex] ?? WORKFLOW_STEPS[0];

  return (
    <section
      id="how-it-works"
      className="scroll-mt-16 border-t border-zinc-800/80 px-5 sm:px-8 lg:px-10 py-20 lg:py-28 max-w-[1280px] mx-auto w-full"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-14">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-medium text-zinc-500">How AigoBuild Works</p>
          <h2 className="font-display text-[clamp(1.85rem,3.4vw,2.75rem)] font-semibold tracking-[-0.03em] leading-[1.1] text-balance">
            A structured workflow from first sentence to launch.
          </h2>
        </div>
        <p className="text-sm text-zinc-400 max-w-sm leading-relaxed">
          Select any stage to inspect what happens inside the studio at each step.
        </p>
      </div>

      {/* Interactive 4-step editorial tabs */}
      <div
        role="tablist"
        aria-label="AigoBuild workflow stages"
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-t border-zinc-800 mb-8"
      >
        {WORKFLOW_STEPS.map((step, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={step.num}
              type="button"
              role="tab"
              id={`workflow-tab-${step.num}`}
              aria-selected={isActive}
              aria-controls={`workflow-panel-${step.num}`}
              onClick={() => setActiveIndex(idx)}
              className={`group text-left pt-6 pb-5 pr-4 lg:pr-6 border-b transition-colors duration-200 flex flex-col gap-3 ${
                isActive
                  ? 'border-[#fafafa] text-[#fafafa]'
                  : 'border-zinc-800/80 text-zinc-400 hover:text-zinc-200 hover:border-zinc-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-mono text-xs tabular-nums transition-colors ${
                    isActive ? 'text-[#fafafa]' : 'text-zinc-500 group-hover:text-zinc-300'
                  }`}
                >
                  {step.num}
                </span>
                {isActive && (
                  <span className="text-xs text-zinc-300">Active</span>
                )}
              </div>
              <h3 className="font-display text-lg font-semibold tracking-tight text-current">
                {step.title}
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{step.body}</p>
            </button>
          );
        })}
      </div>

      {/* Dynamic detail panel linked to active tab */}
      <div
        role="tabpanel"
        id={`workflow-panel-${activeStep.num}`}
        aria-labelledby={`workflow-tab-${activeStep.num}`}
        className="rounded-2xl border border-zinc-800/90 bg-[#0d0d10] overflow-hidden grid lg:grid-cols-12"
      >
        <div className="lg:col-span-6 aspect-[4/3] lg:aspect-auto lg:min-h-[340px] bg-black border-b lg:border-b-0 lg:border-r border-zinc-800/80 overflow-hidden">
          <StepMedia
            src={activeStep.image}
            alt={activeStep.imageAlt}
            title={activeStep.title}
          />
        </div>
        <div
          key={activeStep.num}
          className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6 aigo-step-in"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-zinc-500 font-mono tabular-nums">
              <span>Stage {activeStep.num}</span>
              <span aria-hidden="true">·</span>
              <span className="font-sans">Studio walkthrough</span>
            </div>
            <h3 className="font-display text-2xl sm:text-[1.7rem] font-semibold tracking-[-0.025em] leading-[1.15] text-[#fafafa]">
              {activeStep.title}
            </h3>
            <p className="text-sm sm:text-[15px] text-zinc-400 leading-relaxed">
              {activeStep.detail}
            </p>
            <ul className="pt-2 divide-y divide-zinc-800/80 border-t border-b border-zinc-800/80">
              {activeStep.capabilities.map((cap, capIdx) => (
                <li
                  key={cap}
                  className="py-3 flex items-center gap-3 text-sm text-zinc-200"
                >
                  <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0">
                    0{capIdx + 1}
                  </span>
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigate(activeStep.route)}
              className="h-10 px-5 rounded-lg bg-[#fafafa] text-[#09090b] text-sm font-semibold hover:bg-zinc-200 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              {activeStep.actionLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + WORKFLOW_STEPS.length) % WORKFLOW_STEPS.length)
                }
                aria-label="Previous workflow stage"
                className="h-9 px-3 rounded-lg border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-900 hover:border-zinc-600 transition-colors"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % WORKFLOW_STEPS.length)}
                aria-label="Next workflow stage"
                className="h-9 px-3 rounded-lg border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-900 hover:border-zinc-600 transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingFaqSection({
  onNavigate,
}: {
  onNavigate: (path: RoutePath) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  return (
    <section
      id="faq"
      className="scroll-mt-16 border-t border-zinc-800/80 px-5 sm:px-8 lg:px-10 py-20 lg:py-28 max-w-[1280px] mx-auto w-full"
    >
      <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-start">
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
          <p className="text-xs font-medium text-zinc-500">Questions</p>
          <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-semibold tracking-[-0.03em] leading-[1.1] text-balance text-[#fafafa]">
            Clear answers before you start building.
          </h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Straightforward details about code ownership, privacy, diagnostics, and optional integrations.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/docs')}
            className="text-sm text-zinc-200 hover:text-[#fafafa] inline-flex items-center gap-1.5 underline underline-offset-4 transition-colors"
          >
            Read full documentation
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="lg:col-span-8 border-t border-b border-zinc-800/90 divide-y divide-zinc-800/90">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id} className="py-1">
                <button
                  type="button"
                  id={`faq-trigger-${item.id}`}
                  aria-expanded={isOpen}
                  aria-controls={`faq-content-${item.id}`}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="w-full py-5 text-left flex items-center justify-between gap-6 group"
                >
                  <span className="font-display text-base sm:text-[17px] font-medium tracking-tight text-zinc-100 group-hover:text-[#fafafa] transition-colors">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#fafafa]' : 'group-hover:text-zinc-300'
                    }`}
                  />
                </button>
                <div
                  id={`faq-content-${item.id}`}
                  role="region"
                  aria-labelledby={`faq-trigger-${item.id}`}
                  aria-hidden={!isOpen}
                  data-open={isOpen ? 'true' : 'false'}
                  className={`aigo-accordion-panel ${isOpen ? '' : 'invisible'}`}
                >
                  <div className="aigo-accordion-inner">
                    <p className="pb-5 pr-8 text-sm text-zinc-400 leading-relaxed">
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
