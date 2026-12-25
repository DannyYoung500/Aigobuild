import { Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function AuthGatePanel({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const { navigate } = useApp();

  return (
    <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-8 sm:p-10 max-w-xl mx-auto text-center space-y-5">
      <div className="w-11 h-11 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center mx-auto">
        <Lock className="w-5 h-5 text-zinc-500" />
      </div>
      <div className="space-y-2">
        <h3 className="font-display text-lg font-semibold tracking-tight">{title}</h3>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">{description}</p>
      </div>
      <div className="flex items-center justify-center gap-3 pt-1 flex-wrap">
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="h-10 px-5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => navigate('/signup')}
          className="h-10 px-5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap"
        >
          Create account
        </button>
      </div>
    </div>
  );
}
