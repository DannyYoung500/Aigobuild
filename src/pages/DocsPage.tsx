import { ArrowUpRight } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { SiteFooter } from '../components/SiteFooter';
import { useApp } from '../context/AppContext';

const DOC_SECTIONS = [
  {
    num: '01.',
    title: 'Plan vs. Build mode',
    body: 'Use Plan mode when you want AigoBuild to ask clarifying questions and outline file architecture before writing code. Switch to Build mode when you are ready to generate complete, runnable project source files directly into your workspace.',
  },
  {
    num: '02.',
    title: 'Attachments & reference screenshots',
    body: 'Attach up to 5 files (maximum 4 MB each) per prompt. Supported formats include PNG, JPEG, WebP, GIF screenshots and images, PDF specifications, and text/code files such as Markdown, JSON, CSV, HTML, CSS, JavaScript, and TypeScript.',
  },
  {
    num: '03.',
    title: 'Keyboard shortcuts',
    body: 'Press Enter inside the landing or dashboard composer to launch your project immediately in the selected mode. Use Shift + Enter to insert a new line for longer multi-part specifications.',
  },
  {
    num: '04.',
    title: 'Live preview & code editor',
    body: 'Every workspace runs your generated HTML, CSS, and JavaScript inside a sandboxed live preview with desktop, tablet, and mobile viewport toggles. You can inspect, edit, create, save, and delete files directly inside the Code tab or the full Editor view.',
  },
  {
    num: '05.',
    title: 'Server-side Gemini API key',
    body: 'Your GEMINI_API_KEY is never exposed in browser code. Add it under Settings > Secrets so the Express backend can stream authentic Gemini responses over /api/ai/chat.',
  },
  {
    num: '06.',
    title: 'Saving, screenshots & exporting',
    body: 'Projects, code files, and conversation history sync automatically across sessions. Capture real preview screenshots, compare before and after, annotate elements for AI edits, and export your app as a runnable ZIP archive.',
  },
];

export function DocsPage() {
  const { navigate } = useApp();

  return (
    <AppShell
      title="Documentation"
      footer={<SiteFooter compact />}
      actions={
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="h-9 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium whitespace-nowrap"
        >
          Back to Home
        </button>
      }
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-8 lg:py-10 space-y-10">
        <section className="space-y-2">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
            AigoBuild documentation
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Practical guides for prompting, organizing source files, previewing builds, and configuring secrets.
          </p>
        </section>

        <section className="grid sm:grid-cols-2 gap-6">
          {DOC_SECTIONS.map((section) => (
            <article
              key={section.num}
              className="border-t border-zinc-200 dark:border-zinc-800 pt-5 space-y-2.5"
            >
              <span className="font-mono text-xs text-zinc-500 tabular-nums">{section.num}</span>
              <h3 className="font-display text-base font-semibold tracking-tight">
                {section.title}
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {section.body}
              </p>
            </article>
          ))}
        </section>

        <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-sm font-semibold">Check live service configuration</h3>
            <p className="text-xs text-zinc-500">
              Verify whether Gemini API and cloud account sync are active right now.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/integrations')}
            className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap"
          >
            View Integrations
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </section>
      </div>
    </AppShell>
  );
}
