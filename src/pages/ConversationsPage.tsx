import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Camera, Loader2, MessageSquare, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageMediaBanner } from '../components/PageMediaBanner';
import convPhoto from '../assets/images/hero_studio_monochrome_1798229343318.jpg';
import { PromptLibraryModal } from '../components/PromptLibraryModal';
import { useApp } from '../context/AppContext';
import { listProjectMessages } from '../services/storage';
import { formatRelativeDate } from '../utils/projectIdentity';

interface ConversationSummary {
  projectId: string;
  projectName: string;
  messageCount: number;
  screenshotCount: number;
  lastSnippet: string;
  lastAt: number;
}

export function ConversationsPage() {
  const { user, projects, navigate } = useApp();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [threads, setThreads] = useState<ConversationSummary[]>([]);

  useEffect(() => {
    let active = true;
    const candidates = [...projects]
      .filter((p) => !p.archived)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 20);

    if (candidates.length === 0) {
      setThreads([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all(
      candidates.map(async (proj) => {
        try {
          const msgs = await listProjectMessages(user?.uid ?? null, proj.id);
          if (msgs.length === 0) return null;
          const last = msgs[msgs.length - 1];
          const screenshotCount = msgs.reduce((sum, m) => sum + (m.screenshots?.length ?? 0), 0);
          return {
            projectId: proj.id,
            projectName: proj.name,
            messageCount: msgs.length,
            screenshotCount,
            lastSnippet: last.content.replace(/\s+/g, ' ').slice(0, 160),
            lastAt: last.createdAt,
          } satisfies ConversationSummary;
        } catch {
          return null;
        }
      })
    )
      .then((list) => {
        if (!active) return;
        setThreads(
          list
            .filter((item): item is ConversationSummary => Boolean(item))
            .sort((a, b) => b.lastAt - a.lastAt)
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [projects, user?.uid]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.projectName.toLowerCase().includes(q) ||
        t.lastSnippet.toLowerCase().includes(q)
    );
  }, [threads, query]);

  return (
    <AppShell
      title="Conversations"
      subtitle="Search and resume AI planning and build conversations across your projects."
      actions={
        <button
          type="button"
          onClick={() => setLibraryOpen(true)}
          className="h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Prompt Library</span>
        </button>
      }
    >
      <div className="mb-5">
        <PageMediaBanner
          compact
          eyebrow="Prompt History"
          title="Pick up any thread"
          description="Search planning conversations, build instructions, and visual references across all active projects in one organized stream."
          imageSrc={convPhoto}
          imageAlt="Monochrome architectural AI studio scene"
          logos={['gemini', 'openai', 'anthropic']}
        />
      </div>
      <div className="relative max-w-lg">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search conversations..."
          aria-label="Search conversations"
          className="w-full h-10 pl-10 pr-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-sm outline-none focus:border-zinc-500"
        />
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-zinc-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading project conversations...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 p-12 text-center space-y-3">
          <MessageSquare className="w-6 h-6 mx-auto text-zinc-400" />
          <h3 className="font-display text-base font-semibold">
            {query ? 'No matching conversations' : 'No conversations yet'}
          </h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            Start a project in the AI Workspace to keep full message history and screenshots organized here.
          </p>
          <button
            type="button"
            onClick={() => navigate('/workspace')}
            className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold"
          >
            Open AI Workspace
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((thread) => (
            <button
              key={thread.projectId}
              type="button"
              onClick={() => navigate('/workspace', { projectId: thread.projectId })}
              className="w-full text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-display text-sm font-semibold truncate">{thread.projectName}</p>
                <span className="text-[11px] text-zinc-500 shrink-0 tabular-nums">
                  {formatRelativeDate(thread.lastAt)}
                </span>
              </div>
              <p className="text-xs text-zinc-500 line-clamp-2">{thread.lastSnippet}</p>
              <div className="flex items-center gap-3 text-[11px] text-zinc-500 pt-1 tabular-nums">
                <span>
                  {thread.messageCount} {thread.messageCount === 1 ? 'message' : 'messages'}
                </span>
                {thread.screenshotCount > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Camera className="w-3 h-3" />
                    {thread.screenshotCount} {thread.screenshotCount === 1 ? 'screenshot' : 'screenshots'}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      <PromptLibraryModal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onSelectPrompt={({ prompt, mode }) =>
          navigate('/workspace', { pendingPrompt: prompt, pendingMode: mode })
        }
      />
    </AppShell>
  );
}
