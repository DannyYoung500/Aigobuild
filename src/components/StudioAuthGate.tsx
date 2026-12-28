import { useState } from 'react';
import { AlertCircle, ArrowLeft, BookOpen, LayoutTemplate } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { GoogleSignInButton } from './GoogleSignInButton';
import { useApp } from '../context/AppContext';
import { getAuthErrorMessage } from '../utils/validation';

export function StudioAuthGate({
  sectionTitle,
  description = 'Sign in to access your AigoBuild workspace, cloud projects, live preview, deployments, and verified integrations.',
}: {
  sectionTitle: string;
  description?: string;
}) {
  const { navigate, loginWithGoogle } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await loginWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
      setError(getAuthErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#09090b] text-[#09090b] dark:text-[#fafafa] flex flex-col">
      <header className="h-16 px-4 sm:px-6 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2.5 font-display text-[15px] font-semibold tracking-tight hover:opacity-80 transition-opacity"
        >
          <BrandMark size={18} />
          <span>AigoBuild</span>
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/templates')}
            className="hidden sm:inline-flex h-9 px-3.5 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] items-center gap-1.5"
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            Templates
          </button>
          <button
            type="button"
            onClick={() => navigate('/docs')}
            className="hidden sm:inline-flex h-9 px-3.5 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Docs
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-9 px-3.5 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-7 sm:p-8 space-y-6 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#19191d] flex items-center justify-center">
            <BrandMark size={22} />
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              {sectionTitle}
            </p>
            <h1 className="font-display text-2xl font-semibold tracking-tight">
              Sign in to continue
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
              {description}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 p-3 text-xs text-left flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-2.5">
            <GoogleSignInButton
              label={busy ? 'Connecting…' : 'Sign in with Google'}
              onClick={() => void handleGoogle()}
              disabled={busy}
              className="w-full"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="h-10 rounded-full bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold hover:opacity-90"
              >
                Email sign in
              </button>
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className="h-10 rounded-full border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                Create account
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-center gap-4 text-xs text-zinc-500">
            <button
              type="button"
              onClick={() => navigate('/templates')}
              className="hover:text-[#09090b] dark:hover:text-[#fafafa] underline underline-offset-4"
            >
              Browse templates
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => navigate('/docs')}
              className="hover:text-[#09090b] dark:hover:text-[#fafafa] underline underline-offset-4"
            >
              Read docs
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
